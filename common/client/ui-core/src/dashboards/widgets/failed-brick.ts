import { t } from '@microquant/model/core/i18n/locale';
import type {
  Edge,
  ErrorOrNamedVariableWithValues,
  ErrorValue,
  NodeType,
} from '@microquant/model/dashboards/types/DashboardWrapper';
import type { NamedVariable } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import {
  ERROR_CODE_MISSING_INPUT,
  ERROR_CODE_PARENT_ERROR,
} from '@microquant/model/dashboards/utils/converters/error-converter';
import { generateDefault } from '@microquant/model/core/utils/default-data-util';
import {
  selectionKey,
  useSelectionResets,
} from '@microquant/widgets/shared/view-state.ts';

import { removeOrgPrefix } from '../../functions/utils/fn-utils.ts';
import { useDagboardContext } from '../providers/DagboardProvider/DagboardProvider.tsx';

/** A widget output that a brick reads, such as a chart's Selected Range */
export interface Selection {
  widgetId: number;
  output: string;
}

/** The brick whose error leaves a node without its values */
interface FailedBrick {
  nodeId: number;
  /** Its name, as the dagboard's error card has it */
  name: string;
  error: ErrorValue;
  /** The selection it reads, which the viewer can clear to compute it again */
  selection?: Selection;
  /** The label of the input the brick needed a value from and got none, which the viewer can fill in */
  emptyInput?: string;
}

/**
 * The label of the input widget whose empty value is the error, a MISSING_INPUT whose source is
 * that widget, or undefined for any other error. Its message names the nodes by their ids and
 * slots, which the viewer doesn't see.
 */
export function emptyInputOf(
  error: ErrorValue,
  nodesById: Record<number, NodeType>
): string | undefined {
  const source = error.details?.['source'];
  if (error.code !== ERROR_CODE_MISSING_INPUT || source === undefined) {
    return undefined;
  }
  const node = nodesById[Number(source)];
  return node?.type === 'inpWidget' && node.label.trim() !== ''
    ? node.label
    : undefined;
}

/** The first selection that the node reads: an output of a visualization, such as a chart's range. */
export function selectionOf(
  nodeId: number,
  nodesById: Record<number, NodeType>,
  edges: Edge[]
): Selection | undefined {
  const edge = edges.find(
    (e) =>
      e.targetNodeId === nodeId &&
      nodesById[e.sourceNodeId]?.type === 'vizWidget'
  );
  return edge && { widgetId: edge.sourceNodeId, output: edge.sourceVariableName };
}

/** What clearing the selection is called: a chart's range is its zoom, as its own button says. */
export function clearSelectionLabel({ output }: Selection): string {
  return output === 'Selected Range' ? t('Reset zoom') : t('Clear selection');
}

/**
 * The nearest of a node's ancestors that failed, whose error gave it and the nodes between them a
 * PARENT_ERROR, which names none of them.
 */
export function failedBrickOf(
  nodeId: number,
  nodesById: Record<number, NodeType>,
  edges: Edge[],
  valuesByNodeId: Record<number, Pick<ErrorOrNamedVariableWithValues, 'error'>>
): FailedBrick | undefined {
  const seen = new Set([nodeId]);
  let level = [nodeId];
  while (level.length > 0) {
    const next: number[] = [];
    for (const id of level) {
      for (const { sourceNodeId, targetNodeId } of edges) {
        if (targetNodeId !== id || seen.has(sourceNodeId)) continue;
        seen.add(sourceNodeId);
        const error = valuesByNodeId[sourceNodeId]?.error;
        if (error === undefined) continue;
        if (error.code === ERROR_CODE_PARENT_ERROR) {
          next.push(sourceNodeId);
          continue;
        }
        const node = nodesById[sourceNodeId];
        return {
          nodeId: sourceNodeId,
          name:
            node?.type === 'function'
              ? removeOrgPrefix(node.functionId)
              : (node?.label ?? `${sourceNodeId}`),
          error,
          selection: selectionOf(sourceNodeId, nodesById, edges),
          emptyInput: emptyInputOf(error, nodesById),
        };
      }
    }
    level = next;
  }
  return undefined;
}

/** The brick whose error leaves the node without its values, as failedBrickOf finds it. */
export function useFailedBrick(nodeId: number | undefined) {
  return useDagboardContext(
    (s) =>
      nodeId === undefined ||
      s.valuesByNodeId[nodeId]?.error?.code !== ERROR_CODE_PARENT_ERROR
        ? undefined
        : failedBrickOf(nodeId, s.nodesById, s.edges, s.valuesByNodeId),
    (v1, v2) => JSON.stringify(v1) === JSON.stringify(v2)
  );
}

/**
 * Clears a selection, as its widget's own reset for that output does where it has one, such as a
 * chart's Reset zoom for its range or a table's for its selected cells, or else sets the output
 * back to its empty value, after which the bricks that read it compute again.
 */
export function useClearSelection(): (selection: Selection) => void {
  const resets = useSelectionResets();
  const nodesById = useDagboardContext((s) => s.nodesById);
  const widgetValuesById = useDagboardContext((s) => s.widgetValuesById);
  const update = useDagboardContext((s) => s.updateInputWidgetValue);
  return ({ widgetId, output }) => {
    const reset = resets?.get(selectionKey(String(widgetId), output));
    if (reset) {
      reset();
      return;
    }
    const outputs = nodesById[widgetId]?.outputs ?? [];
    update(
      widgetId,
      outputs.map((variable) =>
        variable.name === output
          ? ({
              ...variable,
              value: generateDefault(variable.type, variable.container),
            } as NamedVariable)
          : (widgetValuesById[widgetId]?.find(
              ({ name }) => name === variable.name
            ) ?? variable)
      )
    );
  };
}
