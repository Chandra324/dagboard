// The first-use tips: a small popover, with no backdrop, that points at a control. It shows
// the first set whose trigger holds and that the user hasn't seen, once one of its anchors is on
// screen, one tip at a time, and skips a tip whose anchor isn't on screen, or whose anchor's
// replacement is. A set is saved as seen before it shows, so a reload doesn't show it again, and it
// closes when its trigger lets go. It goes beside its anchor where it covers none of the dagboard's
// results, where there's such a place, and neither drawer, such as the assistant's.
// A dialog's set, such as the brick picker's, shows over the page's, and its tips go beside the
// dialog where there's room, and else over it, covering as little of its fields as they can. Its
// tips point at the dialog on top only, so it closes once another dialog opens over its own, as the
// brick's editor does over the picker. A page's set waits while any dialog is open, whose
// overlay would take its clicks, and comes back at the tip where it stopped once none is.
// "Don't show tips" turns them all off until the menus' "Show tips again". The popover
// doesn't take the focus: Esc closes it, from inside it or with nothing focused, and Tab moves
// between its buttons. On a narrow screen it's a sheet at the bottom.
import { t } from '@microquant/model/core/i18n/locale';
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from 'react';
import { Box, Button, Group, Paper, Portal, Text } from '@mantine/core';
import { useMediaQuery, useMergedRef } from '@mantine/hooks';

import { useAssistantReady, useHasAssistant } from '../ai-assistant/hooks/useAskAssistant.ts';
import { useShellSlots } from '../layouts/main-layout/ShellSlots.tsx';
import { useUserSettings } from '../user-settings/hooks/useUserSettings.ts';
import { BESIDE_THE_PAGE, canShow, dialogOpen, findAnchor } from './anchors.ts';
import { DIALOG_TIP_SETS } from './tip-set-ids.ts';
import { TIP_SETS, tipsOf, type Tip, type TipSetId } from './tip-sets.ts';
import { useFirstAppShows } from './useFirstAppStore.ts';
import {
  DIALOG_CONTROLS,
  OVER_DIALOG_Z_INDEX,
  POLL_MS,
  SHEET_Z_INDEX,
  TIP_SHEET_HEIGHT,
  TIP_Z_INDEX,
  useAnchorRect,
  useBesideDialog,
  usePlacement,
} from './useTipPlacement.ts';
import { useMarkTipsSeen, useTurnTipsOff } from './useTipsSaver.ts';
import { useTipsStore } from './useTipsStore.ts';

// Mantine's sm breakpoint
const NARROW = '(max-width: 48em)';

// What a tip over a dialog covers as little of as it can, besides the results and the drawers
const dialogControls = () =>
  [...document.querySelectorAll<HTMLElement>(DIALOG_CONTROLS)].map((element) =>
    element.getBoundingClientRect()
  );

interface ActiveSet {
  set: TipSetId;
  tips: Tip[];
  index: number;
  /** Saved as seen, or failed to be: it shows only then. */
  saved: boolean;
}

