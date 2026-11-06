import { t } from '@microquant/model/core/i18n/locale';
import type { RuntimeDescriptor } from '@microquant/api-core';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Group,
  useComputedColorScheme,
  useMantineTheme,
} from '@mantine/core';
import { useReducedMotion } from '@mantine/hooks';

import { listingOrg } from '../../../core/tenant/scope.ts';
import { useScope } from '../../../core/tenant/TenantProvider.tsx';
import InspectPanel, {
  INSPECT_PANEL_WIDTH,
} from '../../components/run/InspectPanel.tsx';
import RunIndicator from '../../components/run/RunIndicator.tsx';
import useRuntimes from '../../../functions/hooks/useRuntimes.ts';
import useAllFunctions from '../../hooks/useAllFunctions.ts';
import useDashboardContextMenu from '../../hooks/useDashboardContextMenu.tsx';
import useDashboardStore from '../../hooks/useDashboardStore.ts';
import { useDagboardContext } from '../../providers/DagboardProvider/DagboardProvider.tsx';
import { useIsToolbarShown } from '../../toolbar/useIsToolbarShown.ts';
import { GraphExpandButton } from '../GraphExpand.tsx';
import GraphLegend, { GraphKindLegend, useKindLegend } from '../GraphLegend.tsx';
import {
  computeErrorsOf,
  constructBoxData,
  graphEdges,
  runtimePositions,
} from '../graph-model.ts';
import { useStableBoxes } from '../stable-boxes.ts';
import {
  clearLinked,
  selectLinked,
  useLinkedFrom,
  useLinkedSelection,
} from '../linked-selection.ts';
import { runtimeBoxSize, slotRowMiddle } from '../runtime-box.ts';
import RuntimeBox, {
  boxKindOf,
  handleStyle,
  kindColor,
  type HandlePlace,
} from '../RuntimeBox.tsx';
import {
  clearShownSelection,
  endShownFit,
  requestShown,
  useShownInGraph,
} from '../show-in-graph.ts';
import { useGraphExpanded, useSplitOffered } from '../useDagboardView.ts';
import { boundsOf, panToShow, sameViewport } from './geometry.ts';
import GraphView, {
  Panel,
  type GraphViewHandle,
  type ViewBox,
  type ViewWire,
} from './GraphView.tsx';
import { HANDLE_SIZE, sourceAnchor, targetAnchor, wireLabel } from './wires.ts';

// The catalogue's runtimes until they load, the same each time
const NO_RUNTIMES: RuntimeDescriptor[] = [];

// How far from the graph's edge a node scrolled into view is
const LINKED_MARGIN = 16;
// The least room beside the run details that Show in graph fits the view in, else it fits the pane
const SHOWN_MIN_ROOM = 320;

/** A box's handle: a dot on its edge, which its wires meet */
function boxHandle({ type, slot, top }: HandlePlace) {
  return (
    <div
      aria-hidden
      data-handle-type={type}
      data-handle-slot={slot}
      style={{
        ...handleStyle,
        position: 'absolute',
        top,
        [type === 'target' ? 'left' : 'right']: -HANDLE_SIZE / 2,
        transform: 'translateY(-50%)',
        borderRadius: '50%',
        pointerEvents: 'none',
      }}
    />
  );
}

/**
 * The read-only graph on our own view, DashboardGraph's `readOnly`: the boxes,
 * laid out by `runtimePositions`, with their wires and run states, legend, run details, linked
 * selection and Show in graph, and the view's pan, zoom, fit, minimap and keys.
 */
export default function RuntimeGraph({
  compact = false,
  band = false,
}: {
  readOnly?: boolean;
  compact?: boolean;
  band?: boolean;
}) {
  // Anew for each view, so it fits the graph again: the boxes change size
  return (
    <RuntimeGraphContent
      key={compact ? 'compact' : 'slots'}
      compact={compact}
      band={band}
    />
  );
}

