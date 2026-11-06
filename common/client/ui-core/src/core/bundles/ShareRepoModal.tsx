// Share via git (item 4), in one modal, which the Share dialog and the brick's Share open: the user
// publishes the workspace as a git repo on GitHub or GitLab. The modal takes the repo's URL, which
// the user's settings keep, and so the workspace's .dagboard/, and which the README's "Open in
// dagboard.ai" link names. The app commits the workspace's files and pushes them to the repo's
// default branch itself, in any browser, with the user's token for the host, which the window
// keeps as it keeps the AI key. A branch that moved since the last push shows the commits
// since, and the app pushes on top of them only once the user says so. Or the user commits and
// pushes with the git they already use: where the browser can keep a folder, as Chromium on
// desktop can, the workspace is kept in one in the repo layout, as "Kept in" chooses it, with the
// git commands to run there, and elsewhere the modal says that it needs such a browser, since a
// repo isn't shared as a zip. Where the app offers cloud drives, in any browser, the cloud
// option keeps the workspace in a folder in one, as Data does, and says how to share that
// folder with the drive's own sharing. Once the URL names a repo, each dagboard has its
// link, which opens it in the app from the repo's default branch. Each dagboard has
// "Commit its latest results". The modal reports inline. It looks as the Share dialog does:
// the repo's URL, then the ways to publish as cards, push from the app, your own git or a cloud
// drive, with the chosen one's details under them, the one the workspace is kept for chosen first.
import { useState, type ReactNode } from 'react';
import {
  Anchor,
  Button,
  Checkbox,
  Code,
  CopyButton,
  Group,
  List,
  Modal,
  Stack,
  Table,
  Text,
  TextInput,
} from '@mantine/core';
import {
  withoutCredentials,
  type HostedRepo,
  type RepoPush,
} from '@microquant/contracts/bundles';
import { t } from '@microquant/model/core/i18n/locale';

import useAllDashboardSearchMetadata from '../../dashboards/hooks/useAllDashboardSearchMetadata.ts';
import { useBackend } from '../backend/BackendProvider.tsx';
import { rejectionMessage } from '../backend/errors.ts';
import useOverlayStore from '../hooks/useOverlayStore.ts';
import { listingOrg } from '../tenant/scope.ts';
import { isSubmitEnter } from '../utils/keyboard.ts';
import { useScope } from '../tenant/TenantProvider.tsx';
import { useUserSettings } from '../user-settings/hooks/useUserSettings.ts';
import { useUserSettingsMutations } from '../user-settings/hooks/useUserSettingsSaver.ts';
import { ACCOUNT } from '../workspace-storage/DriveFolders.tsx';
import { KeptIn, KeptInDrive } from '../workspace-storage/StorageRows.tsx';
import { useStorageStatus } from '../workspace-storage/workspace-storage.ts';
import { HostTokenField, useHostToken } from './HostTokenField.tsx';
import { ShareTitle, WayCards, type ShareWay } from './ShareParts.tsx';
import {
  commitLink,
  dagboardLink,
  gitCommands,
  PUSH_MESSAGE,
  pushSummary,
  remoteError,
  repoOf,
} from './share-repo.ts';

// A URL, the same in every language
const EXAMPLE_REMOTE = 'https://github.com/you/dagboards';

export function ShareRepoModal() {
  const { bundles } = useBackend();
  const opened = useOverlayStore(
    (state) => state.activeOverlay?.type === 'shareRepo'
  );
  const setActiveOverlay = useOverlayStore((state) => state.setActiveOverlay);

  if (!bundles) return null;

  return (
    <Modal
      opened={opened}
      onClose={() => setActiveOverlay(null)}
      title={<ShareTitle icon="tabler:brand-git" title={t('Share via git')} />}
      size="lg"
      radius="lg"
      padding={24}
    >
      <ShareSteps />
    </Modal>
  );
}

type Way = 'push' | 'git' | 'drive';

