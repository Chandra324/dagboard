// What DagboardRepository.get does to a stored dagboard: a dagboard saved before its nodes changed
// can refer to nodes and slots it no longer has.

import type { DagboardJson } from '@microquant/contracts/shared/dagboard';

type Nodes = NonNullable<NonNullable<DagboardJson['dag']>['nodes']>;

// A node's function or widget. Arcs to passthrough nodes are dropped, as studio drops them.
const slotsOf = (nodes: Nodes, id: number | string | undefined) => {
  const node = id === undefined ? undefined : nodes[Number(id)];
  return node?.function ?? node?.widget;
};

/**
 * The dagboard without default values for nodes or output slots it lacks, and without arcs whose
 * nodes or slots it lacks. Like studio's, it also drops the default values under node id -1, the
 * aliases' values, because no node has that id, and every entry left with no items.
 */
export function cleanDagboard(dagboard: DagboardJson): DagboardJson {
  const nodes = dagboard.dag?.nodes;
  if (!nodes) {
    return dagboard;
  }
  const cleaned: DagboardJson = { ...dagboard };
  if (dagboard.defaultValues) {
    cleaned.defaultValues = Object.fromEntries(
      Object.entries(dagboard.defaultValues).flatMap(([key, value]) => {
        const node = slotsOf(nodes, key);
        const items = value.items?.filter((item) => node?.outputs?.some((o) => o.name === item.name));
        return items?.length ? [[key, { ...value, items }]] : [];
      }),
    );
  }
  if (dagboard.dag?.arcs) {
    cleaned.dag = {
      ...dagboard.dag,
      arcs: dagboard.dag.arcs.filter(({ source, target }) => {
        if (source?.slotKey === undefined || target?.slotKey === undefined) {
          return false;
        }
        const from = slotsOf(nodes, source.nodeId);
        const to = slotsOf(nodes, target.nodeId);
        return !!from?.outputs?.some((o) => o.name === source.slotKey) && !!to?.inputs?.some((i) => i.name === target.slotKey);
      }),
    };
  }
  return cleaned;
}
