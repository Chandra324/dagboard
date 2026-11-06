// Settings' Sources, for a backend with them: the sources of bricks and dagboards, the browser
// workspace first and the app's own libraries last, one line each in a box of its own height that
// scrolls, so that many sources don't stretch the dialog, under Add source, which stays in view.
// A source's line says its name, its kind and its version, with its access as an icon, read-write
// or read-only, which the backend finds from the place as it's added and again on each read, and
// the user doesn't choose; a git source's read-write icon names the branch its saves are committed
// and pushed to. A line that needs the user, such as a source that couldn't be read, or a folder the
// browser no longer lets the app write to, as after a reload, has a warning icon that says why.
// A click on the line shows the rest: where the source is, a local git clone's branch and files to
// commit, whether its code came from outside, and its actions. A folder the browser no longer lets
// the app write to is allowed again with a click, and one the app reads at a version, such as a git
// repo at a commit, is checked for updates. A source's Dagboards lists its dagboards, each to open in
// it, or to Use, a copy in the workspace. A source the user added can be removed, which leaves its
// files as they are, once Remove has named the dagboards that use it. The app's own libraries are
// read-only, at their release, and can't be removed. So are its default sources, where the app
// has them, which list after the sources the user added, at the release the app pins, each with the
// sample dagboards it holds to open or Use. Add source, Check for updates and Use take the
// dialog's place until they close.
import { useState, type ReactNode } from 'react';
import {
  Anchor,
  Box,
  Group,
  ScrollArea,
  Stack,
  Text,
  Tooltip,
  UnstyledButton,
} from '@mantine/core';
import type { BuiltInSource, Source } from '@microquant/contracts/sources';
import { t } from '@microquant/model/core/i18n/locale';
import CustomIconWrapper from '@microquant/ui-kit/core/custom/CustomIcon.tsx';

import { rejectionMessage } from '../backend/errors.ts';
import useAppRouter from '../hooks/useAppRouter.tsx';
import useOverlayStore from '../hooks/useOverlayStore.ts';
import { listingOrg } from '../tenant/scope.ts';
import { useScope } from '../tenant/TenantProvider.tsx';
import useAllDashboardSearchMetadata from '../../dashboards/hooks/useAllDashboardSearchMetadata.ts';
import {
  CardButton,
  SETTINGS_RULE,
  SettingsGroup,
} from '../user-settings/SettingsParts.tsx';
import {
  cloneText,
  kindText,
  mayAllowAgain,
  privateText,
  useSourceChanges,
  useWorkspaceSources,
  versionText,
  whereText,
} from './workspace-sources.ts';

/** How many sources the user added, for Sources' line in the dialog's list, or undefined before they're listed. */
export function useAddedSources(): number | undefined {
  const { data } = useWorkspaceSources();
  return data === undefined ? undefined : data.sources.length - 1;
}

/** The list's height at most, about ten lines, past which it scrolls. */
const SOURCES_LIST_HEIGHT = 320;

/** Sources' Trusted sources: a ruled group, with Add source above the list, which scrolls. */
export function TrustedSources() {
  const { data, error } = useWorkspaceSources();
  const setActiveOverlay = useOverlayStore((state) => state.setActiveOverlay);
  const title = t('Trusted sources');
  return (
    <SettingsGroup>
      <Box component="section" aria-label={title}>
        <Group justify="space-between" wrap="nowrap" mb="xs">
          <Text size="sm" fw={500}>
            {title}
          </Text>
          <CardButton
            data-testid="add-workspace-source"
            onClick={() => setActiveOverlay({ type: 'addWorkspaceSource' })}
          >
            {t('Add source')}
          </CardButton>
        </Group>
        {error && (
          <Text size="xs" c="red" mb="xs">
            {t("Couldn't list the sources. Reopen Settings to try again.")}
          </Text>
        )}
        <ScrollArea.Autosize
          mah={SOURCES_LIST_HEIGHT}
          type="auto"
          offsetScrollbars="y"
          data-testid="workspace-sources-list"
          style={{
            border: SETTINGS_RULE,
            borderRadius: 'var(--mantine-radius-md)',
          }}
        >
          <Box data-testid="workspace-sources">
            {data?.sources.map((source) => (
              <SourceRow key={source.namespace} source={source} />
            ))}
            {data?.builtIn?.map((source) => (
              <BuiltInRow key={source.library} source={source} />
            ))}
          </Box>
        </ScrollArea.Autosize>
      </Box>
    </SettingsGroup>
  );
}

