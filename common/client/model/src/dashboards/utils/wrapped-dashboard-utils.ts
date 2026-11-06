import type { FunctionNodeJson } from '@microquant/contracts/shared/dag';
import { isEqual } from 'lodash-es';

import {
  FN_SETTING_REFRESH_NAME,
  FN_SETTING_TIMEOUT_MS,
} from '../../core/utils/constants.ts';
import type { Edge } from '../types/DashboardWrapper.ts';
import type { NamedVariable } from '../types/LatestWidgetConfig.ts';

/**
 * An Input Brick's values as it starts, its outputs' defaults. A config is JSON, which has no NaN,
 * so a float with none starts at NaN, the empty float that Float Input sends.
 */
export const inputDefaults = (
  outputs: readonly NamedVariable[]
): NamedVariable[] =>
  outputs.map(
    (output) =>
      ({
        ...output,
        value:
          output.defaultValue === undefined &&
          output.type === 'float' &&
          output.container === 'scalar'
            ? Number.NaN
            : output.defaultValue,
      }) as NamedVariable
  );

export function makeEdgeByTargetVarByTargetNodeId(arcs: Edge[]): {
  [nodeId: number]: { [slotId: string]: Edge };
} {
  return arcs.reduce(
    (map: { [nodeId: number]: { [slotId: string]: Edge } }, edge) => {
      const arcBySlotKey = map[edge.targetNodeId] || {};
      arcBySlotKey[edge.targetVariableName] = edge;
      map[edge.targetNodeId] = arcBySlotKey;
      return map;
    },
    {}
  );
}

function makeEdgeBySourceVarBySourceNodeId(edges: Edge[]): {
  [nodeId: number]: { [slotId: string]: Edge[] };
} {
  return edges.reduce((map: Record<number, Record<string, Edge[]>>, edge) => {
    const arcBySlotKey = map[edge.sourceNodeId] || {};
    arcBySlotKey[edge.sourceVariableName] =
      arcBySlotKey[edge.sourceVariableName] || [];
    arcBySlotKey[edge.sourceVariableName]!.push(edge);
    map[edge.sourceNodeId] = arcBySlotKey;
    return map;
  }, {});
}

/**
 * Returns `nodeId` and every node downstream of it, each once. On an acyclic graph a node comes after the nodes it
 * leads to.
 */
export function findDependantNodes(edges: Edge[], nodeId: number): number[] {
  const edgeBySourceVarBySourceNodeId =
    makeEdgeBySourceVarBySourceNodeId(edges);
  // The visited set stops the walk on a cycle already in the stored edges, and keeps it from re-walking shared nodes
  const visited = new Set<number>();
  const nodeIds: number[] = [];
  const visit = (id: number) => {
    if (visited.has(id)) {
      return;
    }
    visited.add(id);
    Object.values(edgeBySourceVarBySourceNodeId[id] || {}).forEach((allEdges) =>
      allEdges.forEach((edge) => visit(edge.targetNodeId))
    );
    nodeIds.push(id);
  };
  visit(nodeId);
  return nodeIds;
}

/**
 * Returns `nodeId` and every node upstream of it, each once. On an acyclic graph a node comes after the nodes feeding
 * it. The walk doesn't go through `excludedParents`, and returns only `nodeId` when it's one of them.
 */
export function findParentNodes(
  edges: Edge[],
  nodeId: number,
  excludedParents?: number[]
): number[] {
  if ((excludedParents || []).indexOf(nodeId) !== -1) {
    return [nodeId];
  }
  const edgeByTargeVarByTargetNodeId = makeEdgeByTargetVarByTargetNodeId(edges);
  // The visited set stops the walk on a cycle already in the stored edges, and keeps it from re-walking shared nodes
  const visited = new Set<number>();
  const nodeIds: number[] = [];
  const visit = (id: number) => {
    if (visited.has(id)) {
      return;
    }
    visited.add(id);
    Object.values(edgeByTargeVarByTargetNodeId[id] || {}).forEach((edge) => {
      if ((excludedParents || []).indexOf(edge.sourceNodeId) === -1) {
        visit(edge.sourceNodeId);
      }
    });
    nodeIds.push(id);
  };
  visit(nodeId);
  return nodeIds;
}