function ShareSteps() {
  const { storage, hostTokens } = useBackend();
  // Only where the browser can keep a folder
  const keepsFolder = storage?.chooseFolder !== undefined;
  // Only where the app offers cloud drives, apart from the subscriber's account, whose folders only they open
  const keepsInDrive =
    storage?.signInDrive !== undefined &&
    (storage.drives ?? []).some(({ id }) => id !== ACCOUNT);
  const { data: status } = useStorageStatus();
  const folder = status?.location === 'folder' ? status.folder : undefined;
  const { data: remote = '' } = useUserSettings((s) => s.gitRemote ?? '');
  const [chosen, setChosen] = useState<Way>();

  const ways: ShareWay<Way>[] = [
    ...(hostTokens
      ? [
          {
            value: 'push' as const,
            icon: 'tabler:cloud-upload',
            title: t('Push from the app'),
            hint: t('With your GitHub or GitLab token'),
          },
        ]
      : []),
    {
      value: 'git',
      icon: 'tabler:terminal-2',
      title: t('With your own git'),
      hint: t('From a folder on this device'),
    },
    ...(keepsInDrive
      ? [
          {
            value: 'drive' as const,
            icon: 'tabler:cloud',
            title: t('In a cloud drive'),
            hint: t("Shared with the drive's own sharing"),
          },
        ]
      : []),
  ];
  // The way the workspace is kept for, until the user picks one
  const kept: Way =
    folder?.drive && folder.drive.id !== ACCOUNT && keepsInDrive
      ? 'drive'
      : folder || !hostTokens
        ? 'git'
        : 'push';
  const way = chosen ?? kept;

  return (
    <Stack gap="lg">
      <Text size="sm" c="dimmed">
        {t(
          'Publish the dagboards and Logic Bricks on GitHub or GitLab, with a README that opens them in the app.'
        )}
      </Text>
      {/* Starts again from the URL saved, once it changes */}
      <RemoteField key={remote} remote={remote} />
      <WayCards
        label={t('How to publish')}
        ways={ways}
        value={way}
        onChange={setChosen}
      >
        {way === 'push' ? (
          <PushStep repo={repoOf(remote)} />
        ) : way === 'drive' ? (
          <KeptInDrive />
        ) : (
          <Stack gap="xs">
            {keepsFolder ? (
              <>
                <Text size="xs" c="dimmed">
                  {t(
                    'Keep the workspace in a folder on this device, synced as you work. Choose an empty folder or a clone of the repo.'
                  )}
                </Text>
                <KeptIn />
              </>
            ) : (
              <Text size="sm" data-testid="share-repo-no-folder">
                {t(
                  'Writing to a folder on this device needs Chrome or Edge on a computer. In this browser, push from the app{drive, select, yes { or keep them in a cloud drive.} other {.}}',
                  { drive: keepsInDrive ? 'yes' : 'no' }
                )}
              </Text>
            )}
            <Text size="sm">
              {folder
                ? t('In a terminal, in the folder {folder}:', {
                    folder: folder.name,
                  })
                : t('In a terminal, in the folder the workspace is kept in:')}
            </Text>
            <Code block data-testid="git-commands">
              {gitCommands(remote)}
            </Code>
            <Group gap="sm" wrap="nowrap" align="flex-start">
              <CopyButton value={gitCommands(remote)}>
                {({ copied, copy }) => (
                  <Button
                    size="xs"
                    variant="default"
                    fw={400}
                    style={{ flexShrink: 0 }}
                    onClick={copy}
                  >
                    {copied ? t('Copied') : t('Copy the commands')}
                  </Button>
                )}
              </CopyButton>
              <Text size="xs" c="dimmed">
                {t(
                  'In a clone of the repo, skip git init and git remote add. The folder syncs as you work. Commit and push again to share changes.'
                )}
              </Text>
            </Group>
          </Stack>
        )}
      </WayCards>
      <Step title={t("Each dagboard's link")}>
        <Links repo={repoOf(remote)} />
      </Step>
      <Step title={t('Results')}>
        <Results />
      </Step>
    </Stack>
  );
}

function Step({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Stack gap={6}>
      <Text size="sm" fw={600}>
        {title}
      </Text>
      {children}
    </Stack>
  );
}

/**
 * The repo's URL, which saves as the user leaves the field or presses Enter. One that isn't a
 * repo's on GitHub or GitLab says why under the field and saves nothing, and an empty one saves
 * none.
 */
