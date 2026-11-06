// The first-app tutorial's popover, which its offer, its steps and its end each show in.
// A tooltip whose control is in a dialog, such as the brick picker, shows beside the dialog where
// there's room, and else over it, covering as little of its fields as it can, and while a dialog is
// open, a control outside it doesn't count as on screen. A tooltip is a dialog that doesn't take
// the focus, whose buttons Tab goes round once it has it.
import { Group, Paper, Portal, Stack, Text } from '@mantine/core';
import { useId, useRef, type CSSProperties, type ReactNode } from 'react';

import { BESIDE_THE_PAGE } from '../../../core/tips/anchors.ts';
import { TIP_WIDTH, type Box as Area } from '../../../core/tips/placement.ts';
import {
  DIALOG_CONTROLS,
  OVER_DIALOG_Z_INDEX,
  TIP_Z_INDEX,
  useAnchorRect,
  useBesideDialog,
  usePlacement,
} from '../../../core/tips/useTipPlacement.ts';
import { Ring } from './Ring.tsx';
import { useOptionRect } from './useOptionRect.ts';
import { usePopoverFocus } from './usePopoverFocus.ts';

// What a tooltip covers as little of as it can, besides the results and the drawers: a menu that's
// open, such as the +'s, and the fields and buttons of a dialog that's open
const AVOIDED = ['[role="menu"]', DIALOG_CONTROLS].join(', ');
const avoided = (): Area[] =>
  [...document.querySelectorAll<HTMLElement>(AVOIDED)].map((element) =>
    element.getBoundingClientRect()
  );

// Without an anchor: at the middle of the page's foot
const AT_THE_FOOT: CSSProperties = {
  left: '50%',
  bottom: 24,
  width: TIP_WIDTH,
  transform: 'translateX(-50%)',
};

interface GuidePopoverProps {
  kind: 'offer' | 'step' | 'end';
  step?: string;
  /**
   * The `data-tour` of the control it's beside: without it, at the middle of the page's foot, clear
   * of the notifications at its right, such as the first save's
   */
  anchor?: string;
  /** What the option to pick in an open list has in its name, which a ring shows too */
  option?: string;
  heading?: string;
  title: string;
  text: string;
  extra?: ReactNode;
  actions: ReactNode;
}

/**
 * The tutorial's popover, as a first-use tip's: beside its anchor, which a ring shows, where
 * it covers the least of the page, and over a dialog that its anchor is in, beside the dialog where
 * there's room.
 */
export function GuidePopover({
  kind,
  step,
  anchor,
  option,
  heading,
  title,
  text,
  extra,
  actions,
}: GuidePopoverProps) {
  // ** global state ** //
  const rect = useAnchorRect(anchor ?? '');
  const optionRect = useOptionRect(option);

  // ** local state ** //
  const popover = useRef<HTMLDivElement>(null);
  const placement = usePlacement(
    anchor === undefined ? undefined : rect,
    popover,
    avoided
  );
  const { inDialog, beside } = useBesideDialog(anchor, rect, popover);
  const titleId = useId();
  const textId = useId();
  const { onClickCapture, onKeyDown } = usePopoverFocus(popover);

  // ** local vars ** //
  const zIndex = inDialog ? OVER_DIALOG_Z_INDEX : TIP_Z_INDEX;
  const position: CSSProperties =
    anchor === undefined
      ? AT_THE_FOOT
      : (beside ?? placement ?? { visibility: 'hidden' });

  if (anchor !== undefined && !rect) {
    return null;
  }
  return (
    <Portal>
      {anchor !== undefined && rect && (
        <Ring of="anchor" rect={rect} gap={4} zIndex={zIndex} />
      )}
      {/* Inside the option, over the list, which is above the dialog */}
      {optionRect && (
        <Ring
          of="option"
          rect={optionRect}
          gap={0}
          zIndex="var(--mantine-z-index-max)"
        />
      )}
      <Paper
        ref={popover}
        role="dialog"
        {...{ [BESIDE_THE_PAGE]: true }}
        aria-labelledby={titleId}
        aria-describedby={textId}
        tabIndex={-1}
        onClickCapture={onClickCapture}
        onKeyDown={onKeyDown}
        data-first-app={kind}
        data-first-app-step={step}
        withBorder
        shadow="md"
        p="md"
        style={{
          position: 'fixed',
          zIndex,
          maxWidth: 'calc(100vw - 32px)',
          ...position,
        }}
      >
        <Stack gap={4}>
          {heading && (
            <Text size="xs" c="dimmed">
              {heading}
            </Text>
          )}
          <Text fw={500} id={titleId}>
            {title}
          </Text>
          <Text size="sm" c="dimmed" id={textId}>
            {text}
          </Text>
        </Stack>
        {extra}
        {/* Its buttons wrap where it's narrow, as beside the brick editor */}
        <Group justify="space-between" gap="xs" mt="md">
          {actions}
        </Group>
      </Paper>
    </Portal>
  );
}
