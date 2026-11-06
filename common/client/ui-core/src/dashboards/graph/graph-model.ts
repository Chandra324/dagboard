// What the graph draws, from the dagboard: its boxes' data, its wires and the read-only graph's
// layout.
import { t } from '@microquant/model/core/i18n/locale';
import type { DefaultMantineColor } from '@mantine/core';

import type { RuntimeDescriptor } from '@microquant/api-core';
import type { FunctionsMetadataJson } from '@microquant/contracts/shared/faasd';
import type {
  Edge as DagboardEdge,
  NodeType as DagboardNode,
  ErrorValue,
} from '@microquant/model/dashboards/types/DashboardWrapper';
import type { NamedVariable } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import { errorCodeToErrorColor } from '@microquant/model/dashboards/utils/converters/error-converter';

import type { Scope } from '../../core/tenant/scope.ts';
import { graphLanguage } from '../../functions/brick-language.ts';
import {
  brickKindOf,
  brickNameOf,
  isNodeFunctionOfType,
  type BrickKind,
} from '../../functions/utils/fn-utils.ts';
import type { NodeRunState } from '../providers/DagboardProvider/utils/runProgress.ts';
import { COLUMN_GAP, ROW_GAP, type BoxSize } from './runtime-box.ts';
import { wireStateOf, type WireState } from './wire-state.ts';

/** A point in the graph's own coordinates */
export interface XYPosition {
  x: number;
  y: number;
}

/** A side of a box, which the layout the browser keeps names its inputs' and outputs' by */
export type Side = 'left' | 'top' | 'right' | 'bottom';

export type AdditionalNodeProps = {
  position: XYPosition;
  sourcePosition: Side;
  targetPosition: Side;
  /** The layout put it there, and the user hasn't moved it, so it moves down off a taller box */
  auto?: true;
};

export type NodeType = 'function' | 'vizWidget' | 'inputWidget';

export type NodeHighlight = {
  color?: DefaultMantineColor;
  msg: string;
  icon?: string;
  iconColor?: string;
};

export interface BoxData {
  label: string;
  subtype: string;
  description: string;
  targets: NamedVariable[];
  sources: NamedVariable[];
  nodeType: NodeType;
  /**
   * A brick's kind, from its metadata: a Link Brick's box has its own colour. A brick whose
   * metadata isn't there, or isn't loaded yet, is a Logic Brick, and a widget has none.
   */
  brickKind?: BrickKind;
  /**
   * A brick's language, such as `R`, where the catalogue has more than one: its box's
   * badge. None for a widget, or a brick whose metadata isn't loaded.
   */
  language?: string;
  nodeId: number;
  highlight?: NodeHighlight;
  /** The node's state in the last run that included it */
  runState?: NodeRunState;
  errorTargets?: string;
  node: DagboardNode;
  selectableSlots: { inputs: string[]; outputs: string[] };
  isConnecting?: 'source' | 'target' | undefined;
  /** In the read-only runtime graph, which changes nothing and shows every run state, done too */
  readOnly: boolean;
  /**
   * In the compact graph: one box without the slots, with a handle on each side its
   * slots would be on, for the wires box to box
   */
  compact: boolean;
}

export function constructBoxData(
  nodeId: number,
  node: DagboardNode,
  hasError: boolean,
  computeErrors: Record<number, ErrorValue>,
  runState: NodeRunState | undefined,
  selectableSlots: { inputs: string[]; outputs: string[] },
  isConnecting: 'source' | 'target' | undefined,
  scope: Scope,
  readOnly: boolean,
  compact: boolean,
  functions?: FunctionsMetadataJson['items'],
  runtimes: readonly RuntimeDescriptor[] = []
): BoxData {
  const hasErrorHighlight = hasError || computeErrors[nodeId] != undefined;
  const hasPrivateFuncHighlight = isNodeFunctionOfType(node, 'private', scope);
  const hasTempFuncHighlight = isNodeFunctionOfType(node, 'temporary', scope);
  const highlight: NodeHighlight | undefined = hasErrorHighlight
    ? {
        color: errorCodeToErrorColor(computeErrors[nodeId]?.code) || 'red',
        msg: computeErrors[nodeId]?.msg || t('Error'),
      }
    : hasPrivateFuncHighlight
      ? {
          color: undefined,
          msg: t('Private Logic Brick'),
          icon: 'tabler:lock',
          iconColor: 'var(--mantine-color-orange-6)',
        }
      : hasTempFuncHighlight
        ? {
            color: undefined,
            msg: t('User-Defined Logic Brick'),
            icon: 'tabler:user',
            iconColor: 'var(--mantine-color-yellow-6)',
          }
        : undefined;

  const data: Omit<BoxData, 'nodeType'> = {
    label: 'unknown',
    subtype: '',
    description: '',
    sources: node.outputs,
    targets: node.inputs,
    nodeId: nodeId,
    highlight,
    runState,
    node: node,
    selectableSlots,
    isConnecting,
    readOnly,
    compact,
  };
  switch (node.type) {
    case 'function': {
      const { name, module } = brickNameOf(node.functionId);

      return {
        ...data,
        label: `${nodeId} ${name}`,
        nodeType: 'function',
        brickKind: brickKindOf(functions?.[node.functionId]),
        language: graphLanguage(
          functions?.[node.functionId]?.runtimeEnvId,
          runtimes
        ),
        description: module,
      };
    }
    case 'inpWidget': {
      return {
        ...data,
        label: `${nodeId} ${node.subType}`,
        description: node.label,
        subtype: node.subType,
        nodeType: 'inputWidget',
      };
    }
    case 'vizWidget': {
      return {
        ...data,
        label: `${nodeId} ${node.subType}`,
        description: node.label,
        subtype: node.subType,
        nodeType: 'vizWidget',
      };
    }
  }
}

