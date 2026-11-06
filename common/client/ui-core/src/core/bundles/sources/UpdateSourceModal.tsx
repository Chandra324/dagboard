// Update a source, for a backend with sources, which Settings' Storage opens for the
// dagboards the user added from one source: the backend reads it again, a repo at its ref, with the
// messages of its commits since the one the user trusted, a folder in a cloud drive by the drive's
// id for it, once the user signed in, or the folder the user picks again, and answers what
// the update would change, file by file. The user reviews it in the trust
// dialog, each file as its diff from the workspace's version, a widget's files too, with
// what the scan finds in the bricks and widgets it changes and the outside widget packages
// it installs, and trusting it writes the update. A file the user changed too keeps the user's version. A source added from
// a .zip by an earlier version of the app isn't updated: the modal says so. It reports inline and shows no Iconify
// icon, as the import modal doesn't.
import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Button,
  Group,
  Loader,
  Modal,
  Stack,
  Text,
} from '@mantine/core';
import {
  isWidgetCode,
  type BundleOrigin,
  type BundlePreview,
  type Bundles,
  type BundleWidget,
  type SourceRead,
  type Sources,
  type SourceUpdate,
  type UpdatedFile,
} from '@microquant/api-core';
import { originName } from '@microquant/contracts/bundles';
import { t } from '@microquant/model/core/i18n/locale';
import { useQueryClient } from '@tanstack/react-query';

import { useBackend } from '../../backend/BackendProvider.tsx';
import { rejectionMessage } from '../../backend/errors.ts';
import useOverlayStore from '../../hooks/useOverlayStore.ts';
import { refreshImported } from '../imported-queries.ts';
import {
  CodeFindings,
  dagboardsDescription,
} from '../untrusted/CodeFindings.tsx';
import { TrustDialog, type TrustFile } from '../untrusted/TrustDialog.tsx';
import {
  driveNeed,
  DriveNeedButton,
  sourceDrive,
  type DriveNeed,
} from './drives.tsx';
import { DRIVE_NAMES, originKey, originText, shortCommit } from './sources.ts';
import { useFocusReturnOnMount } from '../../hooks/useFocusReturnOnMount.ts';

type Step =
  | { step: 'reading' }
  | { step: 'pick'; failed?: string; need?: DriveNeed }
  | {
      step: 'review';
      read: SourceRead;
      update: SourceUpdate;
      preview: BundlePreview;
      failed?: string;
    }
  | { step: 'current'; read: SourceRead };

export function UpdateSourceModal() {
  const { bundles, sources } = useBackend();
  const overlay = useOverlayStore((state) =>
    state.activeOverlay?.type === 'updateSource'
      ? state.activeOverlay
      : undefined
  );
  if (!bundles || !sources || !overlay) return null;
  // Each update the user opens starts afresh
  return (
    <UpdateSource
      key={originKey(overlay.origin)}
      bundles={bundles}
      sources={sources}
      origin={overlay.origin}
      dagboards={overlay.dagboards}
    />
  );
}