export function extractFunctionSettings(
  fun?: FunctionNodeJson
): NamedVariable[] {
  return [
    {
      name: FN_SETTING_REFRESH_NAME,
      container: 'scalar',
      type: 'int',
      // convert backend's ms to front-end's seconds
      value: (fun?.refreshMilliseconds || 0) / 1000 || 0,
    },
    {
      name: FN_SETTING_TIMEOUT_MS,
      container: 'scalar',
      type: 'int',
      value: fun?.timeoutMilliseconds || 0,
    },
  ];
}

/**
 * This function is needed because any changes to the inputs in the application source code will not be saved with old dashboards.  This mapping ensures
 * the user sees the latest inputs in the dashboard.
 * @param configInput - this is the input specified in the application config source ode
 * @param savedInput - this is the input saved on the dashboard
 * @returns
 */
export function inputsFromConfig(
  configInput: readonly NamedVariable[],
  savedInput: NamedVariable[]
): NamedVariable[] {
  const savedInputByName = savedInput.reduce(
    (m: Record<string, NamedVariable>, o) => {
      m[o.name] = o;
      return m;
    },
    {}
  );
  return configInput.map((o) => {
    const savedInput = savedInputByName[o.name];
    if (savedInput == undefined) {
      return o;
    } else {
      return {
        ...o,
        defaultValue: savedInput.defaultValue,
        fixtureValue: savedInput.fixtureValue,
      } as NamedVariable;
    }
  });
}

/**
 * This function is needed because any changes to the output in the application source code will not be saved with old dashboards.  This mapping ensures
 * the user sees the latest outputs in the dashboard.
 * @param configOutput - this is the output specified in the application config source ode
 * @param savedOutput - this is the output saved on the dashboard
 * @returns
 */
export function outputsFromConfig(
  configOutput: readonly NamedVariable[],
  savedOutput: NamedVariable[]
): NamedVariable[] {
  const savedOutputByName = savedOutput.reduce(
    (m: Record<string, NamedVariable>, o) => {
      m[o.name] = o;
      return m;
    },
    {}
  );
  return configOutput.map((o) => {
    const savedOutput = savedOutputByName[o.name];
    if (savedOutput == undefined) {
      return o;
    } else {
      return {
        ...o,
      };
    }
  });
}

export function settingsFromConfig(
  config: readonly NamedVariable[],
  settings?: object
): NamedVariable[] {
  return config.map((namedVar) => {
    const settingValue = settings?.[
      namedVar.name as keyof typeof settings
    ] as unknown;
    return {
      ...namedVar,
      value: settingValue ?? namedVar.value,
    } as NamedVariable;
  });
}

/**
 * Returns the jsonSettings to save for a widget.  A widget that wasn't loaded saves all its settings.  A loaded widget
 * keeps the jsonSettings it was loaded with, including those its config doesn't know, and only the settings that changed
 * are written over them, so a setting the dagboard left unset stays unset while it has its default value.
 * @param config - the settings in the widget's config
 * @param settings - the widget's settings
 * @param loaded - the jsonSettings the widget was loaded with, if it was
 */
export function jsonSettingsFromSettings(
  config: readonly NamedVariable[],
  settings: NamedVariable[],
  loaded?: object
): Record<string, unknown> {
  const loadedSettings =
    loaded == undefined ? [] : settingsFromConfig(config, loaded);
  return settings.reduce(
    (m: Record<string, unknown>, setting) => {
      const loadedSetting = loadedSettings.find((s) => s.name == setting.name);
      if (
        loadedSetting == undefined ||
        !isEqual(loadedSetting.value, setting.value)
      ) {
        m[setting.name] = setting.value as object;
      }
      return m;
    },
    { ...loaded }
  );
}

export function mergeValues(
  values: NamedVariable[],
  updatedValues: NamedVariable[]
): NamedVariable[] {
  const set: Set<string> = new Set();
  const valueMap: Record<string, NamedVariable> = {};

  values.forEach((value) => {
    set.add(value.name);
    valueMap[value.name] = value;
  });
  // An update equal to the value before keeps that one, so that a widget that shows it doesn't
  // draw it again, such as a selecting chart whose own input a selection's run gives again
  updatedValues.forEach((value) => {
    set.add(value.name);
    const before = valueMap[value.name];
    valueMap[value.name] =
      before !== undefined && isEqual(before, value) ? before : value;
  });

  return [...set].map((name) => valueMap[name]!);
}
