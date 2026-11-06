// The parts the Link tab's views share: Check again, the link with its Copy button, and a repo's
// link pinned to a commit or naming its branch.
import { useState } from 'react';
import { Button, CopyButton, Group, Stack, Switch, TextInput } from '@mantine/core';
import type { HostedRepo } from '@microquant/contracts/bundles';
import { t } from '@microquant/model/core/i18n/locale';

import { gitLink, shortCommit } from '../share.ts';

/** Asks the storage again where the dagboard is kept. */
export function CheckAgain({
  checking,
  onClick,
}: {
  checking: boolean;
  onClick: () => void;
}) {
  return (
    <Button size="xs" variant="default" loading={checking} onClick={onClick}>
      {t('Check again')}
    </Button>
  );
}

/** The link pinned to the commit, or naming the branch, for the latest there. */
export function PinnedLink({
  repo,
  dagboard,
  branch,
  commit,
  synced = false,
}: {
  repo: HostedRepo;
  dagboard: string;
  branch: string;
  commit: string;
  /** Whether the app commits to the branch as it syncs, rather than the user as they push. */
  synced?: boolean;
}) {
  const [latest, setLatest] = useState(false);
  return (
    <Stack gap="md">
      <LinkField link={gitLink(repo, dagboard, latest ? branch : commit)} />
      <Switch
        label={t('Always the latest on {branch}', { branch })}
        description={
          latest
            ? t(
                'It follows the branch, which changes as {synced, select, yes {it syncs} other {you push}}.',
                { synced: synced ? 'yes' : 'no' }
              )
            : t('Pinned to commit {commit}, so everyone sees the same version.', {
                commit: shortCommit(commit),
              })
        }
        checked={latest}
        onChange={(event) => setLatest(event.currentTarget.checked)}
      />
    </Stack>
  );
}

/** The link, read-only and selected on focus, with its Copy button. */
export function LinkField({ link }: { link: string }) {
  return (
    <Group gap="xs" wrap="nowrap" align="flex-end">
      <TextInput
        label={t('Link')}
        value={link}
        readOnly
        flex={1}
        data-testid="share-link"
        onFocus={(event) => event.currentTarget.select()}
      />
      <CopyButton value={link}>
        {({ copied, copy }) => (
          <Button variant="default" onClick={copy}>
            {copied ? t('Copied') : t('Copy')}
          </Button>
        )}
      </CopyButton>
    </Group>
  );
}
