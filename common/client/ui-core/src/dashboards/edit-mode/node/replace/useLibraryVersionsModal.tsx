import { modals } from '@mantine/modals';

import { useDagboardContext } from '../../../providers/DagboardProvider/DagboardProvider.tsx';
import { LibraryVersionsDialog } from './LibraryVersionsDialog.tsx';

const LIBRARY_VERSIONS_MODAL_ID = 'library-versions';

/**
 * Opens a git library's moves on the dagboard as a whole: aligned on `align`, a version
 * the dagboard uses, at once, or else moved to the version the user picks. Each replace is an
 * edit, which Discard changes undoes.
 */
export const useLibraryVersionsModal = () => {
  const nodesById = useDagboardContext((s) => s.nodesById);
  const edges = useDagboardContext((s) => s.edges);
  const nodeAliases = useDagboardContext((s) => s.nodeAliases);
  const replaceBrick = useDagboardContext((s) => s.replaceBrick);

  return (repo: string, align?: string) => {
    modals.open({
      modalId: LIBRARY_VERSIONS_MODAL_ID,
      title: align === undefined ? `Upgrade ${repo}` : `Align ${repo}`,
      size: 'xl',
      closeOnClickOutside: false,
      children: (
        <LibraryVersionsDialog
          repo={repo}
          wiring={{ nodesById, edges, nodeAliases }}
          {...(align !== undefined && { align })}
          onReplace={(nodeIds, node, mapping) => {
            replaceBrick(nodeIds, node, mapping);
            modals.close(LIBRARY_VERSIONS_MODAL_ID);
          }}
          onCancel={() => modals.close(LIBRARY_VERSIONS_MODAL_ID)}
        />
      ),
    });
  };
};
