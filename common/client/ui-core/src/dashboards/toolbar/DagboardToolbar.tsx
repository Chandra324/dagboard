import { t } from '@microquant/model/core/i18n/locale';
import { shortcutLetter } from '@microquant/ui-kit/core/utils/layout-keys.ts';
import {
  memo,
  useCallback,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
} from 'react';
import {
  Anchor,
  Breadcrumbs,
  Group,
  Menu,
  Text,
  TextInput,
} from '@mantine/core';
import { useMediaQuery } from '@mantine/hooks';
import CustomIcon from '@microquant/ui-kit/core/custom/CustomIcon.tsx';
import {
  ASSISTANT_ICON,
  DELETE_ICON,
  EDIT_ICON,
  NEW_PAGE_ID,
  RESET_ICON,
} from '@microquant/ui-kit/core/utils/constants.ts';
import { Link } from '@tanstack/react-router';

import {
  useAssistantReady,
  useHasAssistant,
  useOpenAssistant,
} from '../../core/ai-assistant/hooks/useAskAssistant.ts';
import useAppRouter from '../../core/hooks/useAppRouter.tsx';
import useLayoutStore from '../../core/hooks/useLayoutStore.ts';
import { isSubmitEnter } from '../../core/utils/keyboard.ts';
import { focusTargetOnItem } from '../../core/utils/menu-focus.ts';
import {
  ShellActions,
  ShellStart,
} from '../../core/layouts/main-layout/header/ShellActions.tsx';
import {
  useShellSlotsIfAny,
  type ButtonMenuItem,
  type OpenDagboard,
} from '../../core/layouts/main-layout/ShellSlots.tsx';
import { useScope } from '../../core/tenant/TenantProvider.tsx';
import { useTipsStore } from '../../core/tips/useTipsStore.ts';
import RunIndicator from '../components/run/RunIndicator.tsx';
import { useDagboardMenuStore } from '../edit-mode/dagboard-menu.ts';
import { useSaveDashboard } from '../edit-mode/dashboard/useSaveDashboard.tsx';
import UnsavedChanges, {
  useHasUnsavedChanges,
} from '../edit-mode/UnsavedChanges.tsx';
import { preloadGraph } from '../graph/LazyDashboardGraph.tsx';
import { useDagboardSettings } from '../input-panel/useDagboardSettings.tsx';
import {
  useDagboardView,
  useSplitOffered,
  type DagboardView,
} from '../graph/useDagboardView.ts';
import { useDagboardContext } from '../providers/DagboardProvider/DagboardProvider.tsx';
import { useViewOnly } from '../providers/ViewOnlyContext.ts';
import { DagboardStar } from './DagboardStar.tsx';
import { openShareDialog } from './share-dialog.ts';
import { useFullView } from './useFullView.ts';
import { ToolbarButton } from './ToolbarButton.tsx';
import { useIsToolbarShown } from './useIsToolbarShown.ts';
import {
  switchSoon,
  useViewSwitch,
  type PendingSwitch,
} from './view-switch.ts';

// Where the unsaved changes show their buttons only, and Edit and Graph their icons only, as on a
// phone
const NARROW = '(max-width: 48em)';
// Where what comes after Share goes into ⋯: the toolbar's own width, which a panel docked
// beside it narrows as well as the window, or the screen's until it's measured
const COMPACT_WIDTH = 600;
const COMPACT = '(max-width: 37.5em)';

/** An element's width, as it changes, once the ref is on it: 0 until it's measured. */
function useWidth() {
  const [width, setWidth] = useState(0);
  const observer = useRef<ResizeObserver | undefined>(undefined);
  const ref = useCallback((element: HTMLElement | null) => {
    observer.current?.disconnect();
    observer.current = undefined;
    if (element === null || typeof ResizeObserver !== 'function') {
      return;
    }
    observer.current = new ResizeObserver(([entry]) =>
      setWidth(entry?.contentRect.width ?? 0)
    );
    observer.current.observe(element);
  }, []);
  return [ref, width] as const;
}

const NO_ITEMS: ButtonMenuItem[] = [];
const useNoItems = () => NO_ITEMS;

// The graph's code, as the pointer or the focus reaches Edit and Graph, so they have nothing left
// to download
const preload = () => void preloadGraph().catch(() => {});

