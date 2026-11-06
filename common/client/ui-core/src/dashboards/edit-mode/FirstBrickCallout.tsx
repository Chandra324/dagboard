import { t } from '@microquant/model/core/i18n/locale';
import {
  memo,
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { Box, CloseButton, Group, Paper, Portal, Text } from '@mantine/core';
import { NEW_PAGE_ID } from '@microquant/ui-kit/core/utils/constants.ts';
import { tNodes } from '@microquant/ui-kit/core/i18n/useT.ts';
import { create } from 'zustand';

import type { Placement } from '../../core/tips/placement.ts';
import { useFirstAppShows } from '../../core/tips/useFirstAppStore.ts';
import {
  POLL_MS,
  TIP_Z_INDEX,
  useAnchorRect,
  usePlacement,
} from '../../core/tips/useTipPlacement.ts';
import { useDagboardContext } from '../providers/DagboardProvider/DagboardProvider.tsx';

// Where the dagboards whose callout closed are kept in the browser: a saved one's only, as a new
// dagboard is a new one each time it opens
const KEPT = 'dagboard-first-brick-closed';

const kept = (): string[] => {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(KEPT) ?? '[]');
    return Array.isArray(ids) ? ids : [];
  } catch {
    return [];
  }
};

interface FirstBrickState {
  /** The dagboards whose callout closed, which it doesn't show on again */
  closed: string[];
  close: (dashboardId: string) => void;
  /** Shows it again on the dagboard, as on the next new one */
  forget: (dashboardId: string) => void;
}

export const useFirstBrickStore = create<FirstBrickState>((set) => ({
  closed: kept(),
  close: (dashboardId) =>
    set(({ closed }) => {
      if (closed.includes(dashboardId)) return {};
      if (dashboardId !== NEW_PAGE_ID) {
        try {
          localStorage.setItem(KEPT, JSON.stringify([...kept(), dashboardId]));
        } catch {
          // kept in this tab only
        }
      }
      return { closed: [...closed, dashboardId] };
    }),
  forget: (dashboardId) =>
    set(({ closed }) => ({
      closed: closed.filter((id) => id !== dashboardId),
    })),
}));

/**
 * Whether the callout shows on the page's +, while it's `shown`: while the dagboard is
 * empty, until the + menu opens, the user dismisses it, or the dagboard has a node, however it's
 * added, after which it doesn't show on that dagboard again. It waits while the first-app tutorial
 * shows, which it would repeat.
 */
export function useFirstBrickCallout(shown: boolean): {
  open: boolean;
  close: () => void;
} {
  // ** global state ** //
  const dashboardId = useDagboardContext((s) => s.dashboard.id);
  const empty = useDagboardContext(
    (s) => Object.keys(s.nodesById).length === 0
  );
  const closed = useFirstBrickStore((s) => s.closed.includes(dashboardId));
  const closeOn = useFirstBrickStore((s) => s.close);
  const guided = useFirstAppShows();

  // ** local state ** //
  const opened = useRef(false);

  // ** local vars ** //
  const open = shown && empty && !closed && !guided;

  // ** effects ** //
  useEffect(() => {
    if (open) {
      opened.current = true;
    } else if (!empty && opened.current) {
      closeOn(dashboardId);
    }
  }, [open, empty, closeOn, dashboardId]);

  // ** handlers ** //
  const close = useCallback(() => closeOn(dashboardId), [closeOn, dashboardId]);

  return { open, close };
}

// The arrow's size, and how far it stays from the callout's corners
const ARROW = 10;
const ARROW_CORNER = 16;
const LINE = '1px solid var(--paper-border-color)';

/**
 * The callout beside an empty dagboard's one + while Edit is on, which says what it adds
 * first, with an arrow at it, and its ×. It goes where a first-use tip would, so it covers
 * none of the dagboard's results and neither drawer, but beside the + on a narrow screen too, where
 * a tip's sheet would cover it, and it waits while a tip shows. Its text describes the +, whose
 * `aria-describedby` is `textId`.
 */
function FirstBrickCallout({
  textId,
  onClose,
}: {
  textId: string;
  onClose: () => void;
}) {
  // ** global state ** //
  const rect = useAnchorRect('dagboard-add-floating');

  // ** local state ** //
  const callout = useRef<HTMLDivElement>(null);
  const placement = usePlacement(rect, callout);
  const tipShows = useTipShows();

  if (!rect) return null;
  const arrow = placement && arrowOf(rect, placement);
  return (
    <Portal>
      <Paper
        ref={callout}
        role="status"
        data-tour="dagboard-first-brick"
        withBorder
        shadow="md"
        p="md"
        pr="xs"
        style={{
          position: 'fixed',
          zIndex: TIP_Z_INDEX,
          ...(placement ?? {}),
          ...((!placement || tipShows) && { visibility: 'hidden' }),
        }}
      >
        <Group gap="xs" wrap="nowrap" align="flex-start">
          <Text size="sm" id={textId} flex="1 1 auto">
            {tNodes('{add} an Input, Logic, Link or Viz Brick', {
              add: (
                <Text span fw={500}>
                  {t('Add your first brick:')}
                </Text>
              ),
            })}
          </Text>
          <CloseButton size="sm" aria-label={t('Dismiss')} onClick={onClose} />
        </Group>
        {arrow && (
          <Box
            aria-hidden
            style={{
              position: 'absolute',
              width: ARROW,
              height: ARROW,
              backgroundColor: 'var(--mantine-color-body)',
              transform: 'rotate(45deg)',
              ...arrow,
            }}
          />
        )}
      </Paper>
    </Portal>
  );
}

export default memo(FirstBrickCallout);

/** Whether a first-use tip shows, which the callout waits for, as the edit set's first is on the + */
function useTipShows(): boolean {
  const [shows, setShows] = useState(false);
  useEffect(() => {
    const look = () =>
      setShows(document.querySelector('[data-tip-set]') !== null);
    look();
    const timer = setInterval(look, POLL_MS);
    return () => clearInterval(timer);
  }, []);
  return shows;
}

/**
 * The arrow on the callout's edge that faces its anchor, `rect`, at the anchor's middle, as far as
 * the callout's corners allow, with the callout's border on its two outer sides: on its left or
 * its right edge beside the anchor, else on its top edge below it or its bottom edge above it, and
 * none inside it.
 */
function arrowOf(
  rect: DOMRect,
  { top, left, width }: Placement
): CSSProperties | undefined {
  const x =
    Math.min(
      Math.max(rect.left + rect.width / 2 - left, ARROW_CORNER),
      width - ARROW_CORNER
    ) -
    ARROW / 2;
  const y =
    Math.max(rect.top + rect.height / 2 - top, ARROW_CORNER) - ARROW / 2;
  const out = -ARROW / 2 - 1;
  const borders = (sides: string) => ({
    borderTop: sides.includes('t') ? LINE : 'none',
    borderRight: sides.includes('r') ? LINE : 'none',
    borderBottom: sides.includes('b') ? LINE : 'none',
    borderLeft: sides.includes('l') ? LINE : 'none',
  });
  if (left >= rect.right) return { left: out, top: y, ...borders('bl') };
  if (left + width <= rect.left)
    return { right: out, top: y, ...borders('tr') };
  if (top >= rect.bottom) return { top: out, left: x, ...borders('tl') };
  if (top < rect.top) return { bottom: out, left: x, ...borders('br') };
  return undefined;
}
