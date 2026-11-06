// Add a source, which Settings' Sources opens: one choice of where the source is, from a
// dropdown of the places the backend can add, as Settings' Storage offers them (source-places.ts),
// each asking only what it needs, then the source's title, and its name, which its bricks' ids start
// with. A published source, such as a repo, is named by its URI, so the dialog asks for no name. The
// user doesn't choose the access: the backend finds it from the place, read-write where the
// app may write there, as in a folder the user may change, or a repo's branch the user's token may
// push to, else read-only, as a folder someone else shared is, and Sources shows which. The modal reports inline and
// shows no Iconify icon, as the bundles' modals don't. Closing it, or adding the source, goes back
// to Settings' Sources.
//
// A source is a dagboard workspace already: the backend refuses a repo of plain code or an empty
// folder, which the dialog says in the user's language. Before it adds one, the dialog asks the
// backend for its preview, and where the source's environment differs from the workspace's, its
// Python release and packages, or what its R libraries require, it shows how, and proposes the
// backend's fix: updating the workspace to the app's release, which the environment update's
// check and confirmation follow. The user may add it as it is too, warned that its Logic Bricks
// may fail.
import { useRef, useState } from 'react';
import {
  Alert,
  Button,
  Group,
  Modal,
  ScrollArea,
  Select,
  Stack,
  Text,
  TextInput,
} from '@mantine/core';
import {
  errorInfoOfRejection,
  type WorkspaceSources,
} from '@microquant/api-core';
import {
  isLocalName,
  NOT_A_WORKSPACE,
  SOURCES_ERROR_DOMAIN,
  type AddSourceRequest,
  type EnvironmentDifference,
  type SourcePreview,
} from '@microquant/contracts/sources';
import { formatList, t } from '@microquant/model/core/i18n/locale';

import { useBackend } from '../backend/BackendProvider.tsx';
import { rejectionMessage } from '../backend/errors.ts';
import useOverlayStore from '../hooks/useOverlayStore.ts';
import { openSettings } from '../user-settings/openSettings.ts';
import { CloudSourceTab } from './CloudSourceTab.tsx';
import { FolderSourceTab } from './FolderSourceTab.tsx';
import { GitSourceTab } from './GitSourceTab.tsx';
import { ServerSourceTab } from './ServerSourceTab.tsx';
import {
  placeText,
  sourcePlaces,
  suggestedTitle,
  type LocatedRequest,
  type SourcePlace,
  type SourcePlaceProps,
} from './source-places.ts';
import { useSourceChanges, useWorkspaceSources } from './workspace-sources.ts';

export function AddSourceDialog() {
  const { sources } = useSourceChanges();
  const opened = useOverlayStore(
    (state) => state.activeOverlay?.type === 'addWorkspaceSource'
  );
  // Each opening starts afresh
  const [opening, setOpening] = useState(0);

  if (!sources) return null;
  // Back to Settings' Sources, which lists the source added
  const close = () => {
    openSettings('sources');
    setOpening((n) => n + 1);
  };

  return (
    <Modal opened={opened} onClose={close} title={t('Add a source')} size="lg">
      <AddSourceSteps key={opening} sources={sources} close={close} />
    </Modal>
  );
}

