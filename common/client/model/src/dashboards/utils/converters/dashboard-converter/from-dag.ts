import type {
  ArcJson,
  DAGJson,
  FunctionNodeJson,
  WidgetNodeJson,
} from '@microquant/contracts/shared/dag';

import type {
  Edge,
  FunctionNode,
  InputWidgetLocation,
  KeptDagboardParts,
  NodeSlot,
  NodeType,
  ScreenLayout,
  WidgetNodeType,
} from '../../../types/DashboardWrapper.ts';
import type {
  NamedVariable,
  WidgetConfig,
} from '../../../types/LatestWidgetConfig.ts';
import type { WidgetRegistry } from '../../../widgets/WidgetRegistry.ts';
import {
  extractFunctionSettings,
  inputsFromConfig,
  outputsFromConfig,
  settingsFromConfig,
} from '../../wrapped-dashboard-utils.ts';
import { fromNamedInputSpec } from '../named-input-spec-converter.ts';
import { fromNamedOutputSpec } from '../named-output-spec-converter.ts';
import { fromVisualizationWidgetLayouts } from '../visualization-widget-layouts-converter.ts';
import type { WidgetEntries } from './from-panels.ts';

// The DAG of a loaded dagboard: its nodes, arcs and output slot aliases as studio holds them. The
// nodes studio doesn't show, and the arcs from or to them, are kept as they were loaded.

/**
 * Studio's nodes by id: each function node, and each widget node that a panel lists, read with the
 * first entry that lists it. Passthrough nodes, and widgets that live only in a modal, in a viz
 * widget's input panel or nowhere, go to `kept.nodes`.
 */
export function fromNodes(
  nodes: DAGJson['nodes'],
  entries: WidgetEntries,
  registry: WidgetRegistry,
  kept: KeptDagboardParts
): Record<number, NodeType> {
  const nodesById: Record<number, NodeType> = {};
  Object.entries(nodes || {}).forEach(([nodeIdStr, pbNode]) => {
    const nodeId = parseInt(nodeIdStr);
    const node =
      pbNode.function != undefined
        ? fromFunctionNode(pbNode.function)
        : pbNode.widget != undefined
          ? fromWidgetNode(nodeId, pbNode.widget, entries, registry)
          : undefined;
    if (node != undefined) {
      nodesById[nodeId] = node;
    } else {
      kept.nodes[nodeIdStr] = pbNode;
    }
  });
  return nodesById;
}

function fromFunctionNode(fun: FunctionNodeJson): FunctionNode {
  const inputs: NamedVariable[] = (fun.inputs || []).map(fromNamedInputSpec);
  const outputs: NamedVariable[] = (fun.outputs || []).map(
    fromNamedOutputSpec
  );
  const settings: NamedVariable[] = extractFunctionSettings(fun);

  return {
    type: 'function',
    inputs,
    outputs,
    settings,
    functionId: fun.functionId!,
  };
}

/**
 * A widget node, as an input widget if a panel lists it as one, else as a chart, or undefined if
 * no panel lists it.
 */
function fromWidgetNode(
  nodeId: number,
  widgetNode: WidgetNodeJson,
  entries: WidgetEntries,
  registry: WidgetRegistry
): WidgetNodeType | undefined {
  const inputs: NamedVariable[] = (widgetNode.inputs || []).map(
    fromNamedInputSpec
  );
  const outputs: NamedVariable[] = (widgetNode.outputs || []).map(
    fromNamedOutputSpec
  );
  const inputWidget =
    entries.dashboard[nodeId] ||
    entries.outputPanel[nodeId]?.widget ||
    entries.tab[nodeId]?.widget;
  const vizWidget = entries.visualization[nodeId];

  if (inputWidget != undefined) {
    const widgetConfig = registry.get(
      'input',
      inputWidget.widget!.widgetSubtype!
    )?.config;

    return {
      type: 'inpWidget',
      ...widgetSlotsAndSettings(
        widgetConfig,
        inputs,
        outputs,
        inputWidget.widget?.jsonSettings
      ),
      label: inputWidget.widget!.label!,
      subType: inputWidget.widget!.widgetSubtype!,
      loaded: inputWidget,
      location: inputWidgetLocation(nodeId, entries),
    };
  }
  if (vizWidget != undefined) {
    const widgetConfig = registry.get(
      'visualization',
      vizWidget.widget!.widgetSubtype!
    )?.config;
    const layouts: ScreenLayout = fromVisualizationWidgetLayouts(
      vizWidget.layoutByLayoutmode || {}
    );

    return {
      type: 'vizWidget',
      ...widgetSlotsAndSettings(
        widgetConfig,
        inputs,
        outputs,
        vizWidget.widget?.jsonSettings
      ),
      label: vizWidget.widget!.label!,
      subType: vizWidget.widget!.widgetSubtype!,
      layouts,
      loaded: vizWidget,
    };
  }
  return undefined;
}