/** The compute errors in the dagboard's values, by node */
export function computeErrorsOf(
  valuesByNodeId: Record<number, { error?: ErrorValue }>
): Record<number, ErrorValue> {
  return Object.entries(valuesByNodeId)
    .filter(([_nodeIdStr, value]) => {
      return value.error != undefined;
    })
    .reduce((m: Record<number, ErrorValue>, [nodeIdStr, value]) => {
      m[parseInt(nodeIdStr)] = value.error!;
      return m;
    }, {});
}

/** A wire of the graph, from its source's box to its target's, and their slots where it has them */
interface GraphEdge {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string;
  targetHandle?: string;
  /** Its source's run state */
  state: WireState;
}

/**
 * The graph's wires: one for each edge, from its output slot to its input slot, or in the compact
 * graph one for each pair of connected nodes, from box to box, however many slots link
 * them. Each carries its source's run state, in the editor too: dashed and moving while
 * the source waits or runs, then green once it's done, red once it has failed, and gray while it
 * hasn't run.
 */
export function graphEdges(
  edges: DagboardEdge[],
  compact: boolean,
  nodeRunStates: Record<number, NodeRunState> = {}
): GraphEdge[] {
  const stateOf = (arc: DagboardEdge) =>
    wireStateOf(nodeRunStates[arc.sourceNodeId]);
  if (!compact) {
    return edges.map((arc, idx) => ({
      id: `${idx}`,
      source: `${arc.sourceNodeId}`,
      target: `${arc.targetNodeId}`,
      sourceHandle: arc.sourceVariableName,
      targetHandle: arc.targetVariableName,
      state: stateOf(arc),
    }));
  }
  // The nodes' one handle on each side, which has no slot
  const byPair = new Map<string, GraphEdge>();
  edges.forEach((arc) => {
    const id = `${arc.sourceNodeId}-${arc.targetNodeId}`;
    if (!byPair.has(id)) {
      byPair.set(id, {
        id,
        source: `${arc.sourceNodeId}`,
        target: `${arc.targetNodeId}`,
        state: stateOf(arc),
      });
    }
  });
  return [...byPair.values()];
}

/**
 * Where the read-only graph's layout puts each box's top left corner: a column for each
 * depth, from the inputs on the left, each as wide as its widest box, with its boxes one under
 * another by their sizes, and centred on the tallest column, so no box overlaps another.
 */
export function runtimePositions(
  nodes: Record<number, DagboardNode>,
  edges: DagboardEdge[],
  sizeOf: (node: DagboardNode) => BoxSize
): Record<number, XYPosition> {
  const knownEdges = edges.filter(
    (edge) => nodes[edge.sourceNodeId] && nodes[edge.targetNodeId]
  );
  const byDepth: number[][] = [];
  sortNodes(dfsTraversal(nodes, knownEdges), knownEdges).forEach(
    ({ nodeId, depth }) => (byDepth[depth] ??= []).push(nodeId)
  );
  const columns = byDepth.filter((ids) => ids !== undefined);
  const size = (nodeId: number) => sizeOf(nodes[nodeId]!);
  const columnHeight = (ids: number[]) =>
    ids.reduce((sum, id) => sum + size(id).height, 0) +
    ROW_GAP * (ids.length - 1);
  const tallest = Math.max(0, ...columns.map(columnHeight));

  const positions: Record<number, XYPosition> = {};
  let x = 0;
  columns.forEach((ids) => {
    let y = (tallest - columnHeight(ids)) / 2;
    ids.forEach((nodeId) => {
      positions[nodeId] = { x, y };
      y += size(nodeId).height + ROW_GAP;
    });
    x += Math.max(...ids.map((id) => size(id).width)) + COLUMN_GAP;
  });
  return positions;
}

