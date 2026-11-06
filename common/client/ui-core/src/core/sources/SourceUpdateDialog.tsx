// Check a source for updates, which Settings' Sources opens for a source the app reads at a
// version, such as a git source at its pinned commit: the backend reads what the source has now and
// answers what it changes beside the version the app reads, file by file, with a git source's
// commits. The user reviews it in the trust dialog, each file as its diff, as an update of a source
// in Sources is reviewed, with the source's dagboards it would put out of sync with their
// Logic Bricks and what a scan finds in the Logic Bricks and widgets' code it changes,
// and trusting it has the app read the new version from then on. It reports inline and
// shows no Iconify icon, as Add a source doesn't. Closing it goes back to Settings' Sources.
import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Button,
  Group,
  List,
  Loader,
  Modal,
  ScrollArea,
  Stack,
  Text,
  Title,
} from '@mantine/core';
import { isWidgetCode, type WorkspaceSources } from '@microquant/api-core';
import type {
  SourceFileChange,
  SourceUpdateReview,
} from '@microquant/contracts/sources';
import { t } from '@microquant/model/core/i18n/locale';

import { rejectionMessage } from '../backend/errors.ts';
import {
  CodeFindings,
  dagboardsDescription,
} from '../bundles/untrusted/CodeFindings.tsx';
import {
  TrustDialog,
  type TrustFile,
} from '../bundles/untrusted/TrustDialog.tsx';
import useOverlayStore from '../hooks/useOverlayStore.ts';
import { openSettings } from '../user-settings/openSettings.ts';
import {
  privateText,
  useSourceChanges,
  useWorkspaceSources,
  versionText,
} from './workspace-sources.ts';
import { useFocusReturnOnMount } from '../hooks/useFocusReturnOnMount.ts';

type Step =
  | { step: 'reading' }
  | { step: 'failed'; message: string }
  | { step: 'current'; review: SourceUpdateReview }
  | { step: 'review'; review: SourceUpdateReview; failed?: string };

export function SourceUpdateDialog() {
  const { sources } = useSourceChanges();
  const overlay = useOverlayStore((state) =>
    state.activeOverlay?.type === 'reviewSourceUpdate'
      ? state.activeOverlay
      : undefined
  );
  if (!sources || !overlay) return null;
  // Each check the user opens starts afresh
  return (
    <SourceUpdate
      key={overlay.namespace}
      sources={sources}
      namespace={overlay.namespace}
    />
  );
}

