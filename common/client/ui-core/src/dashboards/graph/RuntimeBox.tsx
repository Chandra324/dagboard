// The read-only graph's box, which our own graph view gives its handles.
import { t } from '@microquant/model/core/i18n/locale';
import {
  Fragment,
  memo,
  type ComponentPropsWithoutRef,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { Badge, Box, Group, Text, Tooltip } from '@mantine/core';
import type { NamedVariable } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import CustomIcon from '@microquant/ui-kit/core/custom/CustomIcon.tsx';
import type { BrickIconKind } from '@microquant/ui-kit/core/icons/brick-icons.ts';
import {
  DAGBOARD_FUNCTION_ICON,
  INFO_ICON,
} from '@microquant/ui-kit/core/utils/constants.ts';

import { brickNameOf } from '../../functions/utils/fn-utils.ts';
import { RUN_STATE_LABELS } from '../components/run/run-utils.ts';
import { AMBER_LIGHT, RunningDot } from '../components/run/RunningMark.tsx';
import useWidgetContextMenu from '../hooks/useWidgetContextMenu.tsx';
import type { NodeRunState } from '../providers/DagboardProvider/utils/runProgress.ts';
import { UNKNOWN_WIDGET_ICON } from '../widgets/UnknownWidget.tsx';
import { useWidgetRegistry } from '../widgets/widgetRegistry.ts';
import type { BoxData, NodeType } from './graph-model.ts';
import { LINKED_OUTLINE, useIsLinked } from './linked-selection.ts';
import {
  BOX_HEAD,
  KIND_TINT,
  KIND_TINT_VARIABLE,
  runtimeBoxSize,
  SLOT_ROW,
  slotRowMiddle,
  SLOTS_PAD,
} from './runtime-box.ts';
import { useIsShownSelected } from './show-in-graph.ts';
import { ShownPulse } from './ShownPulse.tsx';

/**
 * A box's kind, as its colour and the legend tell them apart: its node's type, with a Link Brick
 * apart from the Logic Bricks
 */
export type BoxKind = NodeType | 'link';

/** A box's kind: a Link Brick's, from its brick's kind, or its node's type */
export function boxKindOf({
  nodeType,
  brickKind,
}: Pick<BoxData, 'nodeType' | 'brickKind'>): BoxKind {
  return nodeType === 'function' && brickKind === 'link' ? 'link' : nodeType;
}

/** What the legend and a box's label call each kind of box */
export const KIND_LABELS: Record<BoxKind, string> = {
  get inputWidget() {
    return t('Input');
  },
  function: 'Logic Brick',
  link: 'Link Brick',
  get vizWidget() {
    return t('Chart');
  },
};

/**
 * Each kind's brick, whose icon's colour its box has: Input's orange, Logic's green, Link's violet
 * and Viz's blue
 */
export const KIND_BRICKS: Record<BoxKind, BrickIconKind> = {
  inputWidget: 'input',
  function: 'logic',
  link: 'link',
  vizWidget: 'viz',
};

/**
 * A kind's colour, its brick icon's, as the theme sets it in each scheme (BRICK_COLORS in ui-kit),
 * else the text colour, as the icon has it
 */
export function kindColor(kind: BoxKind): string {
  return `var(--mq-${KIND_BRICKS[kind]}-brick-color, currentColor)`;
}

/**
 * A compact box's background for its kind: its brick icon's colour, mixed into the page's
 * at the scheme's share (KIND_TINT), which the label reads on in both schemes
 */
export function kindTint(kind: BoxKind): string {
  return `color-mix(in srgb, ${kindColor(kind)} var(${KIND_TINT_VARIABLE}, ${KIND_TINT.light}), var(--mantine-color-body))`;
}

/**
 * A box's border for its state in the last run: done teal, running amber, queued dashed, as
 * dagboard.ai's canvas draws them, failed red and cancelled dashed amber. Before any run, the
 * page's border.
 */
export function runStateBorder(state: NodeRunState | undefined): string {
  switch (state) {
    case 'done':
      return '1px solid var(--mantine-primary-color-3)';
    case 'running':
      return '1.5px solid var(--mantine-color-orange-5)';
    case 'queued':
      return '1px dashed var(--mantine-color-gray-5)';
    case 'failed':
      return '1.5px solid var(--mantine-color-red-5)';
    case 'cancelled':
      return '1px dashed var(--mantine-color-orange-5)';
    case undefined:
      return '1px solid var(--mantine-color-default-border)';
  }
}

/** A box's tint for its state, over the page's colour: done teal, running amber and failed red */
export function runStateTint(state: NodeRunState | undefined): string {
  switch (state) {
    case 'done':
      return 'var(--mantine-primary-color-light)';
    case 'running':
      return AMBER_LIGHT;
    case 'failed':
      return 'var(--mantine-color-red-light)';
    default:
      return 'transparent';
  }
}

const BOX_RADIUS = 10;
/** A compact box's corners, the same for every kind, since its colour tells the kinds apart */
const CHIP_RADIUS = 8;

/** A box's handle: a gray dot on its edge, which the wires meet */
export const handleStyle: CSSProperties = {
  width: 8,
  height: 8,
  minWidth: 0,
  minHeight: 0,
  background: 'var(--mantine-color-gray-5)',
  border: 'none',
};

/** Where a box's handle goes: on its left for an input, or its right for an output */
export interface HandlePlace {
  type: 'target' | 'source';
  /** The slot's name, in the full view; compact, one handle on each side has none */
  slot?: string;
  /** Its middle, from the box's top: level with its slot's row, or compact, the box's middle */
  top: number;
}

interface RuntimeBoxProps
  extends Omit<ComponentPropsWithoutRef<'div'>, 'children'> {
  data: BoxData;
  /** Draws a handle */
  handle: (place: HandlePlace) => ReactNode;
  /** The editor's controls at the end of the full view's head, such as its edit button */
  controls?: ReactNode;
}

/**
 * A box of the read-only graph, on our own view. Compact, a block of
 * its kind's colour with its name in it, without the node's number, an icon or the line under it,
 * bordered by its state in the last run, with one handle on each side that has slots, and its name,
 * its line and any note in its tooltip. In the full view, as dagboard.ai's canvas draws it:
 * a box with its kind's icon, its name and a line under it, then its slots, inputs on the left and
 * outputs on the right, each with its handle, tinted and bordered by its state, with a dot while it
 * runs, and an input as a pill. A brick's box has its language's badge, such as R's, where the app
 * runs more than one, and compact, in its tooltip, and its accessible description names it.
 * It's the size `runtimeBoxSize` gives, which the layout places. The graph draws its handles, where
 * `handle` says, and the rest of `props` goes on its box. The editor's box is this one, in the full
 * view, with its `controls` in the head and handles that connect, so that the graph looks the same
 * in view and edit mode.
 */
function RuntimeBox({ data, handle, controls, ...props }: RuntimeBoxProps) {
  // ** global state ** //
  const widgets = useWidgetRegistry();
  const openWidgetContextMenu = useWidgetContextMenu({
    node: data.node,
    nodeId: data.nodeId,
  });
  // Its panel is selected in the split's dagboard, or it is
  const linked = useIsLinked(data.nodeId);
  // Or the error banner's Show in graph selected it
  const shown = useIsShownSelected(data.nodeId);

  // ** local vars ** //
  const { node, nodeType, compact, highlight, runState, language } = data;
  const size = runtimeBoxSize(node, compact);
  const boxKind = boxKindOf(data);
  const kind = KIND_LABELS[boxKind];
  const icon =
    node.type === 'function'
      ? DAGBOARD_FUNCTION_ICON
      : (widgets.get(
          node.type === 'inpWidget' ? 'input' : 'visualization',
          node.subType
        )?.config.icon ?? UNKNOWN_WIDGET_ICON);
  const { name, line } = boxText(data);
  const state = runState ? RUN_STATE_LABELS[runState] : undefined;
  const isInput = nodeType === 'inputWidget';
  // A compute error's colour wins over the state's
  const border = highlight?.color
    ? `1.5px solid var(--mantine-color-${highlight.color}-6)`
    : runStateBorder(runState);
  // Compact, the kind's colour, and the state on the border alone
  const tint = compact ? kindTint(boxKind) : runStateTint(runState);
  const mark = highlight && (
    <Tooltip multiline label={highlight.msg} withArrow maw={400}>
      <CustomIcon
        icon={highlight.icon || INFO_ICON}
        color={
          highlight.color
            ? `var(--mantine-color-${highlight.color}-6)`
            : highlight.iconColor
        }
        size="sm"
        style={{ pointerEvents: 'all', flexShrink: 0 }}
      />
    </Tooltip>
  );
  const dimmed = runState === 'queued' || runState === 'cancelled';

  const box = (
    <Box
      data-tour="graph-node"
      data-kind={nodeType}
      data-run-state={runState}
      data-linked={linked || undefined}
      data-shown={shown || undefined}
      aria-label={[name, kind, state].filter(Boolean).join(', ')}
      aria-description={language && `in ${language}`}
      title={
        compact ? undefined : [name, line, state].filter(Boolean).join(' · ')
      }
      onContextMenu={openWidgetContextMenu()}
      {...props}
      style={{
        position: 'relative',
        boxSizing: 'border-box',
        width: size.width,
        height: size.height,
        border,
        borderRadius: compact
          ? CHIP_RADIUS
          : isInput
            ? BOX_HEAD / 2
            : BOX_RADIUS,
        backgroundColor: 'var(--mantine-color-body)',
        backgroundImage: `linear-gradient(${tint}, ${tint})`,
        ...((linked || shown) && LINKED_OUTLINE),
        ...props.style,
      }}
    >
      <ShownPulse nodeId={data.nodeId} />
      {compact ? (
        <Group wrap="nowrap" h="100%" px={10}>
          <Text
            ff="monospace"
            fz={12.5}
            lh={1}
            truncate="end"
            style={{ flex: '1 1 auto', minWidth: 0 }}
          >
            {name}
          </Text>
        </Group>
      ) : (
        <Group gap={8} wrap="nowrap" h={BOX_HEAD - 3} px={isInput ? 16 : 12}>
          {runState === 'running' ? (
            <RunningDot />
          ) : (
            // In its kind's colour, as its brick's icon
            <CustomIcon icon={icon} size="sm" color={kindColor(boxKind)} />
          )}
          <Box miw={0} style={{ flex: '1 1 auto' }}>
            <Text
              size="sm"
              fw={600}
              lh={1.3}
              truncate="end"
              c={dimmed ? 'dimmed' : undefined}
            >
              {name}
            </Text>
            <Text size="xs" c="dimmed" lh={1.3} truncate="end">
              {line}
            </Text>
          </Box>
          {language !== undefined && (
            // Its brick's language, where the app runs more than one
            <Badge
              size="xs"
              variant="light"
              color="gray"
              data-testid="brick-language"
              style={{ flexShrink: 0 }}
            >
              {language}
            </Badge>
          )}
          {mark}
          {controls}
        </Group>
      )}
      {compact ? (
        <>
          {node.inputs.length > 0 &&
            handle({ type: 'target', top: size.height / 2 })}
          {node.outputs.length > 0 &&
            handle({ type: 'source', top: size.height / 2 })}
        </>
      ) : (
        <>
          <Slots inputs={node.inputs} outputs={node.outputs} />
          {/* At the box's edges, level with their rows */}
          {node.inputs.map((slot, index) => (
            <Fragment key={`in-${slot.name}`}>
              {handle({
                type: 'target',
                slot: slot.name,
                top: slotRowMiddle(index),
              })}
            </Fragment>
          ))}
          {node.outputs.map((slot, index) => (
            <Fragment key={`out-${slot.name}`}>
              {handle({
                type: 'source',
                slot: slot.name,
                top: slotRowMiddle(index),
              })}
            </Fragment>
          ))}
        </>
      )}
    </Box>
  );
  // Compact, its name, its line and its mark's message show on hover
  return compact ? (
    <Tooltip
      label={
        <BoxTooltip
          name={name}
          line={language ? `${line} · ${language}` : line}
          note={highlight?.msg}
        />
      }
      multiline
      maw={320}
      openDelay={300}
      withArrow
    >
      {box}
    </Tooltip>
  ) : (
    box
  );
}

/**
 * A compact box's tooltip: its full name, the line under it, and what the full view's mark
 * says, as an error or a private brick
 */
function BoxTooltip({
  name,
  line,
  note,
}: {
  name: string;
  line: string;
  note?: string;
}) {
  return (
    <>
      <Text
        size="xs"
        fw={600}
        ff="monospace"
        style={{ wordBreak: 'break-all' }}
      >
        {name}
      </Text>
      <Text size="xs">{line}</Text>
      {note && <Text size="xs">{note}</Text>}
    </>
  );
}

/** The full view's slots, under the head: a row each, inputs on the left and outputs on the right */
function Slots({
  inputs,
  outputs,
}: {
  inputs: NamedVariable[];
  outputs: NamedVariable[];
}) {
  if (inputs.length === 0 && outputs.length === 0) {
    return null;
  }
  return (
    <Box
      style={{
        position: 'absolute',
        top: BOX_HEAD,
        left: 0,
        right: 0,
        padding: `${SLOTS_PAD}px 12px`,
        display: 'flex',
        justifyContent: 'space-between',
        gap: 8,
        borderTop: '1px solid var(--mantine-color-default-border)',
      }}
      data-tour="graph-node-slots"
    >
      <SlotColumn slots={inputs} side="input" />
      <SlotColumn slots={outputs} side="output" />
    </Box>
  );
}

function SlotColumn({
  slots,
  side,
}: {
  slots: NamedVariable[];
  side: 'input' | 'output';
}) {
  const isInput = side === 'input';
  // An unnamed slot's name, its side's
  const sideName = isInput ? t('input') : t('output');
  return (
    <Box
      miw={0}
      style={{ flex: '1 1 0', textAlign: isInput ? 'left' : 'right' }}
    >
      {slots.map((slot) => (
        <Text
          key={slot.name}
          size="xs"
          h={SLOT_ROW}
          lh={`${SLOT_ROW}px`}
          truncate="end"
          title={t('{name}: {container} of {type}', { name: slot.name || sideName, container: slot.container, type: slot.type })}
          c={slot.name ? undefined : 'dimmed'}
        >
          {(slot.name || sideName) +
            (isInput && slot.defaultValue == undefined ? '*' : '')}
        </Text>
      ))}
    </Box>
  );
}

/**
 * A box's name and the line under it: a brick's function and its module, without the org, and a
 * widget's label and its kind, as "Text Input". What has no line has its kind's label there.
 */
function boxText({
  node,
  nodeType,
  subtype,
}: Pick<BoxData, 'node' | 'nodeType' | 'subtype'>): {
  name: string;
  line: string;
} {
  if (node.type === 'function') {
    const { name, module } = brickNameOf(node.functionId);
    return { name, line: module || KIND_LABELS[nodeType] };
  }
  return node.label
    ? { name: node.label, line: subtype }
    : { name: subtype, line: KIND_LABELS[nodeType] };
}

export default memo(RuntimeBox);
