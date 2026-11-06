import type { ReactNode } from 'react';
import { Stack, Text } from '@mantine/core';
import type { DagboardShare } from '@microquant/api-core';
import { t } from '@microquant/model/core/i18n/locale';

import { PlaceRow } from '../../../core/bundles/ShareParts.tsx';
import { hostName } from '../../../core/workspace-storage/RepoChooser.tsx';
import { PinnedLink } from './LinkParts.tsx';

/**
 * In a repo's branch the workspace is kept in: the link pinned to the commit the app last synced,
 * or naming the branch, which opens it for the people who can read the repo. `again` checks
 * again, while the repo has no commit yet.
 */
export function RepoLink({
  share: { repo, commit },
  dagboard,
  again,
}: {
  share: Extract<DagboardShare, { where: 'repo' }>;
  dagboard: string;
  again: ReactNode;
}) {
  if (commit === undefined) {
    return (
      <Stack align="flex-start">
        <Text size="sm">
          {t(
            'The repo {repo} has no commit yet. Save {name}, then check again once it syncs.',
            { repo: repo.path, name: dagboard }
          )}
        </Text>
        {again}
      </Stack>
    );
  }
  return (
    <Stack gap="md">
      <PlaceRow
        icon="tabler:brand-git"
        place={`${repo.host}/${repo.path}`}
        line={t(
          'Its link opens it for anyone who can read the repo on {host}. Only public repos open for now.',
          { host: hostName(repo.host) }
        )}
        testId="share-repo-readers"
      />
      <PinnedLink
        repo={repo}
        dagboard={dagboard}
        branch={repo.branch}
        commit={commit}
        synced
      />
    </Stack>
  );
}