function RemoteField({ remote }: { remote: string }) {
  const { setGitRemote } = useUserSettingsMutations();
  const [url, setUrl] = useState(remote);
  // The URL last saved, so that leaving the field after Enter doesn't save it again
  const [saved, setSaved] = useState(remote);
  const [error, setError] = useState<string>();
  const repo = repoOf(saved);

  const save = () => {
    // A URL with a token in it saves without, since the settings are the workspace's files
    const given = withoutCredentials(url);
    const refused = given === '' ? undefined : remoteError(given);
    setError(refused);
    if (refused) return;
    setUrl(given);
    if (given !== saved) {
      setSaved(given);
      setGitRemote(given || undefined);
    }
  };

  return (
    <Stack gap={4}>
      <TextInput
        label={t('Repo URL')}
        description={t(
          'Create an empty repo with no README at {github} or {gitlab}, then paste its URL.',
          { github: 'github.com/new', gitlab: 'gitlab.com/projects/new' }
        )}
        placeholder={EXAMPLE_REMOTE}
        value={url}
        error={error}
        spellCheck={false}
        autoComplete="off"
        data-testid="git-remote"
        onChange={(event) => {
          setUrl(event.currentTarget.value);
          setError(undefined);
        }}
        onBlur={save}
        onKeyDown={(event) => {
          if (!isSubmitEnter(event)) return;
          event.preventDefault();
          save();
        }}
      />
      <Text size="xs" c="dimmed" data-testid="readme-links">
        {repo
          ? t(
              'The README links to {repo}, to open its dagboards in the app from its default branch.',
              { repo: `${repo.host}/${repo.path}` }
            )
          : t('The README links to the repo, to open its dagboards in the app.')}
      </Text>
    </Stack>
  );
}

/**
 * The app's own commit and push, once the URL names a repo: the user's token for its host,
 * the commit's message, and how the push went.
 */
function PushStep({ repo }: { repo?: HostedRepo }) {
  if (!repo) {
    return (
      <Text size="xs" c="dimmed">
        {t("Add the repo's URL first.")}
      </Text>
    );
  }
  // Starts again for another repo
  return <Pusher key={`${repo.host}/${repo.path}`} repo={repo} />;
}

/**
 * The token field, the commit's message and Commit and push, which keeps the token pasted first.
 * A push refused because the branch moved offers to push on top of it.
 */