function UpdateSource({
  bundles,
  sources,
  origin,
  dagboards,
}: {
  bundles: Bundles;
  sources: Sources;
  origin: BundleOrigin;
  dagboards: string[];
}) {
  const setActiveOverlay = useOverlayStore((state) => state.setActiveOverlay);
  const queryClient = useQueryClient();
  const readsAtOnce = origin.kind === 'git' || origin.kind === 'drive';
  const [step, setStep] = useState<Step>(
    readsAtOnce ? { step: 'reading' } : { step: 'pick' }
  );
  const [trusting, setTrusting] = useState(false);
  // Each read starts a flow, and closing ends it: an answer for an earlier flow is dropped
  const flow = useRef(0);

  // Reads the source again, and what the update would change, unless the user closed it meanwhile
  const read = async (reading: () => Promise<SourceRead | undefined>) => {
    const current = ++flow.current;
    const inFlow = () => current === flow.current;
    setStep({ step: 'reading' });
    try {
      const source = await reading();
      if (!inFlow()) return;
      if (source === undefined) {
        setStep({ step: 'pick' });
        return;
      }
      const [update, preview] = await Promise.all([
        bundles.update({
          dagboards,
          origin: source.origin,
          bundle: source.bundle,
          untrusted: true,
        }),
        bundles.preview(source.bundle),
      ]);
      if (!inFlow()) return;
      setStep(
        update.files.length === 0
          ? { step: 'current', read: source }
          : { step: 'review', read: source, update, preview }
      );
    } catch (error) {
      const drive =
        origin.kind === 'drive'
          ? sourceDrive(sources.drives, origin.drive)
          : undefined;
      const need = drive && (await driveNeed(error, drive));
      if (inFlow()) {
        setStep(
          need
            ? { step: 'pick', need }
            : { step: 'pick', failed: await rejectionMessage(error) }
        );
      }
    }
  };

  // A repo and a drive's folder are read again at once, and a folder once the user picks it again
  useEffect(() => {
    if (readsAtOnce) {
      void read(() => readAgain(sources, origin));
    }
    return () => {
      flow.current++;
    };
  }, []);

  const close = () => {
    flow.current++;
    setActiveOverlay(null);
  };

  // Writes the update, or, for a source that changes none of the files, the commit it's at now
  const trust = async (source: SourceRead) => {
    setTrusting(true);
    try {
      await bundles.update({
        dagboards,
        origin: source.origin,
        bundle: source.bundle,
      });
      refreshImported(queryClient);
      close();
    } catch (error) {
      const failed = await rejectionMessage(error);
      setStep((step) =>
        step.step === 'review' ? { ...step, failed } : { step: 'pick', failed }
      );
      setTrusting(false);
    }
  };

  // Mounted open and gone once closed, so Mantine can't give the focus back itself
  useFocusReturnOnMount();

  if (step.step === 'review') {
    const { read: source, update, preview } = step;
    const name = originName(source.origin);
    // The bricks and widgets' files it takes
    const taken = update.files.filter(
      ({ kind, kept, refused }) =>
        (kind === 'brick' || kind === 'widget') && !kept && refused === undefined
    );
    const data = update.files.filter(({ kind }) => kind === 'data');
    const widgets = update.files.filter(({ kind }) => kind === 'widget');
    return (
      <TrustDialog
        opened
        name={name}
        files={update.files
          .filter(({ kind }) => kind !== 'data')
          .map(trustFile)}
        noBricks={t('No changes to Logic Bricks')}
        runtimes={preview.runtimes}
        widgets={takenWidgets(widgets, preview.widgets)}
        missing={preview}
        note={updateNote(origin, source.origin, update.files)}
        findings={
          <>
            {data.length > 0 && <DataFiles files={data} />}
            {widgets.some(({ kept }) => kept) && (
              <KeptWidgets files={widgets} />
            )}
            <CodeFindings
              name={name}
              description={dagboardsDescription(
                preview.dagboards
                  .filter(({ id }) => dagboards.includes(id))
                  .map(({ id, searchMetadata }) => ({
                    id,
                    description: searchMetadata?.singleValue.description,
                  }))
              )}
              files={taken.flatMap(({ kind, path, text }) =>
                text !== undefined && (kind === 'brick' || isWidgetCode(path))
                  ? [{ path, text }]
                  : []
              )}
              modules={update.modules}
              update={{
                diff: taken.map(({ diff }) => diff).join(''),
                commits: source.commits ?? [],
              }}
            />
          </>
        }
        trusting={trusting}
        failed={step.failed}
        trustLabel={t('Trust and update')}
        onTrust={() => void trust(source)}
        onCancel={close}
      />
    );
  }

  return (
    <Modal
      opened
      onClose={close}
      title={t('Update from {name}', { name: originName(origin) })}
      size="lg"
      closeOnClickOutside={!trusting}
      closeOnEscape={!trusting}
    >
      {step.step === 'reading' && (
        <Group gap="sm">
          <Loader size="sm" />
          <Text size="sm">
            {t('Reading {name}…', { name: originText(origin) })}
          </Text>
        </Group>
      )}
      {step.step === 'current' && (
        <Stack>
          <Text size="sm" data-testid="source-current">
            {t(
              'Nothing to update: {name} has what your workspace has of its dagboards.',
              { name: originText(step.read.origin) }
            )}
          </Text>
          <Group justify="flex-end">
            <Button
              loading={trusting}
              onClick={() =>
                // A folder's origin, or a repo still at the same commit, has nothing to record
                originKey(step.read.origin) === originKey(origin)
                  ? close()
                  : void trust(step.read)
              }
            >
              {t('OK')}
            </Button>
          </Group>
        </Stack>
      )}
      {step.step === 'pick' && (
        <Pick
          sources={sources}
          origin={origin}
          failed={step.failed}
          need={step.need}
          read={(reading) => void read(reading)}
        />
      )}
    </Modal>
  );
}