/** Where an input widget's entry was read from, the dagboard's own input panel first. */
function inputWidgetLocation(
  nodeId: number,
  entries: WidgetEntries
): InputWidgetLocation {
  if (entries.dashboard[nodeId] != undefined) {
    return { level: 'dashboard' };
  }
  const outputPanelEntry = entries.outputPanel[nodeId];
  if (outputPanelEntry != undefined) {
    return {
      level: 'output-panel',
      outputPanelId: outputPanelEntry.outputPanelId,
    };
  }
  return { level: 'tab', tabId: entries.tab[nodeId]!.tabId };
}

/**
 * Returns a widget node's slots and settings: its config's, with what was saved, or for a widget the app doesn't have,
 * the slots it was saved with and no settings, marked unknown so that saving keeps it as it was loaded.
 */
function widgetSlotsAndSettings(
  config: WidgetConfig | undefined,
  inputs: NamedVariable[],
  outputs: NamedVariable[],
  jsonSettings?: object
): Pick<WidgetNodeType, 'inputs' | 'outputs' | 'settings' | 'unknown'> {
  if (config == undefined) {
    return { inputs, outputs, settings: [], unknown: true };
  }
  return {
    inputs: inputsFromConfig(config.inputs, inputs),
    outputs: outputsFromConfig(config.outputs, outputs),
    settings: settingsFromConfig(config.settings, jsonSettings),
  };
}

/** Studio's edges, for the arcs between its nodes. An arc from or to a kept node goes to `kept.arcs`. */
export function fromArcs(
  arcs: ArcJson[] | undefined,
  kept: KeptDagboardParts
): Edge[] {
  const edges: Edge[] = [];
  arcs?.forEach((arc) => {
    const sourceNodeId = arc.source!.nodeId!;
    const sourceSlotKey = arc.source!.slotKey!;
    const targetNodeId = arc.target!.nodeId!;
    const targetSlotKey = arc.target!.slotKey!;

    if (
      kept.nodes[arc.source?.nodeId ?? 0] != undefined ||
      kept.nodes[arc.target?.nodeId ?? 0] != undefined
    ) {
      kept.arcs.push(arc);
      return;
    }

    edges.push({
      sourceNodeId: sourceNodeId,
      sourceVariableName: sourceSlotKey,
      targetNodeId: targetNodeId,
      targetVariableName: targetSlotKey,
    });
  });
  return edges;
}

/**
 * The output slot aliases, without an empty alias, or one of a node that's gone, as an earlier
 * editor could save.
 */
export function fromOutputSlotAliases(
  aliases: DAGJson['outputSlotAliases'],
  nodesById: Record<number, NodeType>
): Record<string, NodeSlot> {
  return Object.entries(aliases || {}).reduce(
    (m: Record<string, NodeSlot>, [alias, slot]) => {
      if (alias !== '' && slot.nodeId != null && nodesById[slot.nodeId]) {
        m[alias] = { nodeId: slot.nodeId, slotKey: slot.slotKey! };
      }
      return m;
    },
    {}
  );
}
