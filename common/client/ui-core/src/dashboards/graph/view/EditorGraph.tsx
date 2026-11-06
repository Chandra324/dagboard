import { t } from '@microquant/model/core/i18n/locale';
import type { RuntimeDescriptor } from '@microquant/api-core';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  useComputedColorScheme,
  useMantineTheme,
} from '@mantine/core';
import { useReducedMotion } from '@mantine/hooks';
import type { Edge as DagboardEdge } from '@microquant/model/dashboards/types/DashboardWrapper';
import { notifyWarning } from '@microquant/ui-kit/core/utils/notification-utils.tsx';

import { listingOrg } from '../../../core/tenant/scope.ts';
import { useScope } from '../../../core/tenant/TenantProvider.tsx';
import InspectPanel, {
  INSPECT_PANEL_WIDTH,
} from '../../components/run/InspectPanel.tsx';
import RunIndicator from '../../components/run/RunIndicator.tsx';
import CanvasAdd from '../../edit-mode/CanvasAdd.tsx';
import { keepGraphMiddle } from '../../edit-mode/placement.ts';
import useRuntimes from '../../../functions/hooks/useRuntimes.ts';
import useAllFunctions from '../../hooks/useAllFunctions.ts';
import useDashboardContextMenu from '../../hooks/useDashboardContextMenu.tsx';
import useDashboardStore from '../../hooks/useDashboardStore.ts';
import { useDagboardContext } from '../../providers/DagboardProvider/DagboardProvider.tsx';
import { useIsToolbarShown } from '../../toolbar/useIsToolbarShown.ts';
import {
  connectionRefusal,
  matchingSlots,
  type MatchingSlots,
} from '../connections.ts';
import EditorBox, { type EditorHandlePlace } from '../EditorBox.tsx';
import GraphAddAtPointer, { type GraphPointer } from '../GraphAdd.tsx';
import { GraphExpandButton } from '../GraphExpand.tsx';
import GraphLegend from '../GraphLegend.tsx';
import { computeErrorsOf, constructBoxData } from '../graph-model.ts';
import { useStableBoxes } from '../stable-boxes.ts';
import {
  clearLinked,
  selectLinked,
  useLinkedFrom,
  useLinkedSelection,
} from '../linked-selection.ts';
import { boxKindOf, kindColor } from '../RuntimeBox.tsx';
import {
  clearShownSelection,
  endShownFit,
  requestShown,
  useShownInGraph,
} from '../show-in-graph.ts';
import { useStoredLayout } from '../stored-layout.ts';
import { useGraphExpanded, useSplitOffered } from '../useDagboardView.ts';
import { wireStateOf } from '../wire-state.ts';
import { boundsOf, panToShow, sameViewport } from './geometry.ts';
import classes from './graph-view.module.css';
import GraphView, {
  Panel,
  type BoxMeasure,
  type ConnectionStart,
  type GraphViewHandle,
  type ViewBox,
  type ViewConnection,
  type ViewWire,
} from './GraphView.tsx';
import { useMinimapShown } from './Minimap.tsx';
import { wireId, wireLabel } from './wires.ts';

// The catalogue's runtimes until they load, the same each time
const NO_RUNTIMES: RuntimeDescriptor[] = [];

// How far from the graph's edge a node scrolled into view is
const LINKED_MARGIN = 16;
// The least room beside the run details that Show in graph fits the view in, else it fits the pane
const SHOWN_MIN_ROOM = 320;
const NO_SLOTS = { inputs: [], outputs: [] };
const NO_MEASURES: ReadonlyMap<string, BoxMeasure> = new Map();

/** A slot's handle: a dot on its box's edge, which a wire is drawn from or to */
function boxHandle({
  type,
  slot,
  'data-tour': dataTour,
  connectable,
  style,
}: EditorHandlePlace) {
  return (
    <div
      aria-hidden
      className={classes.handle}
      data-tour={dataTour}
      data-handle-type={type}
      data-handle-slot={slot}
      data-connectable={connectable || undefined}
      style={{ ...style, ...(!connectable && { cursor: 'inherit' }) }}
    />
  );
}


