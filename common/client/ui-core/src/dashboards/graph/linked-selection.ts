import { useEffect, useRef, type CSSProperties } from 'react';
import { create } from 'zustand';

/** Where the selection was made: on a graph's node, or on its panel in the dagboard */
type LinkedSide = 'graph' | 'dagboard';

interface LinkedSelection {
  /** Whether the page shows the split, where a selection links the graph and the dagboard */
  linked: boolean;
  nodeId?: number;
  from?: LinkedSide;
  /** One more for each selection, so selecting the same node again scrolls to it again */
  count: number;
}

/**
 * The split's linked selection: a node selected in the graph highlights its panel in the
 * dagboard, and a panel selected in the dagboard highlights its node in the graph, and the other
 * side scrolls it into view.
 */
export const useLinkedSelection = create<LinkedSelection>(() => ({
  linked: false,
  count: 0,
}));

/** Selects `nodeId` on the `from` side, while the split shows */
export function selectLinked(nodeId: number, from: LinkedSide) {
  useLinkedSelection.setState((state) =>
    state.linked ? { nodeId, from, count: state.count + 1 } : {}
  );
}

export function clearLinked() {
  useLinkedSelection.setState({ nodeId: undefined, from: undefined });
}

/** Whether `nodeId` is the split's selection, which its node and its panel highlight */
export function useIsLinked(nodeId: number): boolean {
  return useLinkedSelection((s) => s.linked && s.nodeId === nodeId);
}

/**
 * What the other side scrolls into view: the node selected on the `from` side, with the count
 * of its selection, or undefined
 */
export function useLinkedFrom(
  from: LinkedSide
): { nodeId: number; count: number } | undefined {
  const nodeId = useLinkedSelection((s) =>
    s.linked && s.from === from ? s.nodeId : undefined
  );
  const count = useLinkedSelection((s) => s.count);
  return nodeId === undefined ? undefined : { nodeId, count };
}

/** The ring around a linked node or panel */
export const LINKED_OUTLINE: CSSProperties = {
  outline: '2px solid var(--mantine-primary-color-filled)',
  outlineOffset: 2,
};

/**
 * A dagboard panel's part in the linked selection, for the root dagboard's widgets: a click selects
 * its node, it's highlighted while its node is selected, and it scrolls into view as its node is
 * selected in the graph. `ref` goes on the panel.
 */
export function useLinkedPanel<T extends HTMLElement>(
  nodeId: number,
  isRootDagboard: boolean
) {
  // ** global state ** //
  const linked = useIsLinked(nodeId) && isRootDagboard;
  const fromGraph = useLinkedFrom('graph');
  const canLink = useLinkedSelection((s) => s.linked) && isRootDagboard;

  // ** local state ** //
  const ref = useRef<T>(null);

  // ** effects ** //
  const selectedInGraph =
    isRootDagboard && fromGraph?.nodeId === nodeId ? fromGraph.count : 0;
  useEffect(() => {
    if (selectedInGraph) {
      ref.current?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    }
  }, [selectedInGraph]);

  return {
    ref,
    linked,
    onClickCapture: canLink ? () => selectLinked(nodeId, 'dagboard') : undefined,
  };
}