interface SourceLineProps {
  /** What shows before the name: the access's icon. */
  access: ReactNode;
  name: string;
  kind: string;
  version?: string;
  /** Why the source needs the user, such as an error, as its warning icon says it. */
  attention?: string;
  /** Whether a click shows the rest, and whether it shows. Without it, the line is all there is. */
  opened?: boolean;
  onToggle?: () => void;
}

/** A source's one line: its access, then its name, kind and version, such as `brickutils · Built in · 2026.11.0`. */
function SourceLine({
  access,
  name,
  kind,
  version,
  attention,
  opened,
  onToggle,
}: SourceLineProps) {
  const line = (
    <Group gap={6} wrap="nowrap" px="sm" py={6}>
      {/* A line with nothing more to show keeps the chevron's room, so the names line up */}
      {opened === undefined ? (
        <Box w="1rem" style={{ flexShrink: 0 }} />
      ) : (
        <CustomIconWrapper
          icon={opened ? 'tabler:chevron-down' : 'tabler:chevron-right'}
          size="xs"
          style={{ flexShrink: 0 }}
        />
      )}
      {access}
      <Text size="sm" truncate miw={0} flex={1} data-testid="source-line">
        <span data-testid="source-name">{name}</span>
        <Text span c="dimmed" inherit>
          {' · '}
          {kind}
          {version !== undefined && (
            <>
              {' · '}
              <span data-testid="source-version">{version}</span>
            </>
          )}
        </Text>
      </Text>
      {attention !== undefined && (
        <Tooltip label={attention} withArrow multiline maw={320}>
          <Box
            component="span"
            role="img"
            aria-label={attention}
            c="red"
            data-testid="source-attention"
            style={{ display: 'inline-flex', flexShrink: 0 }}
          >
            <CustomIconWrapper icon="tabler:alert-circle" size="xs" />
          </Box>
        </Tooltip>
      )}
    </Group>
  );
  if (onToggle === undefined) return line;
  return (
    <UnstyledButton
      w="100%"
      aria-expanded={opened}
      onClick={onToggle}
      data-testid="source-toggle"
    >
      {line}
    </UnstyledButton>
  );
}

/** A row of the list, with a rule between it and the one above. */
function ListRow({
  children,
  ...data
}: {
  children: ReactNode;
  'data-testid': string;
  'data-source': string;
}) {
  return (
    <Box {...data} style={{ borderTop: SETTINGS_RULE, marginTop: -1 }}>
      {children}
    </Box>
  );
}

/** What the rest of a row holds, under its line: shown once the line is clicked, and kept while hidden. */
function RowDetails({
  shown,
  children,
}: {
  shown: boolean;
  children: ReactNode;
}) {
  return (
    <Stack
      gap={6}
      pl={40}
      pr="sm"
      pb="sm"
      data-testid="source-details"
      style={shown ? undefined : { display: 'none' }}
    >
      {children}
    </Stack>
  );
}

/** What the browser asks before a folder can be written to again. */
const lapsedText = () =>
  t('The browser asks for access again before it can be written to.');