/**
 * The graph editor on our own view, DashboardGraph without `readOnly`: each
 * box where the user put it, as the browser keeps it, which a drag moves, snapped to the lines. A
 * drag from a slot's handle to another's connects them, if they match and make no cycle, while the
 * slots it can end at show green. A click selects a wire, which Delete or Backspace deletes, as
 * does the run details' Delete, by touch too, or the keys on the wire the focus is on, and a
 * double-click on the empty graph opens the + menu there. It has the run details, linked
 * selection, Show in graph, the minimap, and Reset layout and a lock in the
 * zoom bar's ⋯ menu. Its boxes and legend are the read-only graph's full view's.
 */
export default function EditorGraph({ band = false }: { band?: boolean }) {
  // ** global state ** //
  const scope = useScope();
  // The toolbar has the run status
  const isToolbarShown = useIsToolbarShown();
  const openDashboardContextMenu = useDashboardContextMenu();
  const addNewEdge = useDagboardContext((s) => s.addEdge);
  const removeEdge = useDagboardContext((s) => s.removeEdge);
  const setWiresEditable = useDagboardContext((s) => s.setWiresEditable);
  const dashboardId = useDagboardContext((s) => s.dashboard.id);
  const org = useDagboardContext((s) => s.dashboard.org);
  const bucket = useDagboardContext((s) => s.dashboard.bucket);
  const dagboardNodes = useDagboardContext((s) => s.nodesById);
  const dagboardEdges = useDagboardContext((s) => s.edges);
  const valuesByNodeId = useDagboardContext((s) => s.valuesByNodeId);
  const nodeRunStates = useDagboardContext((s) => s.nodeRunStates);
  const readNodes = useDagboardContext((s) => s.readNodes);
  const inspect = useDagboardContext((s) => s.inspect);
  const inspected = useDagboardContext((s) => s.inspected);
  const functionErrors = useDashboardStore((state) => state.functionErrors);
  // The bricks' metadata, which tells a Link Brick's box from a Logic Brick's
  const { data: allFunctions } = useAllFunctions();
  const { data: runtimes = NO_RUNTIMES } = useRuntimes(
    listingOrg(scope),
    '*',
    '*'
  );
  // In the split, a node selected here highlights its panel in the dagboard, and the reverse
  const linking = useLinkedSelection((s) => s.linked) && band;
  const selectedInDagboard = useLinkedFrom('dagboard');
  const request = useShownInGraph((s) => s.request);
  const theme = useMantineTheme();
  const colorScheme = useComputedColorScheme();
  const reducedMotion = useReducedMotion();
  // The band offers the minimap only while it's expanded, and never in the split, which stays
  // uncluttered; studio's editor, in the dagboard's place, keeps it. It shows once the
  // viewer turns it on.
  const expanded = useGraphExpanded();
  const minimap = band ? expanded : true;
  const [minimapShown] = useMinimapShown();
  // The split's control, where the window has room for the split
  const expandable = useSplitOffered() && band;

  // ** local state ** //
  const view = useRef<GraphViewHandle>(null);
  const pane = useRef<HTMLDivElement>(null);
  const [paneSize, setPaneSize] = useState({ width: 0, height: 0 });
  // What the view measured of each box: its size and its handles
  const [measures, setMeasures] = useState(NO_MEASURES);
  // The boxes the layout placed stay clear of the taller ones above them
  const measuredHeight = useCallback(
    (nodeId: number) => measures.get(`${nodeId}`)?.height,
    [measures]
  );
  // Each dagboard's own layout, by its org, bucket and name; the workspace's own bucket's dagboards
  // read the one the browser kept by name alone
  const place = useMemo(
    () => ({ org, bucket, id: dashboardId }),
    [org, bucket, dashboardId]
  );
  const [stored, setStored, resetLayout] = useStoredLayout(
    place,
    dagboardNodes,
    dagboardEdges,
    measuredHeight,
    bucket === scope.privateBucket
  );
  // While a wire is drawn: the slots it can end at, and the kind of handle it started at
  const [slots, setSlots] = useState<MatchingSlots>({});
  const [connecting, setConnecting] = useState<ConnectionStart['type']>();
  // Locked, nothing drags, connects or deletes
  const [locked, setLocked] = useState(false);
  // Where a double-click opened the + menu
  const [pointer, setPointer] = useState<GraphPointer | null>(null);

  // ** local vars ** //
  const computeErrors = useMemo(
    () => computeErrorsOf(valuesByNodeId),
    [valuesByNodeId]
  );
  const builtBoxes = useMemo(() => {
    const failed = Object.keys(functionErrors).map((key) => parseInt(key));
    return Object.entries(stored).map(([nodeIdStr, node]) => {
      const nodeId = parseInt(nodeIdStr);
      const data = constructBoxData(
        nodeId,
        node,
        failed.includes(nodeId),
        computeErrors,
        nodeRunStates[nodeId],
        slots[nodeId] ?? NO_SLOTS,
        connecting,
        scope,
        false,
        false,
        allFunctions?.items,
        runtimes
      );
      const measure = measures.get(nodeIdStr);
      return {
        id: nodeIdStr,
        rect: {
          ...node.position,
          width: measure?.width ?? 0,
          height: measure?.height ?? 0,
        },
        color: kindColor(boxKindOf(data)),
        data,
      };
    });
  }, [
    stored,
    functionErrors,
    computeErrors,
    nodeRunStates,
    slots,
    connecting,
    scope,
    allFunctions,
    runtimes,
    measures,
  ]);
  const boxes = useStableBoxes(builtBoxes);
  const byId = useMemo(
    () => new Map(boxes.map((box) => [box.id, box])),
    [boxes]
  );
  // The view fits the boxes once it has measured them all
  const ready = boxes.every((box) => measures.has(box.id));
  // Each edge's wire, from its output's handle to its input's, once both are measured
  const wires = useMemo(
    () =>
      dagboardEdges.flatMap((edge): ViewWire[] => {
        const source = byId.get(`${edge.sourceNodeId}`);
        const target = byId.get(`${edge.targetNodeId}`);
        const output = measures
          .get(`${edge.sourceNodeId}`)
          ?.handles.find(
            ({ type, slot }) =>
              type === 'source' && slot === edge.sourceVariableName
          );
        const input = measures
          .get(`${edge.targetNodeId}`)
          ?.handles.find(
            ({ type, slot }) =>
              type === 'target' && slot === edge.targetVariableName
          );
        if (!source || !target || !output || !input) {
          return [];
        }
        return [
          {
            id: wireId(edge),
            source: source.id,
            target: target.id,
            from: { x: source.rect.x + output.x, y: source.rect.y + output.y },
            to: { x: target.rect.x + input.x, y: target.rect.y + input.y },
            state: wireStateOf(nodeRunStates[edge.sourceNodeId]),
            label: wireLabel(
              source.data.label,
              edge.sourceVariableName,
              target.data.label,
              edge.targetVariableName
            ),
          },
        ];
      }),
    [dagboardEdges, byId, measures, nodeRunStates]
  );
  const viewBoxes: ViewBox[] = boxes;
  const edgeOf = (wire: ViewWire) =>
    dagboardEdges.find((edge) => wireId(edge) === wire.id);

  // ** effects ** //
  // The graph shows every node, so it reads those the view's computes left out
  useEffect(() => {
    readNodes();
  }, [readNodes]);

  // The page's + adds a node in the middle of the graph in view, while the editor shows
  const middle = useCallback(() => {
    const rect = pane.current?.getBoundingClientRect();
    return (
      view.current?.screenToFlow({
        x: (rect?.left ?? 0) + (rect?.width ?? 0) / 2,
        y: (rect?.top ?? 0) + (rect?.height ?? 0) / 2,
      }) ?? { x: 0, y: 0 }
    );
  }, []);
  useEffect(() => keepGraphMiddle(dashboardId, middle), [dashboardId, middle]);

  // The run details of a wire offer to delete it while the editor shows, unlocked, for a tap or a
  // click where there's no key to press
  useEffect(() => {
    setWiresEditable(!locked);
    return () => setWiresEditable(false);
  }, [setWiresEditable, locked]);

  // The node of the panel selected in the dagboard scrolls into view, and the viewport moves no
  // more than that takes, with the same zoom
  const linkedNodeId = linking ? selectedInDagboard?.nodeId : undefined;
  const linkedCount = selectedInDagboard?.count;
  useEffect(() => {
    const box =
      linkedNodeId === undefined ? undefined : byId.get(`${linkedNodeId}`);
    if (!box || !measures.has(box.id) || !view.current) return;
    if (!paneSize.width || !paneSize.height) return;
    const viewport = view.current.getViewport();
    const next = panToShow(
      box.rect,
      viewport,
      paneSize.width,
      paneSize.height,
      LINKED_MARGIN
    );
    if (!sameViewport(next, viewport)) {
      view.current.setViewport(next, { duration: 200 });
    }
    // Only as a panel is selected, so the user can still move the graph
  }, [linkedNodeId, linkedCount]);

  // The error banner's Show in graph: once the boxes are measured, the view fits the failed
  // ones and their direct inputs, beside the run details where there's room, the first is selected,
  // in the split its panel too, and the failed ones pulse. The view fits again as their sizes or the
  // pane's change, until the user moves it or the graph closes. With reduced motion the view moves
  // at once.
  const sizes = [
    ...(request?.fit ?? []).map((id) => {
      const rect = byId.get(`${id}`)?.rect;
      return `${rect?.width}x${rect?.height}`;
    }),
    `${paneSize.width}x${paneSize.height}`,
  ].join(' ');
  useEffect(() => {
    if (!request || request.ended || !view.current || !ready) return;
    if (!paneSize.width || !paneSize.height || request.sizes === sizes) return;
    const fit = request.fit
      .map((id) => byId.get(`${id}`)?.rect)
      .filter((rect) => rect !== undefined);
    if (fit.length > 0) {
      // The run details' panel covers the pane's right, at the window's right
      const rect = pane.current?.getBoundingClientRect();
      const left =
        window.innerWidth - Math.min(INSPECT_PANEL_WIDTH, window.innerWidth);
      const covered =
        inspected !== null && rect
          ? Math.max(0, rect.right - Math.max(rect.left, left))
          : 0;
      const room = paneSize.width - covered;
      view.current.fitBounds(boundsOf(fit), {
        width: room >= SHOWN_MIN_ROOM ? room : paneSize.width,
        padding: 0.2,
        duration: reducedMotion || request.done ? 0 : 400,
      });
    }
    if (!request.done && linking) {
      selectLinked(request.selected, 'graph');
    }
    requestShown(request.count, sizes);
  }, [request, ready, paneSize, sizes]);
  useEffect(() => () => endShownFit({ fitted: true }), []);

  // ** handlers ** //
  // A box the user moved stays where they put it, so it's no longer the layout's
  const onBoxMove = (id: string, position: { x: number; y: number }) => {
    const nodeId = parseInt(id);
    setStored((prev) => ({
      ...prev,
      [nodeId]: {
        position,
        sourcePosition: prev[nodeId]!.sourcePosition,
        targetPosition: prev[nodeId]!.targetPosition,
      },
    }));
  };
  const onConnectStart = ({ box, slot, type }: ConnectionStart) => {
    setSlots(matchingSlots(dagboardNodes, parseInt(box), slot, type));
    setConnecting(type);
  };
  const onConnectEnd = () => {
    setSlots({});
    setConnecting(undefined);
  };
  const onConnect = (connection: ViewConnection) => {
    const edge: DagboardEdge = {
      sourceNodeId: parseInt(connection.source),
      sourceVariableName: connection.sourceHandle,
      targetNodeId: parseInt(connection.target),
      targetVariableName: connection.targetHandle,
    };
    const refusal = connectionRefusal(dagboardNodes, dagboardEdges, edge);
    if (refusal) {
      notifyWarning(refusal.title, refusal.message);
      return;
    }
    addNewEdge(edge);
  };

  return (
    <Box
      h="100%"
      w="100%"
      display="flex"
      style={{ flexDirection: 'column' }}
      onContextMenu={openDashboardContextMenu()}
      data-tour="dagboard-graph"
      data-graph-view="own"
    >
      {/* The read-only graph's legend, over the graph, as its boxes are the same */}
      <GraphLegend editing />
      <Box ref={pane} pos="relative" miw={0} mih={0} style={{ flex: '1 1 0' }}>
        <GraphView
          ref={view}
          boxes={viewBoxes}
          wires={wires}
          boxRole="group"
          renderBox={(id, props) => {
            const { data } = byId.get(id)!;
            return (
              <div {...props} aria-label={data.label}>
                <EditorBox
                  data={data}
                  connectable={!locked}
                  handle={boxHandle}
                />
              </div>
            );
          }}
          onMeasure={setMeasures}
          ready={ready}
          onBoxMove={locked ? undefined : onBoxMove}
          onConnect={locked ? undefined : onConnect}
          onConnectStart={onConnectStart}
          onConnectEnd={onConnectEnd}
          onWireDelete={
            locked
              ? undefined
              : (wire) => {
                  const edge = edgeOf(wire);
                  if (edge) {
                    removeEdge(edge);
                  }
                }
          }
          // A double-click on the empty graph opens the + menu there, for a node at that point
          onPaneDoubleClick={({ client, flow }) => {
            const rect = pane.current?.getBoundingClientRect();
            setPointer({
              left: client.x - (rect?.left ?? 0),
              top: client.y - (rect?.top ?? 0),
              position: flow,
            });
          }}
          // A box or a wire shows its run details, and in the split a box selects its
          // panel too. A click ends Show in graph's selection.
          onBoxClick={(id) => {
            const nodeId = parseInt(id);
            clearShownSelection();
            inspect({ nodeId });
            if (linking) {
              selectLinked(nodeId, 'graph');
            }
          }}
          onWireClick={(wire) => {
            const edge = edgeOf(wire);
            inspect({
              sourceNodeId: parseInt(wire.source),
              targetNodeId: parseInt(wire.target),
              ...(edge && {
                edge: {
                  sourceVariableName: edge.sourceVariableName,
                  targetVariableName: edge.targetVariableName,
                },
              }),
            });
          }}
          onPaneClick={() => {
            clearShownSelection();
            if (linking) {
              clearLinked();
            }
          }}
          // A move of the user's, not the view's own, ends Show in graph's fitting
          onMoveStart={() => endShownFit()}
          onResize={setPaneSize}
          // Show in graph fits its own boxes as the pane resizes
          refitOnResize={!request || !!request.ended}
          lineColor={
            (colorScheme == 'dark' && theme.colors.gray[9]) ||
            theme.colors.gray[1]
          }
          minimap={minimap}
          controls={[
            {
              label: t('Reset graph layout'),
              title: t('Reset layout'),
              icon: 'tabler:layout-distribute-horizontal',
              'data-tour': 'graph-view-reset-layout',
              onClick: resetLayout,
            },
            {
              label: t('Lock the graph'),
              title: locked ? t('Unlock the graph') : t('Lock the graph'),
              icon: locked ? 'tabler:lock' : 'tabler:lock-open',
              pressed: locked,
              'data-tour': 'graph-view-lock',
              onClick: () => setLocked(!locked),
            },
          ]}
        >
          {!isToolbarShown && (
            <Panel position="top-left">
              <RunIndicator standalone />
            </Panel>
          )}
          {expandable && (
            <Panel position="top-right">
              <GraphExpandButton />
            </Panel>
          )}
        </GraphView>
        <GraphAddAtPointer at={pointer} onClose={() => setPointer(null)} />
        {/* The page's +, here while the graph shows without the dagboard */}
        <CanvasAdd on="graph" aboveMinimap={minimap && minimapShown} />
      </Box>
      {/* The band has the dagboard below it, whose panel this is */}
      {!band && <InspectPanel />}
    </Box>
  );
}