function RuntimeGraphContent({
  compact,
  band,
}: {
  compact: boolean;
  band: boolean;
}) {
  // ** global state ** //
  const scope = useScope();
  // The toolbar has the run status
  const isToolbarShown = useIsToolbarShown();
  const openDashboardContextMenu = useDashboardContextMenu();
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
  // The band offers the minimap only while it's expanded, and never in the split, and it
  // shows once the viewer turns it on
  const expanded = useGraphExpanded();
  const minimap = band && expanded;
  // The compact graph's colours, which its control in the zoom bar hides or shows again
  const [kindsShown, setKindsShown] = useKindLegend();
  // The split's control, where the window has room for the split
  const expandable = useSplitOffered() && band;

  // ** local state ** //
  const view = useRef<GraphViewHandle>(null);
  const pane = useRef<HTMLDivElement>(null);
  const [paneSize, setPaneSize] = useState({ width: 0, height: 0 });

  // ** local vars ** //
  const computeErrors = useMemo(
    () => computeErrorsOf(valuesByNodeId),
    [valuesByNodeId]
  );
  const builtBoxes = useMemo(() => {
    const sizeOf = (nodeId: number) =>
      runtimeBoxSize(dagboardNodes[nodeId]!, compact);
    const positions = runtimePositions(dagboardNodes, dagboardEdges, (node) =>
      runtimeBoxSize(node, compact)
    );
    const failed = Object.keys(functionErrors).map((key) => parseInt(key));
    return Object.entries(dagboardNodes).map(([nodeIdStr, node]) => {
      const nodeId = parseInt(nodeIdStr);
      const data = constructBoxData(
        nodeId,
        node,
        failed.includes(nodeId),
        computeErrors,
        nodeRunStates[nodeId],
        { inputs: [], outputs: [] },
        undefined,
        scope,
        true,
        compact,
        allFunctions?.items,
        runtimes
      );
      return {
        id: nodeIdStr,
        rect: { ...positions[nodeId]!, ...sizeOf(nodeId) },
        color: kindColor(boxKindOf(data)),
        data,
      };
    });
  }, [
    dagboardNodes,
    dagboardEdges,
    functionErrors,
    computeErrors,
    nodeRunStates,
    scope,
    compact,
    allFunctions,
    runtimes,
  ]);
  const boxes = useStableBoxes(builtBoxes);
  const byId = useMemo(
    () => new Map(boxes.map((box) => [box.id, box])),
    [boxes]
  );
  const edges = useMemo(
    () => graphEdges(dagboardEdges, compact, nodeRunStates),
    [dagboardEdges, compact, nodeRunStates]
  );
  // Each edge's wire, from its output's row to its input's, or compact, box to box
  const wires = useMemo(
    () =>
      edges.flatMap(
        (edge): ViewWire[] => {
          const source = byId.get(edge.source);
          const target = byId.get(edge.target);
          if (!source || !target) {
            return [];
          }
          const top = (
            box: (typeof boxes)[number],
            slots: { name: string }[],
            slot: string | null | undefined
          ) => {
            if (compact) {
              return box.rect.height / 2;
            }
            const index = slots.findIndex(({ name }) => name === slot);
            return index < 0 ? undefined : slotRowMiddle(index);
          };
          const from = top(source, source.data.node.outputs, edge.sourceHandle);
          const to = top(target, target.data.node.inputs, edge.targetHandle);
          if (from === undefined || to === undefined) {
            return [];
          }
          return [
            {
              id: edge.id,
              source: edge.source,
              target: edge.target,
              from: sourceAnchor(source.rect, from),
              to: targetAnchor(target.rect, to),
              state: edge.state,
              label: wireLabel(
                source.data.label,
                compact ? undefined : edge.sourceHandle,
                target.data.label,
                compact ? undefined : edge.targetHandle
              ),
            },
          ];
        }
      ),
    [edges, compact, byId]
  );
  const viewBoxes: ViewBox[] = boxes;

  // ** effects ** //
  // The graph shows every node, so it reads those the view's computes left out
  useEffect(() => {
    readNodes();
  }, [readNodes]);

  // The node of the panel selected in the dagboard scrolls into view, and the viewport moves no
  // more than that takes, with the same zoom
  const linkedNodeId = linking ? selectedInDagboard?.nodeId : undefined;
  const linkedCount = selectedInDagboard?.count;
  useEffect(() => {
    const box = linkedNodeId === undefined ? undefined : byId.get(`${linkedNodeId}`);
    if (!box || !view.current || !paneSize.width || !paneSize.height) return;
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

  // The error banner's Show in graph: the view fits the failed boxes and their direct
  // inputs, beside the run details where there's room, the first is selected, in the split its
  // panel too, and the failed ones pulse. The view fits again as the pane's size changes, until the
  // user moves it or the graph closes. With reduced motion the view moves at once.
  const sizes = [
    ...(request?.fit ?? []).map((id) => {
      const rect = byId.get(`${id}`)?.rect;
      return `${rect?.width}x${rect?.height}`;
    }),
    `${paneSize.width}x${paneSize.height}`,
  ].join(' ');
  useEffect(() => {
    if (!request || request.ended || !view.current) return;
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
  }, [request, paneSize, sizes]);
  useEffect(() => () => endShownFit({ fitted: true }), []);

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
      {/* Over the graph, so that it covers no box */}
      <GraphLegend compact={compact} />
      <Box ref={pane} pos="relative" miw={0} mih={0} style={{ flex: '1 1 0' }}>
        <GraphView
          ref={view}
          boxes={viewBoxes}
          wires={wires}
          renderBox={(id, props) => (
            <RuntimeBox
              data={byId.get(id)!.data}
              handle={boxHandle}
              {...props}
            />
          )}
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
            const edge = edges.find(({ id }) => id === wire.id);
            inspect({
              sourceNodeId: parseInt(wire.source),
              targetNodeId: parseInt(wire.target),
              ...(edge?.sourceHandle != null &&
                edge.targetHandle != null && {
                  edge: {
                    sourceVariableName: edge.sourceHandle,
                    targetVariableName: edge.targetHandle,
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
          controls={
            compact
              ? [
                  {
                    label: t('Box colors'),
                    title: kindsShown
                      ? t('Hide the box colors')
                      : t('Show the box colors'),
                    icon: 'tabler:palette',
                    pressed: kindsShown,
                    'data-tour': 'dagboard-graph-kinds-toggle',
                    onClick: () => setKindsShown(!kindsShown),
                  },
                ]
              : undefined
          }
        >
          {!isToolbarShown && (
            <Panel position="top-left">
              <RunIndicator standalone />
            </Panel>
          )}
          {/* The compact graph's colours, then the split's control */}
          {(compact || expandable) && (
            <Panel position="top-right">
              <Group gap="xs" wrap="nowrap" align="flex-start">
                {compact && (
                  <GraphKindLegend
                    link={boxes.some((box) => boxKindOf(box.data) === 'link')}
                  />
                )}
                {expandable && <GraphExpandButton />}
              </Group>
            </Panel>
          )}
        </GraphView>
      </Box>
      {/* The band has the dagboard below it, whose panel this is */}
      {!band && <InspectPanel />}
    </Box>
  );
}