function AddSourceSteps({
  sources,
  close,
}: {
  sources: WorkspaceSources;
  close: () => void;
}) {
  const { refresh } = useSourceChanges();
  const { sources: imports } = useBackend();
  const { data: listed } = useWorkspaceSources();
  const kinds = listed?.kinds ?? [];
  const places = sourcePlaces(sources, kinds, imports?.drives ?? []);
  const [picked, setPicked] = useState(places[0]?.value);
  const [request, setRequest] = useState<LocatedRequest>();
  // What the place does before the source is added
  const before = useRef<() => Promise<void>>(undefined);
  const [title, setTitle] = useState('');
  const [name, setName] = useState('');
  const [failed, setFailed] = useState<string[]>();
  const [adding, setAdding] = useState(false);
  // The preview of the source asked for, where its environment differs from the workspace's
  const [shown, setShown] = useState<{
    request: AddSourceRequest;
    preview: SourcePreview;
  }>();
  const setActiveOverlay = useOverlayStore((state) => state.setActiveOverlay);

  if (places.length === 0) {
    return (
      <Text size="sm" data-testid="no-source-kinds">
        {listed === undefined
          ? t('Reading the sources…')
          : kinds.includes('folder') && !sources.pickFolder
            ? t("This browser can't pick folders. Use Chrome or Edge on a computer to add a source.")
            : t("Sources can't be added here yet.")}
      </Text>
    );
  }

  const place = places.find(({ value }) => value === picked) ?? places[0]!;
  // A repo is named by its URI
  const published = place.kind === 'git';
  const named = !published && name.trim() !== '';
  const nameError =
    named && !isLocalName(name.trim())
      ? t('Use lower-case letters, digits and -, starting with a letter or digit.')
      : undefined;

  const choose = (
    located: LocatedRequest | undefined,
    first?: () => Promise<void>
  ) => {
    setRequest(located);
    before.current = first;
    setFailed(undefined);
    setShown(undefined);
  };

  // Adds the source the user asked for, once its preview shows its environment as the
  // workspace's, or else shows how it differs
  const add = async () => {
    if (!request || nameError) return;
    setAdding(true);
    setFailed(undefined);
    try {
      await before.current?.();
      const asked: AddSourceRequest = {
        ...request,
        ...(named && { name: name.trim() }),
        ...(title.trim() && { title: title.trim() }),
      };
      const preview = await sources.preview?.(asked);
      if (preview && preview.differences.length > 0) {
        setShown({ request: asked, preview });
        return;
      }
      await sources.add(asked);
      refresh();
      close();
    } catch (error) {
      setFailed(await failureOf(error, request.kind));
    } finally {
      setAdding(false);
    }
  };

  // Adds the source its preview showed, as it is, or with the workspace's update, which opens its check
  const confirm = async (update: boolean) => {
    if (!shown) return;
    const { request: asked, preview } = shown;
    setAdding(true);
    setFailed(undefined);
    try {
      await sources.add({
        ...asked,
        ...(preview.blocked && { acceptDifferences: true }),
      });
      refresh();
      if (update && preview.update !== undefined) {
        setActiveOverlay({
          type: 'environmentUpdate',
          release: preview.update,
        });
      } else {
        close();
      }
    } catch (error) {
      setFailed(await failureOf(error, asked.kind));
    } finally {
      setAdding(false);
    }
  };

  return (
    <Stack>
      <Text size="sm">
        {t(
          "A source adds Logic Bricks and dagboards from another place, and leaves them there. Its dagboards use its own bricks and the app's libraries."
        )}
      </Text>
      <Select
        label={t('Location')}
        data={places.map(({ value, label }) => ({ value, label }))}
        value={place.value}
        onChange={(value) => {
          if (value === null) return;
          setPicked(value);
          choose(undefined);
        }}
        allowDeselect={false}
        data-testid="source-place"
      />
      <Stack gap="xs">
        <Text size="xs" c="dimmed" data-testid="source-place-text">
          {placeText(place)}
        </Text>
        <PlaceChooser
          key={place.value}
          place={place}
          sources={sources}
          onRequest={choose}
        />
      </Stack>
      {failed && (
        <Alert
          color="red"
          title={t("Couldn't add the source")}
          data-testid="source-failed"
        >
          <Stack gap={4}>
            {failed.map((line) => (
              <Text size="sm" key={line}>
                {line}
              </Text>
            ))}
          </Stack>
        </Alert>
      )}
      {shown ? (
        <EnvironmentPreview
          preview={shown.preview}
          adding={adding}
          back={() => setShown(undefined)}
          confirm={(update) => void confirm(update)}
        />
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void add();
          }}
        >
          <Stack gap="xs">
            <TextInput
              label={t('Title')}
              description={t('What the app calls it.')}
              placeholder={(request && suggestedTitle(request)) ?? ''}
              value={title}
              onChange={(event) => setTitle(event.currentTarget.value)}
              data-testid="source-title"
            />
            {!published && (
              <TextInput
                label={t('Name')}
                description={t(
                  "Starts its bricks' names, as in rates/fx.convert. Leave empty to use its library's name."
                )}
                value={name}
                onChange={(event) => setName(event.currentTarget.value)}
                error={nameError}
                spellCheck={false}
                autoComplete="off"
                data-testid="source-name"
              />
            )}
            <Text size="xs" c="dimmed" data-testid="source-access-text">
              {t(
                'It opens read-write where you can change it, and read-only otherwise. A repo is read-write at a branch your token may push to.'
              )}
            </Text>
            <Group justify="flex-end">
              <Button
                type="submit"
                loading={adding}
                disabled={!request || nameError !== undefined}
                data-testid="source-add"
              >
                {t('Add source')}
              </Button>
            </Group>
          </Stack>
        </form>
      )}
    </Stack>
  );
}

/**
 * Where a source's environment differs from the workspace's, as its preview found it, with the
 * update the backend proposes, and adding it as it is.
 */
function EnvironmentPreview({
  preview,
  adding,
  back,
  confirm,
}: {
  preview: SourcePreview;
  adding: boolean;
  back: () => void;
  confirm: (update: boolean) => void;
}) {
  const { update } = preview;
  return (
    <Stack gap="xs" data-testid="source-preview">
      <Alert
        color="yellow"
        title={t("Its environment differs from the workspace's")}
      >
        <ScrollArea.Autosize mah={240} type="auto">
          <Stack gap={4}>
            {differenceLines(preview.differences).map((line) => (
              <Text size="sm" key={line} data-testid="source-difference">
                {line}
              </Text>
            ))}
          </Stack>
        </ScrollArea.Autosize>
      </Alert>
      {update !== undefined && (
        <Text size="xs" data-testid="source-update-text">
          {t(
            'Updating the workspace to {release} checks each of your dagboards on it first, and moves the workspace only once you confirm.',
            { release: update }
          )}
        </Text>
      )}
      <Text size="xs" c="dimmed" data-testid="source-anyway-text">
        {t(
          'Added as it is, its Logic Bricks may fail, or give other results than where it was made.'
        )}
      </Text>
      <Group justify="flex-end">
        <Button
          variant="default"
          onClick={back}
          disabled={adding}
          data-testid="source-preview-back"
        >
          {t('Back')}
        </Button>
        <Button
          variant={update === undefined ? 'filled' : 'default'}
          color={update === undefined ? 'yellow' : undefined}
          onClick={() => confirm(false)}
          loading={adding}
          data-testid="source-add-anyway"
        >
          {t('Add anyway')}
        </Button>
        {update !== undefined && (
          <Button
            onClick={() => confirm(true)}
            loading={adding}
            data-testid="source-add-update"
          >
            {t('Add and update to {release}', { release: update })}
          </Button>
        )}
      </Group>
    </Stack>
  );
}

