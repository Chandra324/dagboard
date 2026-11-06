// The banners above a dagboard from outside the app: a bundle's, in its preview, which says the
// source the user added that it came from, with the data files the app left out of it, and
// offers to review and trust it or discard it, whose dagboard runs in the bundle's sandbox, apart
// from the workspace, once that's open, and runs nothing until then;
// and a dagboard of the workspace whose bricks, or whose widgets' files, another import has
// changed since the user trusted it, which runs nothing, and offers to review them, with what checks
// of them find, and trust it again.
import { useState } from 'react';
import {
  Alert,
  Button,
  Group,
  Loader,
  Select,
  Stack,
  Text,
} from '@mantine/core';
import {
  isWidgetCode,
  type DagboardSource,
  type InstalledWidget,
} from '@microquant/api-core';
import type { DagboardJson } from '@microquant/contracts/shared/dagboard';
import {
  widgetFolder,
  widgetFolderFiles,
} from '@microquant/contracts/widget-packages';
import {
  dateTimeFormat,
  formatList,
  t,
} from '@microquant/model/core/i18n/locale';
import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query';

import { useBackend } from '../../backend/BackendProvider.tsx';
import { rejectionMessage } from '../../backend/errors.ts';
import useAppRouter from '../../hooks/useAppRouter.tsx';
import { useScope } from '../../tenant/TenantProvider.tsx';
import { WORKSPACE_LIBRARY } from '../../types/UserSettings.ts';
import { useUserSettings } from '../../user-settings/hooks/useUserSettings.ts';
import { originText, SOURCE_LIMIT_TEXT } from '../sources/sources.ts';
import { CodeFindings, dagboardsDescription } from './CodeFindings.tsx';
import { TrustDialog, type TrustFile } from './TrustDialog.tsx';
import type { OutsideBundle, SandboxState } from './untrusted-store.ts';
import { useUntrustedStore } from './untrusted-store.ts';

/**
 * The banner of a preview that runs nothing: where the bundle came from, and what the user can do
 * with it, with its sandbox opening, or why it couldn't open.
 */
export function UntrustedPreviewBanner({
  bundle,
  dashboardId,
  sandbox,
}: {
  bundle: OutsideBundle;
  dashboardId: string;
  sandbox: SandboxState;
}) {
  return (
    <Alert
      color="orange"
      radius={0}
      title={t('Preview: nothing in this dagboard runs')}
      data-testid="untrusted-banner"
      className="display-none-during-browser-print"
    >
      <Stack gap="xs">
        <Text size="sm">
          {t(
            '{name} is from {origin}. It shows its saved results, with its inputs, Refresh, Save and Logic Bricks off until you review its code and trust its author.',
            { name: dashboardId, origin: originText(bundle.origin) }
          )}
        </Text>
        <Missing bundle={bundle} dashboardId={dashboardId} />
        <Skipped bundle={bundle} />
        {sandbox.state === 'opening' && (
          <Group gap="xs" data-testid="sandbox-opening">
            <Loader size="xs" />
            <Text size="sm">{t('Opening it in a sandbox…')}</Text>
          </Group>
        )}
        {sandbox.state === 'failed' && (
          <Text size="sm" data-testid="sandbox-failed">
            {t("Couldn't open it in a sandbox: {error}", {
              error: sandbox.message,
            })}
          </Text>
        )}
        <BundleActions
          bundle={bundle}
          dashboardId={dashboardId}
          primary={t('Review and trust…')}
        />
      </Stack>
    </Alert>
  );
}

/**
 * The banner of a preview that runs in the bundle's sandbox, which asks nothing before it
 * runs: where the bundle came from, what its bricks can reach there, its code, and saving a copy,
 * which the trust dialog asks for.
 */
export function SandboxBanner({
  bundle,
  dashboardId,
}: {
  bundle: OutsideBundle;
  dashboardId: string;
}) {
  return (
    <Alert
      color="blue"
      radius={0}
      title={t('From outside, running in a sandbox')}
      data-testid="sandbox-banner"
      className="display-none-during-browser-print"
    >
      <Stack gap="xs">
        <Text size="sm">
          {t(
            '{name} is from {origin}. Its Logic Bricks run in a sandbox that can reach the internet, but not the workspace or anything in it. Nothing is kept until you save a copy and trust its author.',
            { name: dashboardId, origin: originText(bundle.origin) }
          )}
        </Text>
        <Missing bundle={bundle} dashboardId={dashboardId} />
        <Skipped bundle={bundle} />
        <BundleActions
          bundle={bundle}
          dashboardId={dashboardId}
          primary={t('Save a copy…')}
          viewCode
        />
      </Stack>
    </Alert>
  );
}

