// Graph helpers, from dagger's dagengine/dagutils.go. Maps keep insertion order, so results
// follow the order of the request where Go follows map order.

import type { Arc } from '@microquant/contracts/shared/dag';

export type IntArc = readonly [number, number];
export type AdjacencyList = Map<number, number[]>;

export interface AdjacencyStructure {
  children: AdjacencyList;
  parents: AdjacencyList;
  islands: Set<number>;
}

// Distinct (source, target) node pairs, skipping arcs without both ends.
export function intArcs(arcs: Arc[]): IntArc[] {
  const seen = new Map<string, IntArc>();
  for (const { source, target } of arcs) {
    if (source === undefined || target === undefined) {
      continue;
    }
    const pair: IntArc = [source.nodeId, target.nodeId];
    seen.set(pair.join(','), pair);
  }
  return [...seen.values()];
}

export function arcsNodes(arcs: IntArc[]): number[] {
  return [...new Set(arcs.flat())];
}

// Cycles found by a depth-first search, each as a sorted list of nodes.
export function findCycles(arcs: IntArc[]): number[][] {
  const graph = adjacencyList(arcs, true);
  const cycles: number[][] = [];
  const visited = new Set<number>();
  const seen = new Set<number>();
  const stack = new Set<number>();
  const dfs = (node: number, path: number[]): void => {
    visited.add(node);
    stack.add(node);
    path = [...path, node];
    for (const neighbor of graph.get(node) ?? []) {
      if (stack.has(neighbor)) {
        const cycle: number[] = [];
        for (let i = path.length - 1; i >= 0; i--) {
          cycle.push(path[i]);
          if (path[i] === neighbor) {
            break;
          }
        }
        cycle.forEach((n) => seen.add(n));
        cycles.push(cycle);
      } else if (!visited.has(neighbor)) {
        dfs(neighbor, path);
      }
    }
    stack.delete(node);
  };
  for (const node of graph.keys()) {
    if (!seen.has(node)) {
      dfs(node, []);
    }
  }
  return cycles.map((c) => c.sort((a, b) => a - b));
}

// children: source -> targets; otherwise target -> sources.
export function adjacencyList(arcs: IntArc[], children: boolean): AdjacencyList {
  const list: AdjacencyList = new Map();
  for (const [source, target] of arcs) {
    const [from, to] = children ? [source, target] : [target, source];
    list.set(from, [...(list.get(from) ?? []), to]);
  }
  return list;
}

export function adjacencyStructure(arcs: IntArc[], nodes: number[]): AdjacencyStructure {
  const children = adjacencyList(arcs, true);
  const parents = adjacencyList(arcs, false);
  const islands = new Set(nodes.filter((n) => !children.get(n)?.length && !parents.get(n)?.length));
  return { children, parents, islands };
}

// Every node reachable from nodes, in ascending order. A start node is included only
// when it is reachable from another one.
function findFamily(list: AdjacencyList, nodes: number[]): number[] {
  const visited = new Set<number>();
  const toVisit = new Set(nodes);
  const family = new Set<number>();
  for (const node of toVisit) {
    toVisit.delete(node);
    if (visited.has(node)) {
      continue;
    }
    for (const member of list.get(node) ?? []) {
      family.add(member);
      if (!visited.has(member)) {
        toVisit.add(member);
      }
    }
    visited.add(node);
  }
  return [...family].sort((a, b) => a - b);
}

export const findDescendants = (children: AdjacencyList, nodes: number[]): number[] => findFamily(children, nodes);
export const findAncestors = (parents: AdjacencyList, nodes: number[]): number[] => findFamily(parents, nodes);
