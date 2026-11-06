import EditorGraph from './view/EditorGraph.tsx';
import RuntimeGraph from './view/RuntimeGraph.tsx';

/**
 * The dagboard's graph, on our own view: the read-only graph or the editor
 */
export default function DashboardGraph({
  readOnly = false,
  compact = false,
  band = false,
}: {
  /**
   * The runtime graph, out of edit mode: nothing connects, deletes or moves, while
   * panning and zooming still work, and every node shows its run state, done too.
   */
  readOnly?: boolean;
  /**
   * The compact graph, as the runtime graph opens: each node is one box without its
   * slots, and one wire links each pair of connected nodes. The full view, the editor and studio
   * show the slots.
   */
  compact?: boolean;
  /**
   * In the band above the widgets, whose run panel the dagboard has, the editor's too,
   * with the split's control in its top right corner, and its minimap only while that
   * control has expanded it
   */
  band?: boolean;
}) {
  return readOnly ? (
    <RuntimeGraph compact={compact} band={band} />
  ) : (
    <EditorGraph band={band} />
  );
}
