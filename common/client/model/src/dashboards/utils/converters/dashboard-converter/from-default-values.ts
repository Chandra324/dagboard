import type { DAGJson, OutputSpecJson } from '@microquant/contracts/shared/dag';
import type { DagboardJson } from '@microquant/contracts/shared/dagboard';

import type {
  KeptDagboardParts,
  NodeType,
} from '../../../types/DashboardWrapper.ts';
import type { NamedVariable } from '../../../types/LatestWidgetConfig.ts';
import { inputDefaults } from '../../wrapped-dashboard-utils.ts';
import { fromWireTypesNamedValue } from '../wire-types-named-value-converter.ts';

// The default values of a loaded dagboard's widgets, the values each widget starts with. A value
// is read with the data type of the widget output it's for, as the widget node was saved.

/** Each widget node's saved output specs by output name, by node id. */
export function widgetOutputSpecs(
  nodes: DAGJson['nodes']
): Record<number, Record<string, OutputSpecJson>> {
  return Object.entries(nodes || {}).reduce(
    (m: Record<number, Record<string, OutputSpecJson>>, [k, v]) => {
      const nodeId = parseInt(k);
      if (v.widget != undefined) {
        m[nodeId] = Object.fromEntries(
          (v.widget.outputs || []).map((o) => [o.name ?? '', o.spec ?? {}])
        );
      }
      return m;
    },
    {}
  );
}

/**
 * Each widget's values by widget id, for the widgets in `nodesById`, and for each input widget a
 * value for every output. The values of other nodes go to `kept.defaultValues`.
 */
export function fromDefaultValues(
  defaultValues: DagboardJson['defaultValues'],
  outputSpecsByNodeId: Record<number, Record<string, OutputSpecJson>>,
  nodesById: Record<number, NodeType>,
  kept: KeptDagboardParts
): Record<number, NamedVariable[]> {
  const widgetValuesById: Record<number, NamedVariable[]> = {};
  Object.entries(defaultValues || {}).forEach(([idStr, value]) => {
    const id = parseInt(idStr);
    const node = nodesById[id];
    if (node == undefined || node.type == 'function') {
      // the values of a kept widget, or left over from a widget that no longer exists
      kept.defaultValues[idStr] = value;
      return;
    }
    // Each value is read with the type of its own output, whatever the order of the values. A
    // widget keeps the values of its config's outputs, and an unknown widget all its values.
    const widgetOutputSpecs = outputSpecsByNodeId[id] ?? {};
    const actualValues = (value.items || [])
      .map((item) => ({ ...item, name: item.name ?? '' }))
      .filter(
        (item) =>
          node.unknown ||
          node.outputs.some((output) => output.name === item.name)
      )
      .map((item) =>
        fromWireTypesNamedValue(
          item,
          widgetOutputSpecs[item.name]?.dataType ?? {}
        )
      );
    if (actualValues.length > 0) {
      widgetValuesById[id] = actualValues;
    }
  });
  addMissingInputValues(nodesById, widgetValuesById);
  return widgetValuesById;
}

/**
 * An input with no value for an output, as a dagboard written by hand or by a model can leave it,
 * starts with that output's default, as a new one does, so that what it shows is what it sends.
 */
function addMissingInputValues(
  nodesById: Record<number, NodeType>,
  widgetValuesById: Record<number, NamedVariable[]>
): void {
  Object.entries(nodesById).forEach(([idStr, node]) => {
    if (node.type !== 'inpWidget' || node.unknown) {
      return;
    }
    const id = parseInt(idStr);
    const values = widgetValuesById[id] ?? [];
    if (node.outputs.every((output) => values.some(({ name }) => name === output.name))) {
      return;
    }
    // in the order of the outputs, as the widget writes its values
    widgetValuesById[id] = node.outputs.map(
      (output) =>
        values.find(({ name }) => name === output.name) ??
        inputDefaults([output])[0]!
    );
  });
}
