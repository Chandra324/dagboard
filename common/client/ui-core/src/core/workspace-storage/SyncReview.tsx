// A sync that stopped for the user's word, as the storage's sync row shows it: what it would
// delete in this browser, since the folder no longer has it, and what it would replace with the
// folder's versions, by kind, with their names. Continue does it, once the backend has copied each
// to the folder's conflicts folder, Keep them writes this browser's versions back to the folder
// instead, and Cancel leaves the workspace as it is: the folder doesn't sync until the user
// decides, as the row says. Once the user continues, until the next sync they confirm, the row says
// what Undo last sync brings back, here and then in the folder. The first sync with a folder just
// chosen stops too, deleting nothing, and says what it adds to the folder and to this browser,
// with Continue and Cancel alone, since it keeps all of this browser's work already. Where that
// folder keeps another workspace, which the sync doesn't merge, it names both workspaces, and the
// user keeps this browser's, keeps the folder's, or cancels.
import { Button, Group, Paper, Stack, Text } from '@mantine/core';
import type {
  WorkspaceFolder,
  WorkspaceSyncChange,
  WorkspaceSyncFirst,
  WorkspaceSyncReview,
  WorkspaceSyncUndo,
} from '@microquant/api-core';
import { formatList, t } from '@microquant/model/core/i18n/locale';

import type { FolderAction } from './workspace-storage.ts';

// The names shown of each kind, before "and N more"
const SHOWN = 8;

const KINDS: readonly WorkspaceSyncChange['kind'][] = [
  'dagboard',
  'brick',
  'widget',
  'data',
  'settings',
];

// How many of a kind, with their names
function kindLine(kind: WorkspaceSyncChange['kind'], names: string[]): string {
  const ids =
    names.length > SHOWN
      ? t('{named} and {more} more', {
          named: formatList(names.slice(0, SHOWN)),
          more: names.length - SHOWN,
        })
      : formatList(names);
  const count = names.length;
  switch (kind) {
    case 'dagboard':
      return t('{count, plural, one {# dagboard} other {# dagboards}}: {ids}', { count, ids });
    case 'brick':
      return t('{count, plural, one {# Logic Brick} other {# Logic Bricks}}: {ids}', { count, ids });
    case 'widget':
      return t('{count, plural, one {# widget} other {# widgets}}: {ids}', { count, ids });
    case 'data':
      return t('{count, plural, one {# data file} other {# data files}}: {ids}', { count, ids });
    default:
      return t('{count, plural, one {# settings file} other {# settings files}}: {ids}', { count, ids });
  }
}

// A line for each kind the changes have
function kindLines(changes: readonly WorkspaceSyncChange[]): string[] {
  return KINDS.flatMap((kind) => {
    const names = changes
      .filter((change) => change.kind === kind)
      .map(({ name }) => name);
    return names.length === 0 ? [] : [kindLine(kind, names)];
  });
}

