import type { Edge } from '../types/DashboardWrapper.ts';

/**
 * Whether adding `edge` to `edges` would close a cycle, which a dagboard can't have: true when the
 * edge's target already leads to its source, or when the edge links a node to itself.
 */
export function closesCycle(
  edges: Edge[],
  edge: Pick<Edge, 'sourceNodeId' | 'targetNodeId'>
): boolean {
  const adjacencyList: Record<number, number[]> = {};
  edges.forEach((e) => {
    if (!adjacencyList[e.sourceNodeId]) {
      adjacencyList[e.sourceNodeId] = [];
    }
    adjacencyList[e.sourceNodeId]!.push(e.targetNodeId);
  });

  // Walk downstream from the target; the visited set stops it on a cycle already in the edges
  const visited = new Set<number>();
  const toVisit = [edge.targetNodeId];
  while (toVisit.length > 0) {
    const nodeId = toVisit.pop()!;
    if (nodeId == edge.sourceNodeId) {
      return true;
    }
    if (!visited.has(nodeId)) {
      visited.add(nodeId);
      toVisit.push(...(adjacencyList[nodeId] || []));
    }
  }
  return false;
}