function Pusher({ repo }: { repo: HostedRepo }) {
  const { bundles } = useBackend();
  const { status, keep, remember, remove } = useHostToken(repo.host);
  const [token, setToken] = useState('');
  const [message, setMessage] = useState(PUSH_MESSAGE);
  const [busy, setBusy] = useState(false);
  const [pushed, setPushed] = useState<RepoPush>();
  const [failed, setFailed] = useState<string>();

  if (!status) return null;

  const run = async (step: () => Promise<void>) => {
    setBusy(true);
    setFailed(undefined);
    try {
      await step();
    } catch (error) {
      setFailed(await rejectionMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const push = (onTop: boolean) =>
    run(async () => {
      setPushed(undefined);
      await keep(token);
      setToken('');
      setPushed(
        await bundles!.pushRepo({
          repo,
          message: message.trim(),
          ...(onTop && { onTop }),
        })
      );
    });

  return (
    <Stack gap="xs">
      <HostTokenField
        host={repo.host}
        status={status}
        token={token}
        busy={busy}
        onToken={setToken}
        onRemember={(on) => void run(() => remember(on))}
        onRemove={() => void run(remove)}
      />
      <TextInput
        label={t('Commit message')}
        value={message}
        disabled={busy}
        data-testid="push-message"
        onChange={(event) => setMessage(event.currentTarget.value)}
      />
      <Group>
        <Button
          size="xs"
          loading={busy}
          disabled={
            (!status.set && token.trim() === '') || message.trim() === ''
          }
          onClick={() => void push(false)}
        >
          {t('Commit and push')}
        </Button>
      </Group>
      {pushed && (
        <Pushed
          repo={repo}
          push={pushed}
          busy={busy}
          onTop={() => void push(true)}
        />
      )}
      {failed && (
        <Text size="sm" c="red" data-testid="push-failed">
          {failed}
        </Text>
      )}
    </Stack>
  );
}

/** How a push went: its commit, or the commits a moved branch has since, and Push on top. */
function Pushed({
  repo,
  push,
  busy,
  onTop,
}: {
  repo: HostedRepo;
  push: RepoPush;
  busy: boolean;
  onTop: () => void;
}) {
  if (push.kind !== 'moved') {
    return (
      <Text size="sm" data-testid="push-outcome">
        {pushSummary(push)}{' '}
        <Anchor
          href={commitLink(repo, push.commit)}
          target="_blank"
          rel="noopener noreferrer"
          size="sm"
        >
          {t('See the commit')}
        </Anchor>
      </Text>
    );
  }
  return (
    <Stack gap={6} data-testid="push-outcome">
      <Text size="sm">{pushSummary(push)}</Text>
      {push.commits.length > 0 && (
        <List size="sm">
          {push.commits.map((commit, i) => (
            <List.Item key={i}>{commit.split('\n')[0]}</List.Item>
          ))}
        </List>
      )}
      <Text size="xs" c="dimmed">
        {t(
          "Pushing on top replaces the workspace's files on {branch} and keeps its other files.",
          { branch: push.branch }
        )}
      </Text>
      <Group>
        <Button
          size="xs"
          variant="default"
          fw={400}
          disabled={busy}
          onClick={onTop}
        >
          {t('Push on top')}
        </Button>
      </Group>
    </Stack>
  );
}

/** The workspace's dagboards, by id, in order. */
function useDagboardIds(): string[] {
  const scope = useScope();
  const { data: dagboards = [] } = useAllDashboardSearchMetadata(
    listingOrg(scope)
  );
  return [...new Set(dagboards.map(({ dashboardId }) => dashboardId))].sort();
}

/**
 * Each dagboard's link, once the URL names a repo on GitHub or GitLab: it opens the
 * dagboard in the app from the repo's default branch, for anyone who can read the repo.
 */
function Links({ repo }: { repo?: HostedRepo }) {
  const ids = useDagboardIds();

  if (!repo) {
    return (
      <Text size="xs" c="dimmed">
        {t(
          "Add the URL to get each dagboard's link, for anyone who can read the repo."
        )}
      </Text>
    );
  }
  if (ids.length === 0) return <Text size="sm">{t('No dagboards yet.')}</Text>;
  return (
    <Stack gap={4}>
      <Text size="xs" c="dimmed">
        {t(
          "Each link opens its dagboard from the repo's default branch, as last pushed, for anyone who can read the repo."
        )}
      </Text>
      <Table data-testid="dagboard-links">
        <Table.Thead>
          <Table.Tr>
            <Table.Th>{t('Dagboard')}</Table.Th>
            <Table.Th>{t('Link')}</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {ids.map((id) => {
            const link = dagboardLink(repo, id);
            return (
              <Table.Tr key={id}>
                <Table.Td>{id}</Table.Td>
                <Table.Td>
                  <Stack gap={4} align="flex-start">
                    <Anchor
                      href={link}
                      target="_blank"
                      rel="noopener noreferrer"
                      size="xs"
                      style={{ wordBreak: 'break-all' }}
                    >
                      {link}
                    </Anchor>
                    <CopyButton value={link}>
                      {({ copied, copy }) => (
                        <Button
                          size="xs"
                          variant="default"
                          fw={400}
                          aria-label={t('Copy the link of {name}', { name: id })}
                          onClick={copy}
                        >
                          {copied ? t('Copied') : t('Copy the link')}
                        </Button>
                      )}
                    </CopyButton>
                  </Stack>
                </Table.Td>
              </Table.Tr>
            );
          })}
        </Table.Tbody>
      </Table>
    </Stack>
  );
}

/** Each dagboard's "Commit its latest results", the user setting a dagboard's settings keep too. */
function Results() {
  const ids = useDagboardIds();
  const { data: committed = [] } = useUserSettings(
    (s) => s.committedResults ?? []
  );
  const { setResultsCommitted } = useUserSettingsMutations();

  return (
    <Stack gap={4}>
      <Text size="xs" c="dimmed">
        {t(
          'Latest results stay out of git unless you commit them. They hold every value the widgets and Logic Bricks last showed, which can include the data the bricks read or fetched. Anyone who can read the repo sees them, in {file}.',
          { file: 'dagboards/<title>.results.json' }
        )}
      </Text>
      {ids.length === 0 ? (
        <Text size="sm">{t('No dagboards yet.')}</Text>
      ) : (
        <Table data-testid="commit-results">
          <Table.Thead>
            <Table.Tr>
              <Table.Th>{t('Dagboard')}</Table.Th>
              <Table.Th>{t('Commit its latest results')}</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {ids.map((id) => (
              <Table.Tr key={id}>
                <Table.Td>{id}</Table.Td>
                <Table.Td>
                  <Checkbox
                    aria-label={t('Commit the latest results of {name}', { name: id })}
                    checked={committed.includes(id)}
                    onChange={(event) =>
                      setResultsCommitted(id, event.currentTarget.checked)
                    }
                  />
                </Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      )}
    </Stack>
  );
}