/**
 * The repo again, at the ref the user trusted, with the commits since, or the drive's folder again,
 * by its id, or the one the user picked in the drive's picker in its place.
 */
function readAgain(
  sources: Sources,
  origin: BundleOrigin,
  picked?: string
): Promise<SourceRead | undefined> {
  switch (origin.kind) {
    case 'git':
      return sources.readRepo(origin.repo, origin.ref, origin.commit);
    case 'drive':
      return sources.readDrive
        ? sources.readDrive(origin.drive, picked ?? origin.id)
        : Promise.reject(
            new Error(
              t("This app doesn't read sources from {drive}", {
                drive: DRIVE_NAMES[origin.drive],
              })
            )
          );
    default:
      return Promise.resolve(undefined);
  }
}

/**
 * Why the source couldn't be read, and how to read it again: a repo at once, a drive's folder once
 * the user signs in, or picks it again in the drive's picker, and a folder once the user picks it.
 */
function Pick({
  sources,
  origin,
  failed,
  need,
  read,
}: {
  sources: Sources;
  origin: BundleOrigin;
  failed?: string;
  need?: DriveNeed;
  read: (reading: () => Promise<SourceRead | undefined>) => void;
}) {
  const drive =
    origin.kind === 'drive'
      ? sourceDrive(sources.drives, origin.drive)
      : undefined;
  return (
    <Stack>
      {failed && (
        <Alert
          color="red"
          title={t("Couldn't update from {name}", { name: originName(origin) })}
        >
          {failed}
        </Alert>
      )}
      {origin.kind === 'drive' && need && drive && (
        <>
          <Text size="sm">
            {need === 'signIn'
              ? t(
                  'Sign in to {drive} to read {name} again, as it is now, and see what changed since you trusted it.',
                  { drive: drive.name, name: originText(origin) }
                )
              : t(
                  '{drive} lets the app read {name} again once you choose it there.',
                  { drive: drive.name, name: originText(origin) }
                )}
          </Text>
          <DriveNeedButton
            drive={drive}
            need={need}
            item={origin.id}
            then={(picked) =>
              read(() => readAgain(sources, origin, picked?.id))
            }
          />
        </>
      )}
      {origin.kind === 'folder' && (
        <Text size="sm">
          {t(
            'Choose {name} again, as it is now, to see what changed since you trusted it.',
            { name: originText(origin) }
          )}
        </Text>
      )}
      {origin.kind === 'file' && <ZipSource origin={origin} />}
      <Group justify="flex-end">
        {(origin.kind === 'git' || (origin.kind === 'drive' && !need)) && (
          <Button
            variant="default"
            onClick={() => read(() => readAgain(sources, origin))}
          >
            {t('Try again')}
          </Button>
        )}
        {origin.kind === 'folder' && sources.pickFolder && (
          <Button
            variant="default"
            onClick={() => read(() => sources.pickFolder!())}
          >
            {t('Choose the folder…')}
          </Button>
        )}
      </Group>
    </Stack>
  );
}

/**
 * A source added from a .zip, before dagboards were shared only from a place with a URI:
 * its dagboards stay in the workspace, and it isn't updated, but its dagboards can be added again
 * from a repo or a folder.
 */