/**
 * The dagboard's toolbar, at the top of its page when the edition's shell asks for it:
 * "Your dagboards / <name>", linking home, with the dagboard's star once it's saved, the
 * unsaved changes with Save and Discard once there are some, the run status, then Edit, a
 * toggle that makes the dagboard editable in place,
 * and the graph too while it shows, Graph, a toggle that shows the graph above the
 * dagboard, split, where the graph's own control expands it, Share, whose dialog gives the link that opens the dagboard from where it
 * lives, where the backend can say where that is, and, in its PDF tab, prints the
 * dagboard as the screen shows it, opens the report and its print dialog, or opens
 * the report's layout to edit, the one way to the report, and
 * Full screen, which gives the full view, where the graph shows the bricks' slots. Then
 * ⋯, the dagboard's own menu, and, on a page whose navbar takes the header's place, the
 * header's assistant, which ends it, and in the full view the header's menu button, which
 * starts it. The main menu isn't there: the left drawer is the one menu.
 * It's the page's top bar, in the header's place: Edit and Graph show their icons and their
 * labels, their icons only under 768 px, Share, Full screen and ⋯ their icons only, each
 * with its label as its tooltip and its name, the name is editable while Edit is on, and under
 * 600 px Full screen goes into ⋯.
 */
function DagboardToolbar({ name }: { name: string }) {
  // ** global state ** //
  const isShown = useIsToolbarShown();
  const { fullView, toggleFullView } = useFullView(isShown);
  const scope = useScope();
  const { push } = useAppRouter();
  const editMode = useLayoutStore((state) => state.dashboardEditMode);
  const graphShown = useLayoutStore((state) => state.dashboardGraphShown);
  const setDashboardEditMode = useLayoutStore(
    (state) => state.setDashboardEditMode
  );
  const setDashboardGraphShown = useLayoutStore(
    (state) => state.setDashboardGraphShown
  );
  const keepDashboardGraphShown = useLayoutStore(
    (state) => state.keepDashboardGraphShown
  );
  const split = useLayoutStore((state) => state.dashboardSplit);
  const view = useDagboardView();
  const splitOffered = useSplitOffered();
  const dashboardId = useDagboardContext((s) => s.dashboard.id);
  // A dagboard from outside saves nothing until it's trusted
  const locked = useDagboardContext((s) => s.locked);
  const narrow =
    useMediaQuery(NARROW, false, { getInitialValueInEffect: false }) ?? false;
  const compactScreen =
    useMediaQuery(COMPACT, false, { getInitialValueInEffect: false }) ?? false;
  const [measured, width] = useWidth();
  const compact = width > 0 ? width < COMPACT_WIDTH : compactScreen;
  const pending = useViewSwitch((s) => s.pending);

  // ** local vars ** //
  const home = scope.links.home(scope.rootOrg);
  const fullScreen = fullView
    ? { label: t('Exit full screen'), icon: 'tabler:minimize' }
    : { label: t('Full screen'), icon: 'tabler:maximize' };
  const isEditing = editMode !== undefined;
  // Kept in the workspace, so it can be copied
  const saved = dashboardId !== NEW_PAGE_ID && !locked;
  // In edit mode, Graph is edit mode's Graph
  const isGraphOn = isEditing ? editMode === 'graph' : graphShown;
  // Graph on reopens the graph as it was closed, split or expanded, or on a phone the graph
  // alone
  const graphView: DagboardView = isGraphOn
    ? 'dagboard'
    : split && splitOffered
      ? 'split'
      : 'graph';

  // ** handlers ** //
  // Off, the dagboard shows its changes as they will be saved, until Save or Discard
  const toggleEdit = () => {
    setDashboardEditMode(
      isEditing ? undefined : graphShown ? 'graph' : 'layout'
    );
  };
  const toggleGraph = () => {
    // The viewer's choice, which each dagboard opens with
    if (isShown) {
      keepDashboardGraphShown(!isGraphOn);
    }
    if (isEditing) {
      setDashboardEditMode(isGraphOn ? 'layout' : 'graph');
    } else {
      setDashboardGraphShown(!graphShown);
    }
  };
  // Edit's and Graph's presses paint first, and their switch follows
  const pressEdit = () =>
    switchSoon(
      { button: 'edit', editing: !isEditing, graphOn: isGraphOn, view },
      toggleEdit
    );
  // Without the toolbar, as in studio, edit mode's Graph takes the dagboard's place
  const pressGraph = () =>
    switchSoon(
      {
        button: 'graph',
        editing: isEditing,
        graphOn: !isGraphOn,
        view: isShown ? graphView : view,
      },
      toggleGraph
    );

  if (!isShown) {
    return (
      <EditStrip
        isEditing={pending?.editing ?? isEditing}
        isGraphOn={pending?.graphOn ?? isGraphOn}
        busy={pending?.button}
        narrow={narrow}
        toggleEdit={pressEdit}
        toggleGraph={pressGraph}
      />
    );
  }

  return (
    <Group
      justify="space-between"
      wrap="wrap"
      gap="xs"
      px="md"
      py={6}
      flex="0 0 auto"
      className="display-none-during-browser-print"
      style={{ borderBottom: '1px solid var(--mantine-color-default-border)' }}
      data-tour="dagboard-toolbar"
      ref={measured}
    >
      {/* As high as its 32 px chips, Unsaved changes and Building, even when neither shows, so
          the page below doesn't move as a compute starts and ends */}
      <Group wrap="nowrap" gap="md" miw={0} mih={32} flex="1 1 auto">
        {/* The header's menu button, in the full view */}
        <ShellStart />
        {/* The name with its star once it's saved */}
        <Group wrap="nowrap" gap={4} miw={0}>
          <Breadcrumbs
            separator="/"
            separatorMargin={6}
            miw={0}
            style={{ flexWrap: 'nowrap' }}
          >
            <Anchor
              component={Link}
              to={home}
              onClick={(e: MouseEvent) => {
                e.preventDefault();
                push(home);
              }}
              size="sm"
              c="dimmed"
              // Cut short before the name is, to its first letters, where a chip beside them leaves
              // the breadcrumb too little room, as Building does on a phone
              truncate="end"
              miw="2.5em"
              flex="0 2 auto"
              data-tour="dagboard-toolbar-home"
            >
              {t('Your dagboards')}
            </Anchor>
            {/* Back as it was saved once it's saved under another name */}
            <DagboardName
              key={name}
              name={name}
              editable={isEditing && !locked}
            />
          </Breadcrumbs>
          {saved && <DagboardStar />}
        </Group>
        <UnsavedChanges narrow={narrow} />
        <RunIndicator chip compact={compact} />
      </Group>
      <Group
        wrap="nowrap"
        gap={4}
        ml="auto"
        onPointerEnter={preload}
        onFocus={preload}
      >
        <ToolbarButton
          label={t('Edit')}
          icon={EDIT_ICON}
          pressed={pending?.editing ?? isEditing}
          busy={pending?.button === 'edit'}
          showLabel={!narrow}
          onClick={pressEdit}
          tourId="dagboard-toolbar-edit"
        />
        {/* A toggle, with no menu, that opens the split, or a phone's graph alone */}
        <ToolbarButton
          label={t('Graph')}
          icon="tabler:binary-tree"
          pressed={pending?.graphOn ?? isGraphOn}
          busy={pending?.button === 'graph'}
          showLabel={!narrow}
          onClick={pressGraph}
          tourId="dagboard-toolbar-graph"
        />
        {/* In both editions: its Link tab shows where the backend can say where the dagboard lives,
            as the single-user edition's can, and its PDF tab everywhere. The
            dialog is the page's (DagboardShare), as the right-click menu opens it too */}
        <ToolbarButton
          label={t('Share')}
          icon="tabler:share"
          onClick={() => openShareDialog()}
          tourId="dagboard-toolbar-share"
        />
        {/* It turns to minimize in the full view, and goes into ⋯ on a narrow screen */}
        {!compact && (
          <ToolbarButton
            {...fullScreen}
            onClick={toggleFullView}
            tourId="dagboard-toolbar-full-screen"
          />
        )}
        <MoreMenu
          saved={saved}
          fullScreen={
            compact ? { ...fullScreen, onClick: toggleFullView } : undefined
          }
        />
        {/* The header's assistant, on a page whose navbar takes its place */}
        <ShellActions />
      </Group>
    </Group>
  );
}

