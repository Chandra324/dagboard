// The node editor's edits: the node, its edges and its outputs' aliases as the editor changes
// them, kept in its draft, and whether it has any.
import { useEffect, useState } from 'react';
import type {
  Edge,
  InputWidgetNode,
  NodeType,
} from '@microquant/model/dashboards/types/DashboardWrapper';
import type { NamedVariable } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import useSynchronizedState from '@microquant/ui-kit/core/hooks/useSynchronizedState.ts';
import { isEqual } from 'lodash-es';

import useAppRouter from '../../../../core/hooks/useAppRouter.tsx';
import type { EditorDraft } from './editor-draft.ts';

export interface NodeEdits {
  /** The node as the editor has changed it. */
  node: NodeType;
  setNode: (node: NodeType) => void;
  /** The dagboard's edges as the editor has changed them. */
  edges: Edge[];
  /** The aliases the editor gave the node's outputs, by the key of the slot each names. */
  aliases: Record<string, string>;
  /** Whether the editor has no changes. */
  unchanged: boolean;
  setLabel: (label: string) => void;
  setCss: (css: string | undefined) => void;
  setAlias: (alias: string, slotKey: string) => void;
  /** Links one of the node's inputs, unless the editor has that edge already. */
  addEdge: (edge: Edge) => void;
  removeEdge: (edge: Edge) => void;
}

/**
 * The edits to the node `nodeId`, which starts as `initialNode` with the dagboard's `edgesActual`,
 * or as `draft` holds it when the editor comes back over a dialog.
 */
export function useNodeEdits({
  initialNode,
  nodeId,
  edgesActual,
  draft,
}: {
  initialNode: NodeType;
  nodeId: number;
  edgesActual: Edge[];
  draft: EditorDraft | undefined;
}): NodeEdits {
  // What the editor held before a dialog took its place, if it did, read once as it comes back
  const [kept] = useState(() => draft && { ...draft });
  const [node, setNode] = useSynchronizedState(kept?.node ?? initialNode);
  const [edges, setEdges] = useSynchronizedState(kept?.edges ?? edgesActual);
  const [aliases, setAliases] = useState<Record<string, string>>(
    kept?.aliases ?? {}
  );
  useEffect(() => {
    draft?.keep(node, edges, aliases);
  }, [draft, node, edges, aliases]);

  // Replace brick… replaces the node as the dagboard has it, so it waits for this editor's changes
  const unchanged =
    isEqual(node, initialNode) &&
    isEqual(edges, edgesActual) &&
    Object.keys(aliases).length === 0;
  // Leaving the dagboard with the editor's changes asks first, as the dagboard's own do: Back,
  // Forward, a link or a push, and a reload or a closed tab
  useAppRouter(!unchanged);

  return {
    node,
    setNode,
    edges,
    aliases,
    unchanged,
    setLabel: (label) => {
      setNode({ ...node, label } as InputWidgetNode);
    },
    setCss: (value) => {
      setNode({
        ...node,
        settings: node.settings.map((setting) => {
          return setting.name == 'CSS'
            ? ({ ...setting, value } as NamedVariable)
            : setting;
        }),
      });
    },
    setAlias: (alias, slotKey) => {
      setAliases((prev) => ({
        ...prev,
        [slotKey]: alias,
      }));
    },
    addEdge: (newEdge) => {
      newEdge.targetNodeId = nodeId;
      if (!edges.some((e) => isEqual(e, newEdge))) {
        setEdges([...edges, newEdge]);
      }
    },
    removeEdge: (oldEdge) => {
      setEdges(edges.filter((e) => !isEqual(e, oldEdge)));
    },
  };
}