function ZipSource({
  origin,
}: {
  origin: Extract<BundleOrigin, { kind: 'file' }>;
}) {
  const setActiveOverlay = useOverlayStore((state) => state.setActiveOverlay);
  return (
    <Stack gap="xs" data-testid="source-zip">
      <Text size="sm">
        {t(
          "{name} is a .zip, which can't be updated: your workspace keeps its dagboards as they are. To update them, add them from a repo or a folder.",
          { name: origin.name }
        )}
      </Text>
      <Group justify="flex-end">
        <Button
          variant="default"
          onClick={() => setActiveOverlay({ type: 'addSource' })}
        >
          {t('Add from a repo or folder')}
        </Button>
      </Group>
    </Stack>
  );
}

// A file's change, as its badge says it
const badge = (change: UpdatedFile['change']): string =>
  ({ added: t('new'), changed: t('changed'), removed: t('removed') })[change];

/** A brick, a dagboard or a widget's file the update changes, as the trust dialog shows it: its diff, and whether the workspace keeps its own. */
function trustFile(file: UpdatedFile): TrustFile {
  const shown = {
    path: file.path,
    kind:
      file.kind === 'brick' || file.kind === 'widget'
        ? file.kind
        : ('dagboard' as const),
    id: file.id,
  };
  if (file.change === 'removed' && file.kind === 'dagboard') {
    return {
      ...shown,
      badge: badge('removed'),
      missing: t(
        'The source no longer has this dagboard, so your workspace keeps it.'
      ),
    };
  }
  return {
    ...shown,
    text: file.diff ?? file.text,
    badge: file.kept ? t('kept yours') : badge(file.change),
    ...(file.kept && {
      note: t(
        "You changed it too since you trusted the source, so your workspace keeps your version. This is how the source's differs from yours."
      ),
    }),
  };
}

/** What the update is, from what the user trusted to what the source has now, and what it keeps. */
function updateNote(
  trusted: BundleOrigin,
  now: BundleOrigin,
  files: UpdatedFile[]
): string {
  const since =
    trusted.kind === 'git'
      ? t('What changed in {name} since commit {commit}, which you trusted.', {
          name: originText(now),
          commit: shortCommit(trusted.commit),
        })
      : t('What changed in {name} since you trusted it.', {
          name: originText(now),
        });
  return files.some(({ kept }) => kept)
    ? `${since} ${t('Your workspace keeps your version of each file you changed too.')}`
    : since;
}

/**
 * The outside widget packages the update takes, as the source's preview lists them, with why one
 * won't be installed, as the update says.
 */
function takenWidgets(
  files: UpdatedFile[],
  widgets: BundleWidget[] = []
): BundleWidget[] {
  // One of each widget, whose files share its name
  const first = files.filter(
    ({ id }, i) => files.findIndex((file) => file.id === id) === i
  );
  return first.flatMap(({ id, kept, refused }) => {
    const widget = widgets.find(({ name }) => name === id);
    if (kept || widget === undefined) {
      return [];
    }
    const { refused: _, ...shown } = widget;
    return [{ ...shown, ...(refused !== undefined && { refused }) }];
  });
}

/** The outside widget packages the user changed too, whose versions the workspace keeps. */
function KeptWidgets({ files }: { files: UpdatedFile[] }) {
  const kept = [
    ...new Set(files.filter(({ kept }) => kept).map(({ id }) => id)),
  ];
  return (
    <Text size="sm" data-testid="update-kept-widgets">
      {t(
        'Your workspace keeps its own version of the outside widgets {widgets}, which you changed too.',
        { widgets: kept.join(', ') }
      )}
    </Text>
  );
}

/** The data files the update writes, and those it keeps since the user changed them too. */
function DataFiles({ files }: { files: UpdatedFile[] }) {
  const taken = files.filter(({ kept }) => !kept).map(({ id }) => id);
  const kept = files.filter(({ kept }) => kept).map(({ id }) => id);
  return (
    <Stack gap={4} data-testid="update-data">
      {taken.length > 0 && (
        <Text size="sm">
          {t('It also updates the data files {files}.', {
            files: taken.join(', '),
          })}
        </Text>
      )}
      {kept.length > 0 && (
        <Text size="sm">
          {t('Your workspace keeps its own {files}, which you changed too.', {
            files: kept.join(', '),
          })}
        </Text>
      )}
    </Stack>
  );
}