/**
 * This function is intended to take a list of nodes sorted via a DFS traversal and sort them further such that the
 * nodes are sorted in a reverse-order with the longest path at the top of the list and the shortest path at the bottom.
 *  */
export function sortNodes(
  nodes: { nodeId: number; depth: number }[],
  edges: DagboardEdge[]
): { nodeId: number; depth: number }[] {
  const sortedNodes = new Set<{ nodeId: number; depth: number }>();

  const adjacencyList: Record<number, number[]> = {};

  // Build the adjacency list from edges
  edges.forEach((edge) => {
    if (!adjacencyList[edge.targetNodeId]) {
      adjacencyList[edge.targetNodeId] = [];
    }
    adjacencyList[edge.targetNodeId]!.push(edge.sourceNodeId);
  });

  const visited = new Set<number>();

  let maxDepth = -1;
  const nodesByDepth = nodes.reduce(
    (m: Record<number, { nodeId: number; depth: number }[]>, node) => {
      m[node.depth] = m[node.depth] || [];
      m[node.depth]!.push(node);
      maxDepth = Math.max(maxDepth, node.depth);
      return m;
    },
    {}
  );
  while (maxDepth >= 0) {
    nodesByDepth[maxDepth]!.forEach((node) => {
      if (!visited.has(node.nodeId)) {
        visited.add(node.nodeId);
        sortedNodes.add(node);
      }
      const parents = adjacencyList[node.nodeId] || [];
      parents.forEach((parent) => {
        if (!visited.has(parent)) {
          visited.add(parent);
          sortedNodes.add(nodes.find((n) => n.nodeId === parent)!);
        }
      });
    });
    maxDepth--;
  }

  return [...sortedNodes];
}

export function dfsTraversal(
  nodesById: Record<number, DagboardNode>,
  edges: DagboardEdge[]
): { nodeId: number; depth: number }[] {
  const adjacencyList: Record<number, number[]> = {};
  const isTargetNode = new Set<number>();

  // Build the adjacency list from edges
  edges.forEach((edge) => {
    if (!adjacencyList[edge.sourceNodeId]) {
      adjacencyList[edge.sourceNodeId] = [];
    }
    adjacencyList[edge.sourceNodeId]!.push(edge.targetNodeId);
    isTargetNode.add(edge.targetNodeId);
  });

  const visited = new Set<number>();
  const onPath = new Set<number>();
  const preOrder: number[] = [];
  const postOrder: number[] = [];
  // The edges that don't close a cycle, which the depths are computed from
  const acyclicAdjacencyList: Record<number, number[]> = {};

  function dfs(nodeId: number) {
    visited.add(nodeId);
    onPath.add(nodeId);
    preOrder.push(nodeId);
    acyclicAdjacencyList[nodeId] = [];

    const neighbors = adjacencyList[nodeId] || [];
    for (const neighbor of neighbors) {
      // An edge back to a node on the current path closes a cycle
      if (onPath.has(neighbor)) {
        continue;
      }
      acyclicAdjacencyList[nodeId]!.push(neighbor);
      if (!visited.has(neighbor)) {
        dfs(neighbor);
      }
    }

    onPath.delete(nodeId);
    postOrder.push(nodeId);
  }

  // Start DFS from all root nodes
  for (const nodeIdStr in nodesById) {
    const nodeId = Number(nodeIdStr);
    if (!isTargetNode.has(nodeId)) {
      dfs(nodeId);
    }
  }
  // Then from the nodes no root leads to: those in a cycle, or downstream of one
  for (const nodeIdStr in nodesById) {
    const nodeId = Number(nodeIdStr);
    if (!visited.has(nodeId)) {
      dfs(nodeId);
    }
  }

  // A node's depth is the longest path to it, along the edges that don't close a cycle. Reverse
  // post-order puts every node after the nodes those edges lead to it from.
  const depthByNodeId: Record<number, number> = {};
  preOrder.forEach((nodeId) => {
    depthByNodeId[nodeId] = 0;
  });
  postOrder.reverse().forEach((nodeId) => {
    acyclicAdjacencyList[nodeId]!.forEach((neighbor) => {
      depthByNodeId[neighbor] = Math.max(
        depthByNodeId[neighbor]!,
        depthByNodeId[nodeId]! + 1
      );
    });
  });

  return preOrder.map((nodeId) => ({ nodeId, depth: depthByNodeId[nodeId]! }));
}