export function SyncReviewPrompt({
  folder,
  review,
  action,
  canKeep,
  onCancel,
  onContinued,
}: {
  folder: WorkspaceFolder;
  review: WorkspaceSyncReview;
  action: FolderAction;
  /** Whether the backend can keep this browser's versions instead, which Keep them asks for. */
  canKeep: boolean;
  onCancel: () => void;
  /** Called once Continue's sync is done. */
  onContinued?: () => void;
}) {
  const { run, working } = action;
  if (review.first?.another) {
    return (
      <AnotherWorkspacePrompt
        folder={folder}
        first={review.first}
        action={action}
        canKeep={canKeep}
        onCancel={onCancel}
        onContinued={onContinued}
      />
    );
  }
  if (review.first) {
    return (
      <FirstSyncPrompt
        folder={folder}
        first={review.first}
        action={action}
        onCancel={onCancel}
        onContinued={onContinued}
      />
    );
  }
  return (
    <Paper
      withBorder
      p="sm"
      maw={480}
      role="alertdialog"
      aria-label={t('Sync review')}
      data-testid="storage-sync-review"
    >
      <Stack gap={6}>
        {review.deleted.length > 0 && (
          <>
            <Text size="sm" fw={500}>
              {t(
                'This sync would delete from this browser what {folder} no longer has:',
                { folder: folder.name }
              )}
            </Text>
            {kindLines(review.deleted).map((line) => (
              <Text key={line} size="xs">
                {line}
              </Text>
            ))}
          </>
        )}
        {review.replaced.length > 0 && (
          <>
            <Text size="sm" fw={500}>
              {t(
                'It would replace these in this browser with the versions in {folder}:',
                { folder: folder.name }
              )}
            </Text>
            {kindLines(review.replaced).map((line) => (
              <Text key={line} size="xs">
                {line}
              </Text>
            ))}
          </>
        )}
        <Text size="xs" c="dimmed">
          {canKeep
            ? t(
                "Continue copies each to the conflicts folder in {folder} first. Keep them writes this browser's versions back to {folder} instead. Cancel leaves the workspace as it is, and it doesn't sync until you decide.",
                { folder: folder.name }
              )
            : t(
                "Continue copies each to the conflicts folder in {folder} first. Cancel leaves the workspace as it is, and it doesn't sync until you decide.",
                { folder: folder.name }
              )}
        </Text>
        <Group gap="xs">
          <Button
            size="xs"
            color="red"
            loading={working}
            onClick={() =>
              void run((port) => port.confirmSync!()).then(
                (ok) => ok && onContinued?.()
              )
            }
          >
            {t('Continue')}
          </Button>
          {canKeep && (
            <Button
              size="xs"
              variant="light"
              disabled={working}
              onClick={() => void run((port) => port.keepSync!())}
            >
              {t('Keep them')}
            </Button>
          )}
          <Button
            size="xs"
            variant="default"
            disabled={working}
            onClick={onCancel}
          >
            {t('Cancel')}
          </Button>
        </Group>
      </Stack>
    </Paper>
  );
}

// The first sync's review: what it adds to each side, with Continue and Cancel
function FirstSyncPrompt({
  folder,
  first,
  action,
  onCancel,
  onContinued,
}: {
  folder: WorkspaceFolder;
  first: WorkspaceSyncFirst;
  action: FolderAction;
  onCancel: () => void;
  onContinued?: () => void;
}) {
  const { run, working } = action;
  return (
    <Paper
      withBorder
      p="sm"
      maw={480}
      role="alertdialog"
      aria-label={t('Sync review')}
      data-testid="storage-sync-review"
    >
      <Stack gap={6}>
        {first.toFolder.length > 0 && (
          <>
            <Text size="sm" fw={500}>
              {t('The first sync with {folder} adds these to it from this browser:', {
                folder: folder.name,
              })}
            </Text>
            {kindLines(first.toFolder).map((line) => (
              <Text key={line} size="xs">
                {line}
              </Text>
            ))}
          </>
        )}
        {first.toBrowser.length > 0 && (
          <>
            <Text size="sm" fw={500}>
              {first.toFolder.length > 0
                ? t('It adds these to this browser from {folder}:', {
                    folder: folder.name,
                  })
                : t(
                    'The first sync with {folder} adds these to this browser from it:',
                    { folder: folder.name }
                  )}
            </Text>
            {kindLines(first.toBrowser).map((line) => (
              <Text key={line} size="xs">
                {line}
              </Text>
            ))}
          </>
        )}
        <Text size="xs" c="dimmed">
          {t(
            "It deletes nothing. Continue syncs them. Cancel leaves the workspace as it is, and it doesn't sync with {folder} until you decide.",
            { folder: folder.name }
          )}
        </Text>
        <Group gap="xs">
          <Button
            size="xs"
            loading={working}
            onClick={() =>
              void run((port) => port.confirmSync!()).then(
                (ok) => ok && onContinued?.()
              )
            }
          >
            {t('Continue')}
          </Button>
          <Button
            size="xs"
            variant="default"
            disabled={working}
            onClick={onCancel}
          >
            {t('Cancel')}
          </Button>
        </Group>
      </Stack>
    </Paper>
  );
}