// The preview's actions: another of the bundle's dagboards, the trust dialog, under `primary`, and
// with View code too, and Discard, which forgets the bundle and leads home
function BundleActions({
  bundle,
  dashboardId,
  primary,
  viewCode = false,
}: {
  bundle: OutsideBundle;
  dashboardId: string;
  primary: string;
  viewCode?: boolean;
}) {
  const scope = useScope();
  const { push } = useAppRouter();
  const ids = bundle.untrusted.dagboards.map(({ id }) => id);
  const review = () => useUntrustedStore.getState().openReview(dashboardId);

  const discard = () => {
    useUntrustedStore.getState().discard();
    push(scope.links.home(scope.rootOrg));
  };

  return (
    <Group gap="sm">
      {ids.length > 1 && scope.links.untrustedPreview && (
        <Select
          aria-label={t('Dagboard')}
          size="xs"
          data={ids}
          value={dashboardId}
          allowDeselect={false}
          onChange={(id) => id && push(scope.links.untrustedPreview!(id))}
        />
      )}
      {viewCode && (
        <Button size="xs" variant="default" onClick={review}>
          {t('View code')}
        </Button>
      )}
      <Button size="xs" color="orange" onClick={review}>
        {primary}
      </Button>
      <Button size="xs" variant="default" onClick={discard}>
        {t('Discard')}
      </Button>
    </Group>
  );
}

/** The data files the app left out of a source, since they'd pass what it reads. */
// The dagboard the link named, which the source doesn't have, and the one shown in its place
function Missing({
  bundle: { missing, origin },
  dashboardId,
}: {
  bundle: OutsideBundle;
  dashboardId: string;
}) {
  if (missing === undefined) return null;
  return (
    <Text size="sm" fw={500} data-testid="untrusted-missing">
      {t(
        "The link names the dagboard {missing}, which {origin} doesn't have: it may have been renamed or removed since the link was shared, or be in another folder. {name} shows instead.",
        { missing, origin: originText(origin), name: dashboardId }
      )}
    </Text>
  );
}

function Skipped({ bundle: { skipped = [] } }: { bundle: OutsideBundle }) {
  if (skipped.length === 0) return null;
  return (
    <Text size="sm" data-testid="untrusted-skipped">
      {t(
        'Only {limit} of it was read, leaving out {count, plural, one {the data file} other {# data files}} {files}.',
        {
          limit: SOURCE_LIMIT_TEXT,
          count: skipped.length,
          files:
            skipped.length > 3
              ? t('{files}, and more', { files: skipped.slice(0, 3).join(', ') })
              : formatList(skipped),
        }
      )}
    </Text>
  );
}

/**
 * The banner of a dagboard of the workspace whose bricks or widgets another import has changed
 * since the user trusted it, with the dialog that trusts it again, as it is now.
 */
export function ChangedSourceBanner({
  source,
  dagboard,
  description,
}: {
  source: DagboardSource;
  dagboard: DagboardJson;
  /** The dagboard's description, which an AI review compares its bricks with. */
  description?: string;
}) {
  const { bundles, functionCatalog, codeReview, widgets } = useBackend();
  const { privateBucket } = useScope();
  const queryClient = useQueryClient();
  const [reviewing, setReviewing] = useState(false);
  const [trusting, setTrusting] = useState(false);
  const [failed, setFailed] = useState<string>();
  const bricks = workspaceBricks(dagboard, source, `${privateBucket}/`);
  // Each brick's code as the workspace has it now, read each time the dialog opens
  const codes = useQueries({
    queries: bricks.map((id) => ({
      queryKey: ['trusted-brick', id],
      queryFn: () => functionCatalog.get(id),
      enabled: reviewing,
      staleTime: 0,
      gcTime: 0,
    })),
  });
  const brickFiles: TrustFile[] = bricks.map((id, i) => {
    const { data } = codes[i]!;
    return {
      path: id,
      kind: 'brick',
      id,
      ...(data ? { text: data.code ?? '' } : {}),
      ...(codes[i]!.isError || data === null
        ? { missing: t("This Logic Brick isn't in your workspace anymore.") }
        : {}),
    };
  });
  // The widgets it used as the user trusted it, and their files as installed now
  const types = Object.keys(source.widgets ?? {}).sort();
  const installed = useQuery({
    queryKey: ['trusted-widgets'],
    queryFn: () => widgets!.list(),
    enabled: reviewing && widgets !== undefined && types.length > 0,
    staleTime: 0,
    gcTime: 0,
  });
  const changedFiles = source.changedWidgetFiles ?? [];
  const widgetFiles = installed.data
    ? types
        .flatMap((type) => typeFiles(type, installed.data))
        .sort((a, b) => changedFirst(a, b, changedFiles))
    : [];
  const files = [...brickFiles, ...widgetFiles];
  const changed = [...source.changed, ...changedFiles];
  const reading =
    codes.some(({ isLoading }) => isLoading) || installed.isLoading;

  const trust = async () => {
    setTrusting(true);
    setFailed(undefined);
    try {
      await bundles!.trust(source.dagboard);
      setReviewing(false);
      // The page opens it again, unlocked, and it computes
      await queryClient.invalidateQueries({
        queryKey: ['dagboard-source', source.dagboard],
      });
    } catch (error) {
      setFailed(await rejectionMessage(error));
    } finally {
      setTrusting(false);
    }
  };

  return (
    <>
      <Alert
        color="orange"
        radius={0}
        title={t('Nothing in this dagboard runs until you trust it again')}
        data-testid="changed-source-banner"
        className="display-none-during-browser-print"
      >
        <Stack gap="xs">
          <Text size="sm">
            {t(
              '{name} came from {file}, trusted on {day}. Another import has since changed {changed}, which it uses. It shows its last results, with its inputs, Refresh and Save off, until you review the code and trust it again.',
              {
                name: source.dagboard,
                file: source.file,
                day: dateText(Date.parse(source.trusted)),
                changed: changedText(source),
              }
            )}
          </Text>
          <Group gap="sm">
            <Button size="xs" color="orange" onClick={() => setReviewing(true)}>
              {t('Review and trust…')}
            </Button>
          </Group>
        </Stack>
      </Alert>
      <TrustDialog
        opened={reviewing}
        name={source.dagboard}
        files={files}
        reading={reading}
        changed={changed}
        findings={
          codeReview && !reading ? (
            <WorkspaceFindings
              dagboard={source.dagboard}
              description={description}
              files={files}
            />
          ) : undefined
        }
        trusting={trusting}
        failed={failed}
        onTrust={() => void trust()}
        onCancel={() => {
          setFailed(undefined);
          setReviewing(false);
        }}
      />
    </>
  );
}