function SourceUpdate({
  sources,
  namespace,
}: {
  sources: WorkspaceSources;
  namespace: string;
}) {
  const { refresh } = useSourceChanges();
  const { data: listed } = useWorkspaceSources();
  const source = listed?.sources.find((s) => s.namespace === namespace);
  const title = source?.title ?? namespace;
  const [step, setStep] = useState<Step>({ step: 'reading' });
  const [applying, setApplying] = useState(false);
  // Each read starts a flow, and closing ends it: an answer for an earlier flow is dropped
  const flow = useRef(0);

  const read = async () => {
    const current = ++flow.current;
    setStep({ step: 'reading' });
    try {
      const review = await sources.reviewUpdate(namespace);
      if (current !== flow.current) return;
      setStep(
        review.to === review.from
          ? { step: 'current', review }
          : { step: 'review', review }
      );
    } catch (error) {
      if (current === flow.current) {
        setStep({ step: 'failed', message: await rejectionMessage(error) });
      }
    }
  };

  useEffect(() => {
    void read();
    return () => {
      flow.current++;
    };
  }, []);

  // Back to Settings' Sources, which shows the version the app reads
  const close = () => {
    flow.current++;
    openSettings('sources');
  };

  const apply = async (review: SourceUpdateReview) => {
    setApplying(true);
    try {
      await sources.applyUpdate({ namespace, version: review.to });
      refresh();
      close();
    } catch (error) {
      const failed = await rejectionMessage(error);
      setStep((shown) =>
        shown.step === 'review' ? { ...shown, failed } : shown
      );
      setApplying(false);
    }
  };

  // Mounted open and gone once closed, so Mantine can't give the focus back itself
  useFocusReturnOnMount();

  if (step.step === 'review') {
    const { review } = step;
    const files = review.files.flatMap((file) => {
      const shown = trustFile(file);
      return shown ? [shown] : [];
    });
    // The code a scan reads: the Logic Bricks' and widgets' files it adds or changes
    const checked = review.files.filter(
      ({ path, text }) =>
        text !== undefined &&
        (fileKind(path)?.kind === 'brick' || isWidgetCode(path))
    );
    return (
      <TrustDialog
        opened
        name={title}
        files={files}
        noBricks={t('No changes to Logic Bricks')}
        note={updateNote(title, review, source?.private === true)}
        findings={
          <>
            <Commits commits={review.commits} />
            <OutOfSync review={review} />
            <OtherFiles review={review} />
            <CodeFindings
              name={title}
              description={dagboardsDescription(
                files
                  .filter(({ kind }) => kind === 'dagboard')
                  .map(({ id }) => ({ id }))
              )}
              files={checked.map(({ path, text }) => ({ path, text: text! }))}
              {...(source && { modules: [source.library] })}
              update={{
                diff: checked.map(({ diff }) => diff ?? '').join(''),
                commits: review.commits,
              }}
            />
          </>
        }
        trusting={applying}
        failed={step.failed}
        trustLabel={t('Trust and update')}
        onTrust={() => void apply(review)}
        onCancel={close}
      />
    );
  }

  return (
    <Modal
      opened
      onClose={close}
      title={t('Check {name} for updates', { name: title })}
      size="lg"
    >
      {step.step === 'reading' && (
        <Group gap="sm">
          <Loader size="sm" />
          <Text size="sm">
            {t('Reading what {name} has now…', { name: title })}
          </Text>
        </Group>
      )}
      {step.step === 'current' && (
        <Stack>
          <Text size="sm" data-testid="source-current">
            {currentText(title, step.review.to)}
          </Text>
          <Group justify="flex-end">
            <Button onClick={close}>{t('OK')}</Button>
          </Group>
        </Stack>
      )}
      {step.step === 'failed' && (
        <Stack>
          <Alert color="red" title={t("Couldn't read {name}", { name: title })}>
            {step.message}
          </Alert>
          <Group justify="flex-end">
            <Button variant="default" onClick={close}>
              {t('Close')}
            </Button>
            <Button onClick={() => void read()} data-testid="source-retry">
              {t('Try again')}
            </Button>
          </Group>
        </Stack>
      )}
    </Modal>
  );
}

/**
 * What a file of the repo layout is, as the trust dialog lists it: a Logic Brick's code, by its
 * path, a dagboard, by its title, or a widget's file, by the widget's type. Undefined for its data
 * files and the files that say what it holds, such as `pyproject.toml` and `.dagboard/`'s.
 */
export function fileKind(
  path: string
): Pick<TrustFile, 'kind' | 'id'> | undefined {
  const dagboard = /^dagboards\/(.+)\.dgb$/.exec(path);
  if (dagboard) return { kind: 'dagboard', id: dagboard[1]! };
  const widget = /^widgets\/([^/]+)\//.exec(path);
  if (widget) return { kind: 'widget', id: widget[1]! };
  if (path.endsWith('.py') && !/^(?:\.dagboard|data|widgets)\//.test(path)) {
    return { kind: 'brick', id: path };
  }
  return undefined;
}

// A file's change, as its badge says it
const badge = (change: SourceFileChange['change']): string =>
  ({ added: t('new'), changed: t('changed'), removed: t('removed') })[change];

/**
 * A file the update changes, as the trust dialog shows it: its diff. One the user's saves not
 * pushed yet change too is kept as the user's, and its diff is from the user's version. Undefined
 * for one the dialog doesn't list.
 */
export function trustFile(file: SourceFileChange): TrustFile | undefined {
  const kind = fileKind(file.path);
  if (kind === undefined) return undefined;
  return {
    path: file.path,
    ...kind,
    badge: file.kept ? t('kept yours') : badge(file.change),
    ...(file.kept && {
      note: t(
        "You changed it too since you trusted the source, so your workspace keeps your version. This is how the source's differs from yours."
      ),
    }),
    ...(file.diff !== undefined
      ? { text: file.diff }
      : { missing: t('The source has no text of it to show') }),
  };
}