export default function TipsHost() {
  // ** global state ** //
  const { tips: editionTips } = useShellSlots();
  const { data: settings } = useUserSettings();
  const requests = useTipsStore((state) => state.requests);
  const shown = useTipsStore((state) => state.shown);
  const markShown = useTipsStore((state) => state.markShown);
  const explainDagboard = useTipsStore((state) => state.explainDagboard);
  const ready = useAssistantReady();
  const hasAssistant = useHasAssistant();
  const markSeen = useMarkTipsSeen();
  const turnOff = useTurnTipsOff();
  const guided = useFirstAppShows();

  // ** local state ** //
  const [active, setActive] = useState<ActiveSet | null>(null);
  // A page's set that gave way to a dialog, which comes back once no dialog is open
  const [held, setHeld] = useState<ActiveSet | null>(null);
  const [underDialog, setUnderDialog] = useState(dialogOpen);

  // ** local vars ** //
  const off = settings?.tipsOff === true;
  // The set to show next: none until the settings say which the user has seen, or while the
  // first-app tutorial shows
  const next =
    settings && !off && !guided
      ? TIP_SETS.find(
          (set) =>
            (requests[set] ?? 0) > 0 &&
            !settings.seenTips?.includes(set) &&
            !shown.includes(set)
        )
      : undefined;
  const explains = hasAssistant && ready && explainDagboard !== undefined;
  const nextIsDialogs = next !== undefined && DIALOG_TIP_SETS.includes(next);
  const pageShows =
    held !== null || (active !== null && !DIALOG_TIP_SETS.includes(active.set));

  // ** effects ** //
  // Whether a dialog is open, while a page's set shows or waits
  useEffect(() => {
    if (!pageShows) return;
    const check = () => setUnderDialog(dialogOpen());
    check();
    const timer = setInterval(check, POLL_MS);
    return () => clearInterval(timer);
  }, [pageShows]);

  // A set closes when its trigger lets go, as when the user leaves its page or mode, and every set
  // with "Don't show tips", from another tab too, or as the first-app tutorial starts. A page's set
  // waits while a dialog is open, or a dialog's set is to show, since the dialog covers it
  useEffect(() => {
    if (!active) return;
    if (off || guided || !requests[active.set]) setActive(null);
    else if (!DIALOG_TIP_SETS.includes(active.set) && (underDialog || nextIsDialogs)) {
      setHeld(active);
      setActive(null);
    }
  }, [active, nextIsDialogs, underDialog, off, guided, requests]);

  // The page's set that waits comes back at the tip where it stopped, or the next one on screen,
  // once no dialog is open, unless its trigger let go meanwhile
  useEffect(() => {
    if (!held) return;
    if (off || guided || !requests[held.set]) {
      setHeld(null);
      return;
    }
    if (active || underDialog || nextIsDialogs) return;
    const index = held.tips.findIndex(
      (tip, i) => i >= held.index && canShow(tip)
    );
    setHeld(null);
    if (index !== -1) setActive({ ...held, index });
  }, [held, active, underDialog, nextIsDialogs, off, guided, requests]);

  useEffect(() => {
    if (active || next === undefined || (held && !nextIsDialogs)) return;
    const tips = tipsOf(next, editionTips, explains);
    const onTop = DIALOG_TIP_SETS.includes(next);
    const start = () => {
      // A page's set doesn't start under a dialog
      if (!onTop && dialogOpen()) return false;
      const index = tips.findIndex((tip) => canShow(tip, onTop));
      if (index === -1) return false;
      if (!onTop) setUnderDialog(false);
      setActive({ set: next, tips, index, saved: false });
      markShown(next);
      const saved = (current: ActiveSet | null) =>
        current?.set === next ? { ...current, saved: true } : current;
      markSeen(next)
        .catch((error) => console.error('failed to save the tips seen', error))
        .finally(() => {
          setActive(saved);
          setHeld(saved);
        });
      return true;
    };
    // Not at once: a trigger that lets go as the page settles, as a new dagboard's view does when
    // it opens in edit mode, shows nothing
    const timer = setInterval(() => {
      if (start()) clearInterval(timer);
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [active, held, next, nextIsDialogs, editionTips, explains, markShown, markSeen]);

  // ** handlers ** //
  const close = useCallback(() => setActive(null), []);

  // On to the next tip whose anchor is on screen, or the end of the set
  const advance = useCallback(
    () =>
      setActive((current) => {
        if (!current) return current;
        const index = current.tips.findIndex(
          (tip, i) =>
            i > current.index &&
            canShow(tip, DIALOG_TIP_SETS.includes(current.set))
        );
        return index === -1 ? null : { ...current, index };
      }),
    []
  );

  if (!active?.saved) return null;
  const tip = active.tips[active.index]!;
  return (
    <TipPopover
      key={active.set}
      set={active.set}
      tip={tip}
      hasNext={active.tips.some(
        (other, i) =>
          i > active.index &&
          canShow(other, DIALOG_TIP_SETS.includes(active.set))
      )}
      onNext={advance}
      onClose={close}
      onAnchorGone={advance}
      onOff={() => {
        close();
        turnOff().catch((error) =>
          console.error('failed to turn the tips off', error)
        );
      }}
      onExplain={() => {
        close();
        explainDagboard?.();
      }}
    />
  );
}

interface TipPopoverProps {
  set: TipSetId;
  tip: Tip;
  hasNext: boolean;
  onNext: () => void;
  onClose: () => void;
  onAnchorGone: () => void;
  onOff: () => void;
  onExplain: () => void;
}

function TipPopover({
  set,
  tip,
  hasNext,
  onNext,
  onClose,
  onAnchorGone,
  onOff,
  onExplain,
}: TipPopoverProps) {
  // ** global state ** //
  const narrow = useMediaQuery(NARROW, false, {
    getInitialValueInEffect: false,
  });
  const onTop = DIALOG_TIP_SETS.includes(set);
  const rect = useAnchorRect(tip.anchor, onTop);

  // ** local state ** //
  const popover = useRef<HTMLDivElement>(null);
  const placement = usePlacement(narrow ? null : rect, popover, dialogControls);
  const { inDialog, beside } = useBesideDialog(tip.anchor, rect, popover);
  // Next was picked from inside the popover, whose focus the next tip keeps
  const keepsFocus = useRef(false);
  const titleId = useId();
  const textId = useId();

  // ** effects ** //
  useEffect(() => {
    findAnchor(tip.anchor, onTop)?.scrollIntoView?.({
      block: 'nearest',
      inline: 'nearest',
    });
  }, [tip.anchor, onTop]);

  useEffect(() => {
    if (rect === null) onAnchorGone();
  }, [rect, onAnchorGone]);

  // On a phone, the sheet's height, which lifts what floats at the screen's bottom above it, as
  // edit mode's +, which would otherwise cover its buttons. Measured once the portal draws it
  const [sheet, setSheet] = useState<HTMLDivElement | null>(null);
  const popoverRef = useMergedRef(popover, setSheet);
  useEffect(() => {
    if (!narrow || !sheet) return;
    const root = document.documentElement.style;
    const measure = () => root.setProperty(TIP_SHEET_HEIGHT, `${sheet.offsetHeight}px`);
    measure();
    const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(measure);
    observer?.observe(sheet);
    return () => {
      observer?.disconnect();
      root.removeProperty(TIP_SHEET_HEIGHT);
    };
  }, [narrow, sheet]);

  // Esc with nothing focused closes it too, since it doesn't take the focus
  useEffect(() => {
    const closeOnEscape = (event: globalThis.KeyboardEvent) => {
      const focused = document.activeElement;
      if (
        event.key === 'Escape' &&
        !event.defaultPrevented &&
        (focused === null || focused === document.body)
      )
        onClose();
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [onClose]);

  // The next tip keeps the focus that was in the popover: on its last button, once Next is gone
  useEffect(() => {
    if (!keepsFocus.current) return;
    keepsFocus.current = false;
    if (popover.current?.contains(document.activeElement)) return;
    const buttons = buttonsOf(popover.current);
    buttons[buttons.length - 1]?.focus();
  }, [tip]);

  if (!rect) return null;

  // ** local vars ** //
  // A phone's sheet is over the page's floating controls, such as a widget's number in edit
  // mode, which would cover its buttons, and under the drawers' sheets and the dialogs opened after it
  const zIndex = inDialog ? OVER_DIALOG_Z_INDEX : narrow ? SHEET_Z_INDEX : TIP_Z_INDEX;

  // ** handlers ** //
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key !== 'Tab') return;
    const buttons = buttonsOf(popover.current);
    if (buttons.length === 0) return;
    event.preventDefault();
    const at = buttons.indexOf(document.activeElement as HTMLElement);
    const to = event.shiftKey
      ? at <= 0
        ? buttons.length - 1
        : at - 1
      : (at + 1) % buttons.length;
    buttons[to]!.focus();
  };

  const next = () => {
    keepsFocus.current = !!popover.current?.contains(document.activeElement);
    onNext();
  };

  return (
    <Portal>
      {!narrow && (
        <Box
          aria-hidden
          style={{
            position: 'fixed',
            top: rect.top - 4,
            left: rect.left - 4,
            width: rect.width + 8,
            height: rect.height + 8,
            border: '2px solid var(--mantine-primary-color-filled)',
            borderRadius: 'var(--mantine-radius-md)',
            pointerEvents: 'none',
            zIndex,
          }}
        />
      )}
      <Paper
        ref={popoverRef}
        role="dialog"
        {...{ [BESIDE_THE_PAGE]: true }}
        aria-labelledby={titleId}
        aria-describedby={textId}
        data-tip-set={set}
        withBorder
        shadow="md"
        p="md"
        onKeyDown={onKeyDown}
        style={{
          position: 'fixed',
          zIndex,
          ...(narrow
            ? SHEET
            : (beside ?? placement ?? { visibility: 'hidden' })),
        }}
      >
        <Text fw={500} id={titleId}>
          {tip.title}
        </Text>
        <Text size="sm" c="dimmed" mt={4} id={textId}>
          {tip.text}
        </Text>
        {tip.action === 'explain-dagboard' && (
          <Button size="xs" mt="sm" onClick={onExplain}>
            {t('Explain this dagboard')}
          </Button>
        )}
        {/* The row wraps where a language's labels don't fit beside each other, as German's don't,
            rather than cut "Don't show tips" short; Got it and Next stay on the right */}
        <Group justify="space-between" gap="xs" mt="md">
          <Button size="xs" variant="subtle" onClick={onOff}>
            {t("Don't show tips")}
          </Button>
          <Group gap="xs" wrap="nowrap" ml="auto">
            <Button size="xs" variant="default" onClick={onClose}>
              {t('Got it')}
            </Button>
            {hasNext && (
              <Button size="xs" onClick={next}>
                {t('Next')}
              </Button>
            )}
          </Group>
        </Group>
      </Paper>
    </Portal>
  );
}

const buttonsOf = (popover: HTMLElement | null): HTMLElement[] => [
  ...(popover?.querySelectorAll<HTMLElement>('button:not([disabled])') ?? []),
];

const SHEET: CSSProperties = {
  left: 0,
  right: 0,
  bottom: 0,
  borderBottomLeftRadius: 0,
  borderBottomRightRadius: 0,
};
