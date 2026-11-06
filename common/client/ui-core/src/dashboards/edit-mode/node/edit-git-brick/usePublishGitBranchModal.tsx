import { t } from '@microquant/model/core/i18n/locale';
import { modals } from '@mantine/modals';
import { gitReference } from '@microquant/contracts/sources';

import { useDagboardContext } from '../../../providers/DagboardProvider/DagboardProvider.tsx';
import { PublishGitBranchDialog } from './PublishGitBranchDialog.tsx';
import { repinned } from './repinned.ts';

const PUBLISH_GIT_BRANCH_MODAL_ID = 'publish-git-branch';

/**
 * Opens Publish my changes on a git library's brick. Once the user's commits are pushed,
 * every node of the dagboard that uses that library at the brick's commit moves to the commit
 * pushed, in the user's repo, as edits Discard changes undoes.
 */
export const usePublishGitBranchModal = () => {
  const nodesById = useDagboardContext((s) => s.nodesById);
  const updateNode = useDagboardContext((s) => s.updateNode);

  return (brick: string) => {
    const git = gitReference(brick)!;
    modals.open({
      modalId: PUBLISH_GIT_BRANCH_MODAL_ID,
      title: t('Publish my changes'),
      size: 'lg',
      closeOnClickOutside: false,
      children: (
        <PublishGitBranchDialog
          brick={brick}
          onPublished={(published) => {
            const pushed = gitReference(published.brick!)!;
            for (const [nodeId, functionId] of repinned(
              nodesById,
              git.repo,
              git.commit,
              pushed.commit,
              pushed.repo
            )) {
              updateNode(nodeId, { functionId });
            }
          }}
          onClose={() => modals.close(PUBLISH_GIT_BRANCH_MODAL_ID)}
        />
      ),
    });
  };
};
