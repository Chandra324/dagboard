// Publish my changes: the user's commits that a git library's brick is pinned to, which only
// this workspace has, go to a branch of a repo of theirs on GitHub, typically their fork of the
// library's repo, named as their local branch, with the token Share via git keeps. Each commit
// keeps its message and time. Once pushed, the dagboard moves each of its bricks of that library at
// that commit onto the commit pushed, an edit like any other until the dagboard is saved, through
// `onPublished`. The local branch stays as it was.
import { t } from '@microquant/model/core/i18n/locale';
import { useState } from 'react';
import {
  Alert,
  Anchor,
  Button,
  Group,
  List,
  Stack,
  Text,
  TextInput,
} from '@mantine/core';
import { hostedRepo, type HostedRepo } from '@microquant/contracts/bundles';
import {
  gitReference,
  type PublishGitBranchResponse,
} from '@microquant/contracts/sources';
import { tNodes } from '@microquant/ui-kit/core/i18n/useT.ts';
import { useQuery } from '@tanstack/react-query';

import { useBackend } from '../../../../core/backend/BackendProvider.tsx';
import { rejectionMessage } from '../../../../core/backend/errors.ts';
import {
  HostTokenField,
  useHostToken,
} from '../../../../core/bundles/HostTokenField.tsx';
import { commitLink } from '../../../../core/bundles/share-repo.ts';

interface PublishGitBranchDialogProps {
  /** The brick, `<repo>@<commit>/<module.path>`. */
  brick: string;
  onPublished: (published: PublishGitBranchResponse) => void;
  onClose: () => void;
}

// The repo a URL names, or why the app can't push to it
function forkOf(url: string): HostedRepo | string {
  const repo = hostedRepo(url);
  if (repo === undefined) return t("That isn't a repo's URL on GitHub.");
  return repo.host === 'github.com'
    ? repo
    : t('The app publishes your changes to GitHub alone for now.');
}

export function PublishGitBranchDialog({
  brick,
  onPublished,
  onClose,
}: PublishGitBranchDialogProps) {
  const { workspaceSources } = useBackend();
  const git = gitReference(brick)!;
  const upstream = hostedRepo(`https://${git.repo}`);
  // A URL, as the user's fork of the brick's repo would have it
  const urlExample = `https://github.com/you/${upstream?.path.split('/').at(-1) ?? 'repo'}`;
  // What the push would send, which a dry run answers without a token
  const { data: plan, error } = useQuery({
    queryKey: ['publishGitBranch', brick],
    queryFn: () =>
      workspaceSources!.publishGitBranch({
        brick,
        to: upstream!,
        dryRun: true,
      }),
    enabled: upstream !== undefined,
    retry: false,
  });
  const { status, keep, remember, remove } = useHostToken('github.com');
  const [url, setUrl] = useState('');
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string>();
  const [published, setPublished] = useState<{
    to: HostedRepo;
    done: PublishGitBranchResponse;
  }>();
  const fork = url.trim() === '' ? undefined : forkOf(url.trim());

  const run = async (step: () => Promise<void>) => {
    setBusy(true);
    setFailed(undefined);
    try {
      await step();
    } catch (rejection) {
      setFailed(await rejectionMessage(rejection));
    } finally {
      setBusy(false);
    }
  };
  const publish = (to: HostedRepo) =>
    run(async () => {
      await keep(token);
      setToken('');
      const done = await workspaceSources!.publishGitBranch({ brick, to });
      setPublished({ to, done });
      onPublished(done);
    });

  if (error) {
    return (
      <Alert color="red" title={t("Your changes can't be read")}>
        {error.message}
      </Alert>
    );
  }
  if (!plan || !status) {
    return <Text size="sm">{t('Reading your changes…')}</Text>;
  }
  if (plan.commits.length === 0) {
    return (
      <Stack data-testid="publish-git-branch">
        <Text size="sm">
          {t("{path} runs {repo}'s own commit {commit}, with no change of yours to publish. Edit this brick… makes one.", {
            path: git.path,
            repo: git.repo,
            commit: git.commit.slice(0, 7),
          })}
        </Text>
        <Group justify="flex-end">
          <Button variant="default" onClick={onClose}>
            {t('Close')}
          </Button>
        </Group>
      </Stack>
    );
  }

  return (
    <Stack data-testid="publish-git-branch">
      <Text size="sm">
        {t(
          "{count, plural, one {Your commit on {repo}'s commit {base} goes} other {Your # commits on {repo}'s commit {base} go}} to the branch {branch} of a repo of yours on GitHub, such as your fork of {repo}, which must have that commit.",
          { count: plan.commits.length, repo: git.repo, base: plan.base.slice(0, 7), branch: plan.branch },
        )}
        {upstream?.host === 'github.com' && (
          <>
            {' '}
            {tNodes('{fork}, or sync your fork, first.', {
              fork: (
                <Anchor
                  href={`https://github.com/${upstream.path}/fork`}
                  target="_blank"
                  rel="noopener noreferrer"
                  size="sm"
                >
                  {t('Fork it on GitHub')}
                </Anchor>
              ),
            })}
          </>
        )}
      </Text>
      <List size="sm" data-testid="publish-git-branch-commits">
        {plan.commits.map((message, i) => (
          <List.Item key={i}>{message}</List.Item>
        ))}
      </List>
      <TextInput
        label={t("Your repo's URL")}
        placeholder={urlExample}
        value={url}
        error={typeof fork === 'string' ? fork : undefined}
        spellCheck={false}
        autoComplete="off"
        disabled={busy}
        data-testid="publish-git-branch-repo"
        onChange={(event) => setUrl(event.currentTarget.value)}
      />
      <HostTokenField
        host="github.com"
        status={status}
        token={token}
        busy={busy}
        onToken={setToken}
        onRemember={(on) => void run(() => remember(on))}
        onRemove={() => void run(remove)}
      />
      {failed && (
        <Alert color="red" title={t('Not published')}>
          {failed}
        </Alert>
      )}
      {published && (
        <Alert color="green" data-testid="publish-git-branch-done">
          {tNodes('Published to {branch} of {repo}. This dagboard now uses its Logic Bricks at commit {commit}: save the dagboard to keep that.', {
            branch: published.done.branch,
            repo: published.to.path,
            commit: (
              <Anchor
                href={commitLink(published.to, published.done.commit!)}
                target="_blank"
                rel="noopener noreferrer"
                size="sm"
              >
                {published.done.commit!.slice(0, 7)}
              </Anchor>
            ),
          })}
        </Alert>
      )}
      <Group justify="flex-end">
        <Button variant="default" onClick={onClose} disabled={busy}>
          {published ? t('Close') : t('Cancel')}
        </Button>
        {!published && (
          <Button
            loading={busy}
            disabled={
              typeof fork !== 'object' || (!status.set && token.trim() === '')
            }
            onClick={() => typeof fork === 'object' && void publish(fork)}
            data-testid="publish-git-branch-save"
          >
            {t('Publish')}
          </Button>
        )}
      </Group>
    </Stack>
  );
}
