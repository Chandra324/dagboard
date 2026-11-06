import { t } from '@microquant/model/core/i18n/locale';
import {
  memo,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { Box, Paper, Text } from '@mantine/core';
import { withBrowserModifier } from '@microquant/ui-kit/core/utils/browser-keys.ts';

import useLayoutStore, {
  MAX_SPLIT_SIZE,
  MIN_SPLIT_SIZE,
  SPLIT_SIZE,
} from '../../core/hooks/useLayoutStore.ts';
import { DashboardResizeHandle } from '../components/layouts/DashboardResizeHandle.tsx';
import EditSkeleton from '../edit-mode/EditSkeleton.tsx';
import { useDagboardContext } from '../providers/DagboardProvider/DagboardProvider.tsx';
import { useIsToolbarShown } from '../toolbar/useIsToolbarShown.ts';
import { switchSoon, useViewSwitch } from '../toolbar/view-switch.ts';
import { useEscapeToSplit } from './GraphExpand.tsx';
import GraphSkeleton from './GraphSkeleton.tsx';
import DashboardGraph, { PreloadGraphWhenIdle } from './LazyDashboardGraph.tsx';
import {
  clearLinked,
  useLinkedFrom,
  useLinkedSelection,
} from './linked-selection.ts';
import { useBackClosesGraph } from './show-in-graph.ts';
import { useDagboardView } from './useDagboardView.ts';

// What an arrow key moves the divider by, in percent, and with Shift
const STEP = 2;
const BIG_STEP = 10;

/** Where a drag of the divider takes the graph past its ends: closed, or expanded */
type Snap = 'close' | 'expand';

// A drag closes the graph once it's under this share of the split, in percent, or the divider this
// near the top, in px, and expands it as near the bottom
const SNAP_SIZE = 10;
const SNAP_PX = 48;

const SNAP_HINTS: Record<Snap, () => string> = {
  close: () => t('Release to close the graph'),
  expand: () => t('Release to expand the graph'),
};

// A view that's off: still mounted, under the other at the page's whole size, and out of sight, of
// the pointer and of the focus, with `inert` and `aria-hidden` too. Its content isn't laid out or
// drawn at all, which spares the browser the view that's off, such as the dagboard's charts
// while the graph is expanded. The visibility stays, so the pane says it's hidden.
const OFF: CSSProperties = {
  position: 'absolute',
  inset: 0,
  visibility: 'hidden',
  contentVisibility: 'hidden',
  pointerEvents: 'none',
  zIndex: -1,
};

/**
 * The dagboard's page under its toolbar: the dagboard, the graph, or both, split by a
 * divider that the pointer drags, the arrow keys, Home and End move, and a double-click puts back
 * in the middle. The split is stacked at any width, the graph above as a band and the
 * dagboard below, so that both read at their full width. Each viewer keeps its size. The toolbar's Graph
 * opens the split, and the control in the graph's corner expands the graph to the page's area and
 * back, as Escape does. The divider dragged to the top closes the graph, and to the bottom
 * expands it, as Home and End do pressed again at their end. Out of edit mode
 * the graph is the read-only one, compact unless in the full view, and with Edit on it's the
 * editor, with the dagboard's layout editable below it.
 *
 * Both views stay mounted as the view changes, the graph once it has shown, so the graph keeps
 * its viewport and the widgets their state, and both update with each run. In the split, selecting
 * a node highlights its panel, and the reverse. While a press of the toolbar waits for its frame,
 * the view to come shows as a placeholder.
 */
function GraphSplit({ children }: { children: ReactNode }) {
  // ** global state ** //
  const view = useDagboardView();
  const editing = useLayoutStore(
    (state) => state.dashboardEditMode !== undefined
  );
  const fullView = useLayoutStore((state) => state.dashboardFullView);
  const size = useLayoutStore((state) => state.dashboardSplitSize);
  useEscapeToSplit();
  // A phone's Back closes the graph that the error banner's Show in graph opened
  useBackClosesGraph();

  // ** local state ** //
  // The graph mounts as it first shows, and stays
  const [graphMounted, setGraphMounted] = useState(view !== 'dagboard');
  if (view !== 'dagboard' && !graphMounted) {
    setGraphMounted(true);
  }
  // Where the divider's drag would take the graph, were it released now
  const [snap, setSnap] = useState<Snap>();
  const graphPane = useRef<HTMLDivElement>(null);
  const dagboardPane = useRef<HTMLDivElement>(null);

  // ** effects ** //
  // The view that's off takes no focus and no click, before the frame that hides it. React 18 has
  // no `inert` prop
  useLayoutEffect(() => {
    if (graphPane.current) graphPane.current.inert = view === 'dagboard';
    if (dagboardPane.current) dagboardPane.current.inert = view === 'graph';
  }, [view, graphMounted]);

  // The selection links the two sides while both show
  const split = view === 'split';
  useEffect(() => {
    useLinkedSelection.setState({ linked: split });
    if (!split) {
      clearLinked();
    }
  }, [split]);
  useEffect(() => () => useLinkedSelection.setState({ linked: false }), []);

  // ** local vars ** //
  const shownSnap = split ? snap : undefined;
  const pane = (shown: boolean, share: number): CSSProperties =>
    shown
      ? {
          position: 'relative',
          flex: split ? `${share} 1 0` : '1 1 0',
          minHeight: 0,
        }
      : OFF;

  return (
    <Box
      flex="1 1 0"
      mih={0}
      miw={0}
      pos="relative"
      display="flex"
      style={{ flexDirection: 'column' }}
      data-tour="dagboard-split"
      data-view={view}
    >
      {graphMounted && (
        <Box
          ref={graphPane}
          className="display-none-during-browser-print"
          data-tour="dagboard-graph-pane"
          aria-hidden={view === 'dagboard' || undefined}
          style={pane(view !== 'dagboard', size)}
        >
          {editing ? (
            <DashboardGraph band />
          ) : (
            <DashboardGraph readOnly band compact={!fullView} />
          )}
          {shownSnap === 'close' && <SnapHint snap="close" />}
        </Box>
      )}
      <PendingGraph size={size} />
      {split && <Divider size={size} snap={shownSnap} onSnap={setSnap} />}
      {/* What the browser prints, as the dagboard, even while the graph shows alone */}
      <Box
        ref={dagboardPane}
        className={view === 'graph' ? 'shown-during-browser-print' : undefined}
        data-tour="dagboard-pane"
        aria-hidden={view === 'graph' || undefined}
        style={pane(view !== 'graph', 100 - size)}
      >
        {children}
        <PendingOverDagboard />
        {shownSnap === 'expand' && <SnapHint snap="expand" />}
      </Box>
      {split && <LinkedTab />}
      <PreloadGraphWhenIdle />
    </Box>
  );
}

/**
 * The graph's placeholder where a pending press of the toolbar shows it: at the top, as the
 * split's or the whole page, until its switch is made
 */
function PendingGraph({ size }: { size: number }) {
  // ** global state ** //
  const pending = useViewSwitch((s) => s.pending);
  const view = useDagboardView();
  const fullView = useLayoutStore((state) => state.dashboardFullView);

  if (!pending || pending.view === 'dagboard' || view !== 'dagboard') {
    return null;
  }
  return (
    <Box
      pos="absolute"
      top={0}
      left={0}
      right={0}
      h={pending.view === 'split' ? `${size}%` : '100%'}
      className="display-none-during-browser-print"
      style={{ zIndex: 1 }}
    >
      <GraphSkeleton compact={!pending.editing && !fullView} />
    </Box>
  );
}

/**
 * Over the dagboard, what a pending press of Edit or Graph brings there: edit mode's
 * placeholder as Edit turns on, and where there's no toolbar, the graph's as edit mode's Graph
 * takes the dagboard's place
 */
function PendingOverDagboard() {
  // ** global state ** //
  const pending = useViewSwitch((s) => s.pending);
  const editMode = useLayoutStore((state) => state.dashboardEditMode);
  const graphIsBand = useIsToolbarShown();

  if (!pending) {
    return null;
  }
  if (
    !graphIsBand &&
    pending.editing &&
    pending.graphOn &&
    editMode !== 'graph'
  ) {
    return <GraphSkeleton />;
  }
  if (pending.editing && editMode === undefined) {
    return <EditSkeleton />;
  }
  return null;
}

/**
 * Over the pane that a drag of the divider would take away, as it's released, a veil that fades it
 * and says so
 */
function SnapHint({ snap }: { snap: Snap }) {
  return (
    <Box
      pos="absolute"
      inset={0}
      display="flex"
      className="display-none-during-browser-print"
      style={{
        zIndex: 2,
        alignItems: 'center',
        justifyContent: 'center',
        pointerEvents: 'none',
        backgroundColor:
          'color-mix(in srgb, var(--mantine-color-body) 70%, transparent)',
      }}
      data-tour="dagboard-split-hint"
      data-snap={snap}
    >
      <Paper role="status" shadow="sm" withBorder px="md" py="xs">
        <Text size="sm" fw={500}>
          {SNAP_HINTS[snap]()}
        </Text>
      </Paper>
    </Box>
  );
}

/**
 * Closes the graph, as the toolbar's Graph does, or expands it, as the graph's control does,
 * with the press painted first, and then runs `done`, which it also runs where a
 * press already waits
 */
function snapGraph(snap: Snap, editing: boolean, done: () => void) {
  const taken = switchSoon(
    snap === 'close'
      ? { button: 'graph', editing, graphOn: false, view: 'dagboard' }
      : { button: 'expand', editing, graphOn: true, view: 'graph' },
    () => {
      const store = useLayoutStore.getState();
      if (snap === 'close') {
        // The viewer's choice, which each dagboard opens with
        store.keepDashboardGraphShown(false);
      }
      if (snap === 'expand') {
        store.setDashboardSplit(false);
      } else if (editing) {
        store.setDashboardEditMode('layout');
      } else {
        store.setDashboardGraphShown(false);
      }
      done();
    }
  );
  if (!taken) {
    done();
  }
}

/**
 * The split's divider, whose value is the graph's share of the split's height, in percent. Dragged
 * past the top it closes the graph, and past the bottom it expands it, as Home and End do pressed
 * again at their end, and the size stays as it was before.
 */
function Divider({
  size,
  snap,
  onSnap,
}: {
  size: number;
  /** Where the drag would take the graph, were it released now */
  snap?: Snap;
  onSnap: (snap?: Snap) => void;
}) {
  // ** global state ** //
  const setSize = useLayoutStore((state) => state.setDashboardSplitSize);
  const editing = useLayoutStore(
    (state) => state.dashboardEditMode !== undefined
  );

  // ** refs ** //
  // The size before Home or End moved it to their end, which their second press keeps
  const beforeKey = useRef<number | undefined>(undefined);

  // ** local vars ** //
  const shown = Math.round(size);
  const valueText = snap
    ? SNAP_HINTS[snap]()
    : size <= MIN_SPLIT_SIZE
      ? t('{shown} %, Home again closes the graph', { shown })
      : size >= MAX_SPLIT_SIZE
        ? t('{shown} %, End again expands the graph', { shown })
        : `${shown} %`;

  // ** handlers ** //
  // From where the graph's pane was as the drag started, so the divider doesn't jump to the pointer
  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    const handle = event.currentTarget;
    const graph = handle.previousElementSibling?.getBoundingClientRect();
    const dagboard = handle.nextElementSibling?.getBoundingClientRect();
    if (!graph || !dagboard) return;
    const from = event.clientY;
    const room = graph.height + dagboard.height;
    if (room <= 0) return;
    handle.setPointerCapture?.(event.pointerId);
    beforeKey.current = undefined;
    const before = size;
    let to: Snap | undefined;
    const onMove = (move: PointerEvent) => {
      const height = graph.height + move.clientY - from;
      const share = (height / room) * 100;
      to =
        share < SNAP_SIZE || height < SNAP_PX
          ? 'close'
          : share > 100 - SNAP_SIZE || room - height < SNAP_PX
            ? 'expand'
            : undefined;
      onSnap(to);
      setSize(share);
    };
    const onEnd = (end: PointerEvent) => {
      handle.removeEventListener('pointermove', onMove);
      handle.removeEventListener('pointerup', onEnd);
      handle.removeEventListener('pointercancel', onEnd);
      if (to === undefined) {
        return;
      }
      setSize(before);
      if (end.type === 'pointerup') {
        snapGraph(to, editing, () => onSnap(undefined));
      } else {
        onSnap(undefined);
      }
    };
    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', onEnd);
    handle.addEventListener('pointercancel', onEnd);
  };
  // With Ctrl, ⌘ or Alt, an arrow is the browser's Back or Forward
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (withBrowserModifier(event)) return;
    const step = event.shiftKey ? BIG_STEP : STEP;
    const end =
      (event.key === 'Home' && size <= MIN_SPLIT_SIZE && 'close') ||
      (event.key === 'End' && size >= MAX_SPLIT_SIZE && 'expand') ||
      undefined;
    if (end) {
      event.preventDefault();
      if (beforeKey.current !== undefined) {
        setSize(beforeKey.current);
      }
      snapGraph(end, editing, () => undefined);
      return;
    }
    const to =
      event.key === 'ArrowUp'
        ? size - step
        : event.key === 'ArrowDown'
          ? size + step
          : event.key === 'Home'
            ? MIN_SPLIT_SIZE
            : event.key === 'End'
              ? MAX_SPLIT_SIZE
              : undefined;
    if (to === undefined) return;
    event.preventDefault();
    beforeKey.current =
      event.key === 'Home' || event.key === 'End' ? size : undefined;
    setSize(to);
  };

  return (
    <Box
      role="separator"
      aria-orientation="horizontal"
      aria-label={t('Resize the graph')}
      aria-valuenow={shown}
      aria-valuemin={MIN_SPLIT_SIZE}
      aria-valuemax={MAX_SPLIT_SIZE}
      aria-valuetext={valueText}
      title={t('Drag to resize, to the top to close the graph or to the bottom to expand it, and double-click to reset')}
      tabIndex={0}
      flex="0 0 auto"
      className="display-none-during-browser-print"
      data-tour="dagboard-split-handle"
      onPointerDown={onPointerDown}
      onKeyDown={onKeyDown}
      onDoubleClick={() => {
        beforeKey.current = undefined;
        setSize(SPLIT_SIZE);
      }}
      style={{ cursor: 'row-resize', touchAction: 'none' }}
    >
      <DashboardResizeHandle orientation="horizontal" />
    </Box>
  );
}