/**
 * The toolbar's ⋯, the dagboard's own menu, where the main menu's entries for it went once the
 * navbar was the one menu: Explain this dagboard, with the assistant's robot, as each way to
 * the assistant has, where the edition has an assistant, whose panel opens on what it needs
 * first, such as the key's form; Dagboard settings, which a ⋯ beside the inputs' Refresh opened;
 * Duplicate dagboard, once it's saved, and the edition's items for it,
 * such as Start over for a sample; and Reset and Delete dagboard, which its page gives. On a narrow screen,
 * `fullScreen`, the toolbar's Full screen, comes first.
 */
function MoreMenu({
  saved,
  fullScreen,
}: {
  saved: boolean;
  fullScreen?: { label: string; icon: string; onClick: () => void };
}) {
  // ** global state ** //
  // Only while a dagboard is open, whose page gives it
  const explainDagboard = useTipsStore((state) => state.explainDagboard);
  const hasAssistant = useHasAssistant();
  const assistantReady = useAssistantReady();
  const openAssistant = useOpenAssistant();
  const dagboardMenu = useDagboardMenuStore((state) => state.menu);
  const duplicate = useSaveDashboard({ copy: true });
  const { useDagboardItems = useNoItems } = useShellSlotsIfAny();
  const org = useDagboardContext((s) => s.dashboard.org);
  const bucket = useDagboardContext((s) => s.dashboard.bucket);
  const id = useDagboardContext((s) => s.dashboard.id);
  const tags = useDagboardContext((s) => s.dashboard.tags);
  const discardChanges = useDagboardContext((s) => s.discardChanges);
  const open: OpenDagboard | undefined = useMemo(
    () => (saved ? { org, bucket, id, tags, discardChanges } : undefined),
    [saved, org, bucket, id, tags, discardChanges]
  );
  const items = useDagboardItems(open);
  const openDagboardSettings = useDagboardSettings();
  // More, which a dialog opened from the menu gives the focus back to
  const moreRef = useRef<HTMLButtonElement>(null);

  // ** local vars ** //
  const explains = explainDagboard !== undefined && hasAssistant;

  return (
    <Menu position="bottom-end" shadow="md">
      <Menu.Target>
        <ToolbarButton
          ref={moreRef}
          label={t('More')}
          icon="tabler:dots"
          tourId="dagboard-toolbar-more"
        />
      </Menu.Target>
      <Menu.Dropdown
        data-tour="dagboard-toolbar-more-menu"
        miw={220}
        onClickCapture={focusTargetOnItem(moreRef)}
      >
        {fullScreen && (
          <>
            <Menu.Item
              leftSection={<CustomIcon icon={fullScreen.icon} size="sm" />}
              onClick={fullScreen.onClick}
              data-tour="dagboard-more-full-screen"
            >
              {fullScreen.label}
            </Menu.Item>
            <Menu.Divider />
          </>
        )}
        {explains && (
          <Menu.Item
            leftSection={<CustomIcon icon={ASSISTANT_ICON} size="sm" />}
            onClick={assistantReady ? explainDagboard : openAssistant}
            data-tour="dagboard-more-explain"
          >
            {t('Explain this dagboard')}
            {!assistantReady && (
              <Text size="xs" c="dimmed" maw={240}>
                {t('With an AI key, the assistant explains what it does and how to use its inputs.')}
              </Text>
            )}
          </Menu.Item>
        )}
        <Menu.Item
          leftSection={<CustomIcon icon="tabler:settings" size="sm" />}
          onClick={openDagboardSettings}
          data-tour="dagboard-more-settings"
        >
          {t('Dagboard settings…')}
        </Menu.Item>
        {saved && (
          <Menu.Item
            leftSection={<CustomIcon icon="tabler:copy" size="sm" />}
            onClick={duplicate}
            data-tour="dagboard-more-duplicate"
          >
            {t('Duplicate dagboard')}
          </Menu.Item>
        )}
        {saved &&
          items.map((item) => (
            <Menu.Item
              key={item.title}
              leftSection={<CustomIcon icon={item.icon} size="sm" />}
              onClick={item.onClick}
              disabled={item.disabled}
              data-tour={item.tourId}
            >
              {item.title}
              {item.description !== undefined && (
                <Text size="xs" c="dimmed" maw={240}>
                  {item.description}
                </Text>
              )}
            </Menu.Item>
          ))}
        {dagboardMenu && <Menu.Divider />}
        {dagboardMenu && (
          <Menu.Item
            leftSection={<CustomIcon icon={RESET_ICON} size="sm" />}
            onClick={() => dagboardMenu.reset?.()}
            disabled={dagboardMenu.reset === undefined}
            data-tour="dagboard-more-reset"
          >
            {t('Reset dagboard')}
          </Menu.Item>
        )}
        {dagboardMenu?.remove && (
          <Menu.Item
            color="red"
            // The theme's red text, which passes AA, where the item's own is red.6
            c="var(--mantine-color-red-text)"
            leftSection={<CustomIcon icon={DELETE_ICON} size="sm" />}
            onClick={dagboardMenu.remove}
            data-tour="dagboard-more-delete"
          >
            {t('Delete dagboard')}
          </Menu.Item>
        )}
      </Menu.Dropdown>
    </Menu>
  );
}