// The checks of a dagboard's bricks, `_private/<name>`, scanned as the files a repo keeps them in,
// `<library>/<module/path>.py`, so that their imports of the workspace's library count as their own
function WorkspaceFindings({
  dagboard,
  description,
  files,
}: {
  dagboard: string;
  description?: string;
  files: TrustFile[];
}) {
  const settings = useUserSettings(
    (s) => s.workspaceLibrary ?? WORKSPACE_LIBRARY
  );
  if (settings.isPending) return null;
  const library = settings.data ?? WORKSPACE_LIBRARY;
  return (
    <CodeFindings
      name={dagboard}
      description={dagboardsDescription([{ id: dagboard, description }])}
      files={files.flatMap(({ kind, path, id, text }) =>
        text === undefined
          ? []
          : kind === 'brick'
            ? [{ path: repoPath(library, id), text, label: id }]
            : isWidgetCode(path)
              ? [{ path, text }]
              : []
      )}
    />
  );
}

const repoPath = (library: string, id: string) =>
  `${library}/${id.slice(id.indexOf('/') + 1).replaceAll('.', '/')}.py`;

// The workspace's bricks a dagboard uses, `_private/<name>`, and those its source recorded, the
// changed first
function workspaceBricks(
  dagboard: DagboardJson,
  source: DagboardSource,
  prefix: string
): string[] {
  const used = Object.values(dagboard.dag?.nodes ?? {})
    .map((node) => node.function?.functionId)
    .filter((id): id is string => id !== undefined && id.startsWith(prefix));
  const all = [...new Set([...used, ...Object.keys(source.bricks)])].sort();
  return [
    ...all.filter((id) => source.changed.includes(id)),
    ...all.filter((id) => !source.changed.includes(id)),
  ];
}

// What another import changed of a dagboard: the code of its bricks, and its widgets
function changedText(source: DagboardSource): string {
  const types = source.changedWidgets ?? [];
  return formatList([
    ...(source.changed.length > 0
      ? [t('the code of {bricks}', { bricks: formatList(source.changed) })]
      : []),
    ...(types.length > 0
      ? [
          t('{count, plural, one {the widget} other {the widgets}} {types}', {
            count: types.length,
            types: formatList(types),
          }),
        ]
      : []),
  ]);
}

// The files of the installed widget of a type, as its folder holds them, or what says it's gone
function typeFiles(type: string, installed: InstalledWidget[]): TrustFile[] {
  const pkg = installed.find(
    ({ pkg }) => pkg?.manifest.widget.subType === type
  )?.pkg;
  if (pkg === undefined) {
    return [
      {
        path: widgetFolder(type),
        kind: 'widget',
        id: type,
        missing: t("This widget isn't installed anymore."),
      },
    ];
  }
  const decoder = new TextDecoder();
  return [...widgetFolderFiles(pkg)].map(([path, bytes]) => ({
    path,
    kind: 'widget',
    id: pkg.manifest.name,
    text: decoder.decode(bytes),
  }));
}

// The widgets' changed files first, then the others, in path order
const changedFirst = (a: TrustFile, b: TrustFile, changed: string[]) =>
  Number(changed.includes(b.path)) - Number(changed.includes(a.path)) ||
  a.path.localeCompare(b.path);

const dateText = (ms: number) =>
  dateTimeFormat({ dateStyle: 'medium', timeStyle: 'short' }).format(ms);