/**
 * Opens the tab with the panel of the node selected in the graph, which then scrolls into view
 */
function LinkedTab() {
  // ** global state ** //
  const selected = useLinkedFrom('graph');
  const tabIds = useDagboardContext((s) => s.dashboard.tabIds);
  const tabsById = useDagboardContext((s) => s.tabsById);
  const outputPanelsById = useDagboardContext((s) => s.outputPanelsById);
  const activeTabId = useDagboardContext((s) => s.activeTabId);
  const setActiveTabId = useDagboardContext((s) => s.setActiveTabId);

  // ** effects ** //
  const nodeId = selected?.nodeId;
  const count = selected?.count;
  useEffect(() => {
    if (nodeId === undefined) return;
    const tabId = tabIds.find((id) => {
      const tab = tabsById[id];
      return (
        tab?.inputWidgetIds.includes(nodeId) ||
        tab?.outputPanelIds.some((panelId) => {
          const panel = outputPanelsById[panelId];
          return (
            panel?.vizWidgetIds.includes(nodeId) ||
            panel?.inputWidgetIds.includes(nodeId)
          );
        })
      );
    });
    if (tabId !== undefined && tabId !== activeTabId) {
      setActiveTabId(tabId);
    }
    // Only as a node is selected, so the user can still change tabs
  }, [nodeId, count]);

  return null;
}

export default memo(GraphSplit);