/** Ctrl/⌘+S, as the edit session's Save takes it, on any layout. */
const isSaveKey = (event: { ctrlKey: boolean; metaKey: boolean; altKey: boolean; key: string; code: string }) =>
  (event.ctrlKey || event.metaKey) && !event.altKey && shortcutLetter(event) === 's';

/**
 * The dagboard's name in the breadcrumb, which, while Edit is on, can be changed in place:
 * Enter, or Ctrl/⌘+S, opens the dialog that saves the dagboard, with the name typed, as Save does, and Escape or
 * leaving the field puts the name back. A new dagboard's starts empty, under its placeholder.
 */
function DagboardName({ name, editable }: { name: string; editable: boolean }) {
  // ** global state ** //
  const isNew = useDagboardContext((s) => s.dashboard.id === NEW_PAGE_ID);

  // ** local state ** //
  const saved = isNew ? '' : name;
  const [typed, setTyped] = useState(saved);
  const saveAs = useSaveDashboard({ name: typed.trim() });

  if (!editable) {
    return (
      <Text size="sm" fw={500} truncate="end" title={name}>
        {name}
      </Text>
    );
  }
  return (
    <TextInput
      size="xs"
      value={typed}
      placeholder={name}
      aria-label={t('Dagboard name')}
      // As wide as the name, within the breadcrumb's room
      w={`${Math.min(Math.max((typed || name).length + 4, 12), 40)}ch`}
      maw="100%"
      onChange={(event) => setTyped(event.currentTarget.value)}
      onKeyDown={(event) => {
        if (isSubmitEnter(event)) {
          event.preventDefault();
          saveAs();
        } else if (isSaveKey(event) && typed.trim() !== '' && typed !== saved) {
          // Ctrl/⌘+S, which is Save, saves with the name typed too, as Enter does, rather than
          // the edit session's Save under the name the field would put back as it blurs
          event.preventDefault();
          event.stopPropagation();
          saveAs();
        } else if (event.key === 'Escape') {
          // Leaves the full view alone
          event.stopPropagation();
          setTyped(saved);
          event.currentTarget.blur();
        }
      }}
      onBlur={() => setTyped(saved)}
      data-tour="dagboard-toolbar-name"
    />
  );
}