function SourceRow({ source }: { source: Source }) {
  const { sources, refresh } = useSourceChanges();
  const setActiveOverlay = useOverlayStore((state) => state.setActiveOverlay);
  const [opened, setOpened] = useState(false);
  const [failed, setFailed] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [listing, setListing] = useState(false);
  const added = source.kind !== 'browser' && source.kind !== 'default';
  const clone = cloneText(source);
  const { version } = source.status;
  // A default source's is its release's ref, such as a tag
  const at =
    version === undefined
      ? undefined
      : source.kind === 'default'
        ? version
        : versionText(version);
  const lapsed = mayAllowAgain(source);

  const change = async (call: () => Promise<unknown>) => {
    setBusy(true);
    setFailed(undefined);
    try {
      await call();
      refresh();
    } catch (error) {
      setFailed(await rejectionMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ListRow data-testid="workspace-source" data-source={source.namespace}>
      <SourceLine
        access={
          <AccessIcon
            access={source.access}
            lapsed={lapsed}
            pushesTo={source.status.pushesTo}
          />
        }
        name={source.title}
        kind={kindText(source.kind)}
        version={at}
        attention={
          failed ?? source.status.error ?? (lapsed ? lapsedText() : undefined)
        }
        opened={opened}
        onToggle={() => setOpened(!opened)}
      />
      <RowDetails shown={opened}>
        <Box>
          <Text size="xs" c="dimmed" data-testid="source-namespace">
            {source.namespace}
          </Text>
          <Text size="xs" c="dimmed" data-testid="source-where">
            {whereText(source)}
          </Text>
          {clone && (
            <Text size="xs" c="dimmed" data-testid="source-clone">
              {clone}
            </Text>
          )}
          {source.untrusted && (
            <Text size="xs" c="dimmed" data-testid="source-untrusted">
              {t(
                'Its code is from outside the app, so its Logic Bricks run apart from the workspace.'
              )}
            </Text>
          )}
          {source.private && (
            <Text size="xs" c="dimmed" data-testid="source-private">
              {privateText()}
            </Text>
          )}
          {source.kind === 'default' && (
            <Text size="xs" c="dimmed" data-testid="source-default">
              {t(
                "One of the app's default sources, at the release the app pins: the app's releases update it, and it can't be removed."
              )}
            </Text>
          )}
          {source.status.error && (
            <Text size="xs" c="red" data-testid="source-error">
              {source.status.error}
            </Text>
          )}
          {lapsed && (
            <Text size="xs" c="dimmed">
              {lapsedText()}
            </Text>
          )}
          {failed && (
            <Text size="xs" c="red">
              {failed}
            </Text>
          )}
        </Box>
        {added && sources && (
          <Group gap="xs">
            {lapsed && sources.allowFolder && (
              <CardButton
                disabled={busy}
                onClick={() =>
                  void change(async () => {
                    if (!(await sources.allowFolder!(source))) {
                      throw new Error(
                        t(
                          'The browser blocked writing there. Allow it to save changes.'
                        )
                      );
                    }
                  })
                }
                data-testid="source-allow"
              >
                {t('Allow writing')}
              </CardButton>
            )}
            {version !== undefined && (
              <CardButton
                disabled={busy}
                onClick={() =>
                  setActiveOverlay({
                    type: 'reviewSourceUpdate',
                    namespace: source.namespace,
                  })
                }
                data-testid="source-check-updates"
              >
                {t('Check for updates')}
              </CardButton>
            )}
            <CardButton
              onClick={() => setListing(!listing)}
              aria-expanded={listing}
              data-testid="source-dagboards-toggle"
            >
              {t('Dagboards')}
            </CardButton>
            <CardButton
              disabled={busy}
              onClick={() =>
                setActiveOverlay({
                  type: 'removeWorkspaceSource',
                  namespace: source.namespace,
                })
              }
              data-testid="source-remove"
            >
              {t('Remove')}
            </CardButton>
          </Group>
        )}
        {source.kind === 'default' && (source.samples?.length ?? 0) > 0 && (
          <Group gap="xs">
            <CardButton
              onClick={() => setListing(!listing)}
              aria-expanded={listing}
              data-testid="source-dagboards-toggle"
            >
              {t('Samples')}
            </CardButton>
          </Group>
        )}
        {listing &&
          (source.kind === 'default' ? (
            <SourceSamples source={source} />
          ) : (
            <SourceDagboards source={source} />
          ))}
      </RowDetails>
    </ListRow>
  );
}

/**
 * A source's dagboards, by name: Open opens one in the source, where a git source's is read-only,
 * and Use copies it into the workspace.
 */
function SourceDagboards({ source }: { source: Source }) {
  const scope = useScope();
  const { data, error } = useAllDashboardSearchMetadata(listingOrg(scope));
  const setActiveOverlay = useOverlayStore((state) => state.setActiveOverlay);
  const { push } = useAppRouter();
  const dagboards = data
    ?.filter(({ bucket }) => bucket === source.namespace)
    .sort((a, b) => a.dashboardId.localeCompare(b.dashboardId));

  if (error) {
    return (
      <Text size="xs" c="red">
        {t("Couldn't list its dagboards. Reopen Settings to try again.")}
      </Text>
    );
  }
  if (dagboards === undefined) {
    return (
      <Text size="xs" c="dimmed">
        {t('Reading its dagboards…')}
      </Text>
    );
  }
  return (
    <Stack gap={4} pl="md" data-testid="source-dagboards">
      {dagboards.length === 0 && (
        <Text size="xs" c="dimmed">
          {t('It has no dagboards.')}
        </Text>
      )}
      {dagboards.map(({ org, dashboardId: id, description }) => (
        <Group
          key={id}
          justify="space-between"
          wrap="nowrap"
          data-testid="source-dagboard"
          data-dagboard={id}
        >
          <Box miw={0}>
            <Text size="sm" truncate>
              {id}
            </Text>
            {description && (
              <Text size="xs" c="dimmed" truncate>
                {description}
              </Text>
            )}
          </Box>
          <Group gap="xs" wrap="nowrap" style={{ flexShrink: 0 }}>
            <Anchor
              component="button"
              size="xs"
              onClick={() => {
                setActiveOverlay(null);
                push(scope.links.storedDashboard(org, source.namespace, id));
              }}
              data-testid="source-dagboard-open"
            >
              {t('Open')}
            </Anchor>
            <CardButton
              onClick={() =>
                setActiveOverlay({
                  type: 'useSourceDagboard',
                  namespace: source.namespace,
                  id,
                  back: 'sources',
                })
              }
              data-testid="source-dagboard-use"
            >
              {t('Use')}
            </CardButton>
          </Group>
        </Group>
      ))}
    </Stack>
  );
}

/**
 * A default source's samples, as its index lists them: Open opens one in the source, read-only,
 * and Use copies it into the workspace, as a source's dagboards do.
 */
function SourceSamples({ source }: { source: Source }) {
  const scope = useScope();
  const setActiveOverlay = useOverlayStore((state) => state.setActiveOverlay);
  const { push } = useAppRouter();
  return (
    <Stack gap={4} pl="md" data-testid="source-dagboards">
      {(source.samples ?? []).map(({ id, line }) => (
        <Group
          key={id}
          justify="space-between"
          wrap="nowrap"
          data-testid="source-dagboard"
          data-dagboard={id}
        >
          <Box miw={0}>
            <Text size="sm" truncate>
              {id}
            </Text>
            {line && (
              <Text size="xs" c="dimmed" truncate>
                {line}
              </Text>
            )}
          </Box>
          <Group gap="xs" wrap="nowrap" style={{ flexShrink: 0 }}>
            <Anchor
              component="button"
              size="xs"
              onClick={() => {
                setActiveOverlay(null);
                push(
                  scope.links.storedDashboard(scope.org, source.namespace, id)
                );
              }}
              data-testid="source-dagboard-open"
            >
              {t('Open')}
            </Anchor>
            <CardButton
              onClick={() =>
                setActiveOverlay({
                  type: 'useSourceDagboard',
                  namespace: source.namespace,
                  id,
                  back: 'sources',
                })
              }
              data-testid="source-dagboard-use"
            >
              {t('Use')}
            </CardButton>
          </Group>
        </Group>
      ))}
    </Stack>
  );
}

/**
 * One of the app's own libraries, read-only at its release, which the app's releases update: a
 * click shows what it holds, for those the app knows.
 */
function BuiltInRow({ source }: { source: BuiltInSource }) {
  const [opened, setOpened] = useState(false);
  const line = builtInLine(source.library);
  return (
    <ListRow data-testid="built-in-source" data-source={source.library}>
      <SourceLine
        access={<AccessIcon access="read-only" />}
        name={source.library}
        kind={t('Built in')}
        version={source.tag}
        {...(line !== undefined && {
          opened,
          onToggle: () => setOpened(!opened),
        })}
      />
      {line !== undefined && (
        <RowDetails shown={opened}>
          <Text size="xs" c="dimmed">
            {line}
          </Text>
        </RowDetails>
      )}
    </ListRow>
  );
}

/** What a built-in library holds, for those the app knows. */
function builtInLine(library: string): string | undefined {
  switch (library) {
    case 'brickutils':
      return t('The core Logic Bricks.');
    case 'examples':
      return t('Example Logic Bricks, and the sample dagboards.');
    case 'rexamples':
      return t('Example Logic Bricks in R, for the R samples.');
    default:
      return undefined;
  }
}

/**
 * What the app may do there, as an icon: what the place lets it, found as the source is read, and
 * read-write still while the browser asks for the access again, as after a reload. A git source's
 * says which branch its saves are pushed to.
 */
function AccessIcon({
  access,
  lapsed = false,
  pushesTo,
}: {
  access: Source['access'];
  lapsed?: boolean;
  pushesTo?: string;
}) {
  const readWrite = access === 'read-write';
  const label = !readWrite
    ? t('Read-only: save a copy of a dagboard to change it.')
    : lapsed
      ? t('Read-write, once you allow writing again.')
      : pushesTo !== undefined
        ? t('Read-write: saves are committed and pushed to {branch}.', {
            branch: pushesTo,
          })
        : t('Read-write: changes are saved there.');
  return (
    <Tooltip label={label} withArrow>
      <Box
        component="span"
        role="img"
        aria-label={readWrite ? t('Read-write') : t('Read-only')}
        data-testid="source-access"
        data-access={access}
        style={{ display: 'inline-flex', flexShrink: 0 }}
      >
        <CustomIconWrapper
          icon={readWrite ? 'tabler:pencil' : 'tabler:lock'}
          size="xs"
        />
      </Box>
    </Tooltip>
  );
}