/**
 * What the update is, from the version the app reads to the source's newest, and that it keeps the
 * user's version of the files the user changed too.
 */
function updateNote(
  title: string,
  { from, to, files }: SourceUpdateReview,
  hidden: boolean
): string {
  const was = versionText(from);
  const now = versionText(to);
  const changed =
    was && now
      ? t('What changed in {name} from {was}, the version in use, to {now}.', {
          name: title,
          was,
          now,
        })
      : t('What changed in {name} since the version in use.', { name: title });
  const kept = files.some((file) => file.kept)
    ? `${changed} ${t('Your workspace keeps your version of each file you changed too.')}`
    : changed;
  // A private repo's code goes with a dagboard shared onward that pins its bricks
  return hidden ? `${kept} ${privateText()}` : kept;
}

/** What the check says when the source has nothing new. */
function currentText(title: string, version: string): string {
  const at = versionText(version);
  return at
    ? t('Nothing new: {name} is at its newest, {version}.', {
        name: title,
        version: at,
      })
    : t('Nothing new: {name} is up to date.', { name: title });
}

/** A git source's commits since the version the app reads, oldest first, by the first line of each message. */
export function Commits({ commits }: { commits: string[] }) {
  if (commits.length === 0) return null;
  return (
    <Stack gap={4} data-testid="update-commits">
      <Title order={6}>
        {t(
          '{count, plural, one {Its commit} other {Its # commits, oldest first}}',
          { count: commits.length }
        )}
      </Title>
      <ScrollArea.Autosize mah={120} type="auto">
        {commits.map((message, i) => (
          <Text key={i} size="sm" truncate>
            {message.split('\n')[0]}
          </Text>
        ))}
      </ScrollArea.Autosize>
    </Stack>
  );
}

/**
 * The source's dagboards whose nodes the update would put out of sync with their Logic Bricks, by
 * the metadata the source keeps, each with those bricks, by their module paths.
 */
function OutOfSync({ review }: { review: SourceUpdateReview }) {
  const dagboards = review.outOfSync ?? [];
  if (dagboards.length === 0) return null;
  return (
    <Alert
      color="yellow"
      title={t(
        '{count, plural, one {It would put a dagboard out of sync} other {It would put # dagboards out of sync}}',
        { count: dagboards.length }
      )}
      data-testid="update-out-of-sync"
    >
      <Stack gap={4}>
        <Text size="sm">
          {t(
            'It removes Logic Bricks they use, or changes their inputs or outputs. After the update, their nodes say what to fix.'
          )}
        </Text>
        <List size="sm">
          {dagboards.map(({ id, bricks }) => (
            <List.Item key={id}>
              {id}:{' '}
              {bricks
                .map((brick) => brick.replace(/^_private\//, ''))
                .join(', ')}
            </List.Item>
          ))}
        </List>
      </Stack>
    </Alert>
  );
}

/** The files the dialog doesn't list that the update changes, and the data files it leaves out. */
export function OtherFiles({
  review,
}: {
  review: Pick<SourceUpdateReview, 'files' | 'skipped'>;
}) {
  const others = review.files.filter(({ path }) => !fileKind(path));
  const data = others.filter(({ path }) => path.startsWith('data/'));
  const rest = others.filter(({ path }) => !path.startsWith('data/'));
  if (data.length + rest.length + review.skipped.length === 0) return null;
  return (
    <Stack gap={4} data-testid="update-other-files">
      {data.length > 0 && (
        <Text size="sm">
          {t('It also changes the data files {files}.', {
            files: data.map(({ path }) => path).join(', '),
          })}
        </Text>
      )}
      {rest.length > 0 && (
        <Text size="sm">
          {t(
            'It also changes {files}, {count, plural, one {which says} other {which say}} what the source holds.',
            {
              files: rest.map(({ path }) => path).join(', '),
              count: rest.length,
            }
          )}
        </Text>
      )}
      {review.skipped.length > 0 && (
        <Text size="sm">
          {t(
            'It leaves out the data files {files}, which are over the size limit for a source.',
            { files: review.skipped.join(', ') }
          )}
        </Text>
      )}
    </Stack>
  );
}
