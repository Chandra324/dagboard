import type {
  NodeType,
  VizWidgetNode,
} from '@microquant/model/dashboards/types/DashboardWrapper';
import { canUseAlias } from '@microquant/model/dashboards/utils/can-use-alias';
import { closesCycle } from '@microquant/model/dashboards/utils/closes-cycle';
import {
  pruneWiring,
  replaceBrick,
} from '@microquant/model/dashboards/utils/slot-mapping';
import { castDraft } from 'immer';
import { isEqual } from 'lodash-es';

import {
  dropNode,
  inputWidgetIdsAt,
  nextNodeId,
} from '../utils/dagboard-layout.ts';
import type { DagboardState } from '../utils/dagboard-state.ts';
import { inputDefaults, valuesForOutputs } from '../utils/widget-values.ts';
import type { RunEngine, StoreAccess } from './slice-deps.ts';

/** The actions on the dagboard's nodes, the wires between them and their slots' aliases */
export type NodesSlice = Pick<
  DagboardState,
  | 'updateVizWidget'
  | 'createNewNode'
  | 'updateNode'
  | 'replaceBrick'
  | 'removeNode'
  | 'addEdge'
  | 'removeEdge'
  | 'updateAlias'
>;

export interface NodesSliceDeps extends StoreAccess {
  engine: RunEngine;
}

/** The nodes' actions. A node removed takes its runs with it. */
export function createNodesSlice({
  get,
  set,
  engine,
}: NodesSliceDeps): NodesSlice {
  return {
    updateVizWidget: (vizWidgetId, vizWidget) => {
      set((state) => {
        (state.nodesById[vizWidgetId] as VizWidgetNode) = {
          ...(state.nodesById[vizWidgetId]! as VizWidgetNode),
          ...vizWidget,
        };
      });
    },
    createNewNode: (node, placement) => {
      // A chart goes in the panel named, or in a new one at the end of the tab named. One added
      // with no panel named goes in the active tab's first, or in a new one when the tab has
      // none, as when its last panel was deleted
      const chartPanelId = () => {
        if (placement && 'outputPanelId' in placement) {
          return placement.outputPanelId;
        }
        if (placement && 'tabId' in placement) {
          return get().createNewPanel(placement.tabId);
        }
        const { activeTabId, tabsById, dashboard } = get();
        const tabId = tabsById[activeTabId]
          ? activeTabId
          : dashboard.tabIds[0]!;
        return (
          tabsById[tabId]?.outputPanelIds[0] ?? get().createNewPanel(tabId)
        );
      };
      const newNodeId = nextNodeId(get());
      const outputPanelId =
        node.type == 'vizWidget' ? chartPanelId() : undefined;
      // An input added in a panel or at the end of a tab goes with its inputs
      const placed: NodeType =
        node.type == 'inpWidget' && placement && !('graph' in placement)
          ? {
              ...node,
              location:
                'outputPanelId' in placement
                  ? {
                      level: 'output-panel',
                      outputPanelId: placement.outputPanelId,
                    }
                  : { level: 'tab', tabId: placement.tabId },
            }
          : node;
      set((state) => {
        state.nodesById[newNodeId] = castDraft(placed);
        if (placed.type == 'inpWidget') {
          state.widgetValuesById[newNodeId] = castDraft(
            inputDefaults(placed.outputs)
          );
          inputWidgetIdsAt(state, placed.location).push(newNodeId);
        } else if (placed.type == 'vizWidget') {
          state.outputPanelsById[outputPanelId!]!.vizWidgetIds.push(
            newNodeId
          );
        }
      });
      return newNodeId;
    },
    updateNode: (nodeId, node) => {
      const { nodesById, edges, nodeAliases } = get();
      const before = nodesById[nodeId]!;
      // An Input Brick moves only by a drag, which keeps the lists in step: an edit keeps it
      // where it is
      const updated = (
        before.type === 'inpWidget' && node.type === 'inpWidget'
          ? { ...before, ...node, location: before.location }
          : { ...before, ...node }
      ) as NodeType;
      // The wires of slots that went or changed type go, for a brick whose code changed as for
      // a widget whose type was switched
      const wiring =
        node.inputs !== undefined || node.outputs !== undefined
          ? pruneWiring(
              {
                nodesById: { ...nodesById, [nodeId]: updated },
                edges,
                nodeAliases,
              },
              nodeId,
              before
            )
          : undefined;
      // A widget's values follow its outputs, as its type is switched
      const values =
        updated.type === 'function' || node.outputs === undefined
          ? undefined
          : valuesForOutputs(
              get().widgetValuesById[nodeId],
              updated.outputs,
              updated.type === 'inpWidget'
            );
      set((state) => {
        state.nodesById[nodeId] = castDraft(updated);
        if (
          values !== undefined &&
          values !== get().widgetValuesById[nodeId]
        ) {
          state.widgetValuesById[nodeId] = castDraft(values);
        }
        // Only what changed, so that the wires' subscribers don't render again for nothing
        if (wiring !== undefined && wiring.edges.length !== edges.length) {
          state.edges = wiring.edges;
        }
        if (
          wiring !== undefined &&
          Object.keys(wiring.nodeAliases).length !==
            Object.keys(nodeAliases).length
        ) {
          state.nodeAliases = wiring.nodeAliases;
        }
      });
    },
    replaceBrick: (nodeIds, node, mapping) => {
      const { nodesById, edges, nodeAliases } = get();
      const replaced = replaceBrick(
        { nodesById, edges, nodeAliases },
        nodeIds,
        node,
        mapping
      );
      set((state) => {
        state.nodesById = castDraft(replaced.nodesById);
        state.edges = replaced.edges;
        state.nodeAliases = replaced.nodeAliases;
      });
      return replaced.dropped;
    },
    removeNode: (nodeId) => {
      set((state) => dropNode(state, nodeId));
      engine.forgetRuns([nodeId]);
    },
    addEdge: (edge) => {
      if (closesCycle(get().edges, edge)) {
        return;
      }
      set((state) => {
        if (!state.edges.some((e) => isEqual(e, edge))) {
          // remove any edge that was previously pointing to the target node
          state.edges = state.edges.filter(
            (e) =>
              !(
                e.targetNodeId == edge.targetNodeId &&
                e.targetVariableName == edge.targetVariableName
              )
          );
          state.edges.push(edge);
          // remove target node's fixture (if it exists)
          state.nodesById[edge.targetNodeId]!.inputs.forEach((input) => {
            if (input.name == edge.targetVariableName) {
              input.fixtureValue = undefined;
            }
          });
        }
      });
    },
    removeEdge: (edge) => {
      set((state) => {
        state.edges = state.edges.filter((e) => !isEqual(e, edge));
      });
    },
    updateAlias: (alias, nodeId, slotKey) => {
      // Technically this is not thread (nor event loop) safe, but it should be fine for now
      if (canUseAlias(get().nodeAliases, alias, nodeId, slotKey)) {
        set((state) => {
          // remove any prior alias for nodeId/slotKey
          Object.entries(state.nodeAliases).forEach(([key, value]) => {
            if (value.nodeId == nodeId && value.slotKey == slotKey) {
              delete state.nodeAliases[key];
            }
          });
          // An empty alias only clears the slot's, and is no alias itself
          if (alias !== '') {
            state.nodeAliases[alias] = { nodeId, slotKey };
          }
        });
        return true;
      }
      return false;
    },
  };
}