// A runtime's name, which every language writes as it is
const runtimeName = (runtime: string): string =>
  runtime === 'python' ? 'Python' : runtime === 'r' ? 'R' : runtime;

/**
 * What the dialog says of each difference: the releases one by one, the packages off Python's
 * allow-list, those off R's by library, and the others by runtime.
 */
export function differenceLines(
  differences: readonly EnvironmentDifference[]
): string[] {
  const lines: string[] = [];
  const notAllowed: string[] = [];
  const rNotAllowed = new Map<string, string[]>();
  const missing = new Map<string, string[]>();
  const versions = new Map<string, string[]>();
  for (const difference of differences) {
    switch (difference.kind) {
      case 'newer-release': {
        const releases = {
          release: difference.release,
          workspace: difference.workspace,
        };
        lines.push(
          difference.required
            ? t(
                'Its library needs Python environment {release}, and the workspace is on {workspace}.',
                releases
              )
            : t(
                "It was made on Python environment {release}, newer than the workspace's {workspace}.",
                releases
              )
        );
        break;
      }
      case 'older-release': {
        const releases = {
          release: difference.release,
          workspace: difference.workspace,
        };
        lines.push(
          t(
            "It was made on Python environment {release}, older than the workspace's {workspace}.",
            releases
          )
        );
        break;
      }
      case 'not-allowed':
        if (difference.runtime === 'r') {
          const library = difference.library ?? '';
          rNotAllowed.set(library, [
            ...(rNotAllowed.get(library) ?? []),
            difference.package,
          ]);
        } else {
          notAllowed.push(difference.package);
        }
        break;
      case 'missing':
        missing.set(difference.runtime, [
          ...(missing.get(difference.runtime) ?? []),
          `${difference.package} ${difference.version}`,
        ]);
        break;
      case 'version':
        versions.set(difference.runtime, [
          ...(versions.get(difference.runtime) ?? []),
          t('{package} {version} (here {workspace})', difference),
        ]);
        break;
    }
  }
  if (notAllowed.length > 0) {
    lines.push(
      t(
        "Its library declares {packages}, which dagboard.ai's Python environment doesn't hold.",
        { packages: formatList(notAllowed) }
      )
    );
  }
  for (const [library, packages] of rNotAllowed) {
    lines.push(
      t(
        "Its R library {library} declares {packages}, which dagboard.ai's R environment doesn't hold.",
        { library, packages: formatList(packages) }
      )
    );
  }
  for (const [runtime, packages] of missing) {
    lines.push(
      t('{runtime} packages the workspace lacks: {packages}.', {
        runtime: runtimeName(runtime),
        packages: formatList(packages),
      })
    );
  }
  for (const [runtime, packages] of versions) {
    lines.push(
      t('{runtime} packages at other versions: {packages}.', {
        runtime: runtimeName(runtime),
        packages: formatList(packages),
      })
    );
  }
  return lines;
}

/** What a failed preview or add says: a place that isn't a workspace in the user's language, and else the backend's message. */
async function failureOf(
  error: unknown,
  kind: AddSourceRequest['kind']
): Promise<string[]> {
  const info = await errorInfoOfRejection(error);
  if (
    info?.domain === SOURCES_ERROR_DOMAIN &&
    info.reason === NOT_A_WORKSPACE
  ) {
    return [
      kind === 'git'
        ? t("This repo isn't a dagboard workspace.")
        : t("This folder isn't a dagboard workspace."),
      t(
        'A source holds a workspace already: a .dagboard/lock.json, a pyproject.toml with [tool.bricks], or dagboards in dagboards/. Convert plain Python code into a dagboard instead.'
      ),
    ];
  }
  return [await rejectionMessage(error)];
}

/** What the place picked asks for, to say where the source is in it. */
function PlaceChooser({
  place,
  ...props
}: SourcePlaceProps & { place: SourcePlace }) {
  switch (place.kind) {
    case 'git':
      return <GitSourceTab host={place.host} {...props} />;
    case 'server':
      return <ServerSourceTab server={place.server} {...props} />;
    case 'cloud':
      return <CloudSourceTab drive={place.drive} {...props} />;
    case 'folder':
      return <FolderSourceTab {...props} />;
  }
}
