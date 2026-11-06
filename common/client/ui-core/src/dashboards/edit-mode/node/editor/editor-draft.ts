import type {
  Edge,
  NodeType,
} from '@microquant/model/dashboards/types/DashboardWrapper';

/**
 * What an open editor holds, kept beside its dialog: a dialog opened over it, such as the prompt
 * that asks before leaving with its changes, takes its place until it closes, and the editor then
 * comes back with them.
 */
export class EditorDraft {
  node?: NodeType;
  edges?: Edge[];
  aliases?: Record<string, string>;

  keep(node: NodeType, edges: Edge[], aliases: Record<string, string>) {
    this.node = node;
    this.edges = edges;
    this.aliases = aliases;
  }
}
