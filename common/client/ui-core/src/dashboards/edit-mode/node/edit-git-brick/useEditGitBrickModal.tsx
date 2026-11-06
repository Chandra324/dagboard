import { t } from '@microquant/model/core/i18n/locale';
import { modals } from '@mantine/modals';
import { gitReference } from '@microquant/contracts/sources';
import { NEW_PAGE_ID } from '@microquant/ui-kit/core/utils/constants.ts';

import { useDagboardContext } from '../../../providers/DagboardProvider/DagboardProvider.tsx';
import { EditGitBrickDialog } from './EditGitBrickDialog.tsx';
import { repinned } from './repinned.ts';

const EDIT_GIT_BRICK_MODAL_ID = 'edit-git-brick';

/**
 * Opens Edit this brick on a git library's brick. Once the change is a commit, every node
 * of the dagboard that uses that library at the brick's commit moves to the new one, as edits
 * Discard changes undoes.
 */
export const useEditGitBrickModal = () => {
  const nodesById = useDagboardContext((s) => s.nodesById);
  const updateNode = useDagboardContext((s) => s.updateNode);
  const id = useDagboardContext((s) => s.dashboard.id);

  return (brick: string) => {
    const git = gitReference(brick)!;
    const draft: { code?: string } = {};
    modals.open({
      modalId: EDIT_GIT_BRICK_MODAL_ID,
      title: t('Edit {brick}', { brick: git.path }),
      size: 'xl',
      // Neither closes it, so it never drops its code: Escape in the code editor would, unless
      // a widget in it took the key
      closeOnClickOutside: false,
      closeOnEscape: false,
      children: (
        <EditGitBrickDialog
          brick={brick}
          dagboard={id === NEW_PAGE_ID ? 'Untitled' : id}
          draft={draft}
          onCommitted={({ commit }) => {
            for (const [nodeId, functionId] of repinned(
              nodesById,
              git.repo,
              git.commit,
              commit
            )) {
              updateNode(nodeId, { functionId });
            }
            modals.close(EDIT_GIT_BRICK_MODAL_ID);
          }}
          onCancel={() => modals.close(EDIT_GIT_BRICK_MODAL_ID)}
        />
      ),
    });
  };
};