/**
 * The toolbar's Edit, Graph and unsaved changes on a page without the toolbar, as in studio
 * and in a report, which have no edit bar any more either: a strip at the top of the page while
 * Edit is on, or while the dagboard shows its unsaved changes, so they can be saved or discarded
 * there. There, edit mode's Graph shows the graph in the dagboard's place, and, while Edit is on, a
 * gear opens the dagboard's settings, which have no toolbar ⋯ to be in. The menus and the
 * right-click menu still lead to edit mode.
 */
function EditStrip({
  isEditing,
  isGraphOn,
  busy,
  narrow,
  toggleEdit,
  toggleGraph,
}: {
  isEditing: boolean;
  isGraphOn: boolean;
  /** The button whose press is pending */
  busy?: PendingSwitch['button'];
  narrow: boolean;
  toggleEdit: () => void;
  toggleGraph: () => void;
}) {
  // ** global state ** //
  const viewOnly = useViewOnly();
  const isRootDagboard = useDagboardContext((s) => s.isRootDagboard);
  const hasChanges = useHasUnsavedChanges();
  const openDagboardSettings = useDagboardSettings();

  if (viewOnly || !isRootDagboard || (!isEditing && !hasChanges)) {
    return null;
  }
  return (
    <Group
      justify="flex-end"
      wrap="wrap"
      gap="xs"
      px="md"
      py={6}
      flex="0 0 auto"
      className="display-none-during-browser-print"
      style={{ borderBottom: '1px solid var(--mantine-color-default-border)' }}
      data-tour="dagboard-edit-strip"
    >
      <UnsavedChanges narrow={narrow} />
      <Group wrap="nowrap" gap={4} onPointerEnter={preload} onFocus={preload}>
        <ToolbarButton
          label={t('Edit')}
          icon={EDIT_ICON}
          pressed={isEditing}
          busy={busy === 'edit'}
          showLabel={!narrow}
          onClick={toggleEdit}
          tourId="dagboard-toolbar-edit"
        />
        {isEditing && (
          <ToolbarButton
            label={t('Graph')}
            icon="tabler:binary-tree"
            pressed={isGraphOn}
            busy={busy === 'graph'}
            showLabel={!narrow}
            onClick={toggleGraph}
            tourId="dagboard-toolbar-graph"
          />
        )}
        {isEditing && (
          <ToolbarButton
            label={t('Dagboard settings')}
            icon="tabler:settings"
            onClick={openDagboardSettings}
            tourId="dagboard-toolbar-settings"
          />
        )}
      </Group>
    </Group>
  );
}

export default memo(DagboardToolbar);