// The first sync's review where the folder keeps another workspace: each side's, with Keep this
// browser's, Keep the one in the folder and Cancel
function AnotherWorkspacePrompt({
  folder,
  first,
  action,
  canKeep,
  onCancel,
  onContinued,
}: {
  folder: WorkspaceFolder;
  first: WorkspaceSyncFirst;
  action: FolderAction;
  canKeep: boolean;
  onCancel: () => void;
  onContinued?: () => void;
}) {
  const { run, working } = action;
  return (
    <Paper
      withBorder
      p="sm"
      maw={480}
      role="alertdialog"
      aria-label={t('Sync review')}
      data-testid="storage-sync-review"
    >
      <Stack gap={6}>
        <Text size="sm" fw={500}>
          {t(
            "{folder} keeps another workspace, with nothing in common with this browser's. Which one do you keep?",
            { folder: folder.name }
          )}
        </Text>
        <Text size="sm">{t("This browser's has:")}</Text>
        {kindLines(first.toFolder).map((line) => (
          <Text key={line} size="xs">
            {line}
          </Text>
        ))}
        <Text size="sm">
          {t('The one in {folder} has:', { folder: folder.name })}
        </Text>
        {kindLines(first.toBrowser).map((line) => (
          <Text key={line} size="xs">
            {line}
          </Text>
        ))}
        <Text size="xs" c="dimmed">
          {canKeep
            ? t(
                "Keep this browser's writes it to {folder} in place of the one there. Keep the one in {folder} replaces this browser's with it, which Undo last sync can take back. Either copies what it replaces to the conflicts folder in {folder} first. Cancel leaves both as they are, and the workspace doesn't sync with {folder} until you decide.",
                { folder: folder.name }
              )
            : t(
                "Keep the one in {folder} replaces this browser's with it, which Undo last sync can take back, after copying this browser's to the conflicts folder in {folder}. Cancel leaves both as they are, and the workspace doesn't sync with {folder} until you decide.",
                { folder: folder.name }
              )}
        </Text>
        <Group gap="xs">
          {canKeep && (
            <Button
              size="xs"
              loading={working}
              onClick={() =>
                void run((port) => port.keepSync!()).then(
                  (ok) => ok && onContinued?.()
                )
              }
            >
              {t("Keep this browser's")}
            </Button>
          )}
          <Button
            size="xs"
            color="red"
            variant="light"
            disabled={working}
            onClick={() =>
              void run((port) => port.confirmSync!()).then(
                (ok) => ok && onContinued?.()
              )
            }
          >
            {t('Keep the one in {folder}', { folder: folder.name })}
          </Button>
          <Button
            size="xs"
            variant="default"
            disabled={working}
            onClick={onCancel}
          >
            {t('Cancel')}
          </Button>
        </Group>
      </Stack>
    </Paper>
  );
}

/** What Undo last sync brings back in this browser and then in the folder, by kind, with their names. */
export function SyncUndoNote({
  folder,
  undo,
}: {
  folder: WorkspaceFolder;
  undo: WorkspaceSyncUndo;
}) {
  return (
    <Stack gap={2} data-testid="storage-sync-undo">
      <Text size="xs" c="dimmed">
        {t(
          'Undo last sync brings back what it deleted or replaced, in this browser and then in {folder}:',
          { folder: folder.name }
        )}
      </Text>
      {kindLines([...undo.deleted, ...undo.replaced]).map((line) => (
        <Text key={line} size="xs" c="dimmed">
          {line}
        </Text>
      ))}
    </Stack>
  );
}
