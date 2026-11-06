import { t } from '@microquant/model/core/i18n/locale';
import { useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Box } from '@mantine/core';
import { withBrowserModifier } from '@microquant/ui-kit/core/utils/browser-keys.ts';

import {
  drawerStore,
  maxDrawerWidth,
  MIN_DRAWER_WIDTH,
  type DrawerSide,
} from './drawer-store.ts';
import classes from './DrawerResizer.module.css';

// The keys' steps, in pixels
const STEP = 16;
const BIG_STEP = 64;

/**
 * A drawer's handle, on its inner edge: a drag, ← and → (with Shift for bigger
 * steps), Home and End resize it from its narrowest to half the window, and a double-click puts it
 * back at its default. `width` is the width it's drawn at, `name` what it holds, and `onResizing`
 * says when a drag starts and ends.
 */
export function DrawerResizer({
  side,
  name,
  width,
  onResizing,
}: {
  side: DrawerSide;
  name: string;
  width: number;
  onResizing: (resizing: boolean) => void;
}) {
  // ** global state ** //
  const setWidth = drawerStore(side)((state) => state.setWidth);

  // ** local state ** //
  const [resizing, setResizing] = useState(false);

  // ** local vars ** //
  // The left drawer widens to the right, and the right one to the left
  const outwards = side === 'left' ? -1 : 1;

  // ** handlers ** //
  // From the width as the drag started, so the edge doesn't jump to the pointer
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    const handle = event.currentTarget;
    const from = event.clientX;
    handle.setPointerCapture?.(event.pointerId);
    setResizing(true);
    onResizing(true);
    const onMove = (move: globalThis.PointerEvent) =>
      setWidth(width + (from - move.clientX) * outwards);
    const onUp = () => {
      handle.removeEventListener('pointermove', onMove);
      handle.removeEventListener('pointerup', onUp);
      handle.removeEventListener('pointercancel', onUp);
      setResizing(false);
      onResizing(false);
    };
    handle.addEventListener('pointermove', onMove);
    handle.addEventListener('pointerup', onUp);
    handle.addEventListener('pointercancel', onUp);
  };
  // With Ctrl, ⌘ or Alt, an arrow is the browser's Back or Forward
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (withBrowserModifier(event)) return;
    const step = event.shiftKey ? BIG_STEP : STEP;
    const to =
      event.key === 'ArrowLeft'
        ? width + step * outwards
        : event.key === 'ArrowRight'
          ? width - step * outwards
          : event.key === 'Home'
            ? MIN_DRAWER_WIDTH[side]
            : event.key === 'End'
              ? maxDrawerWidth(side)
              : undefined;
    if (to === undefined) return;
    event.preventDefault();
    setWidth(to);
  };

  return (
    <Box
      role="separator"
      aria-orientation="vertical"
      aria-label={t('{name, select, menu {Resize the menu} assistant {Resize the assistant} other {Resize the {name}}}', { name })}
      aria-valuenow={width}
      aria-valuemin={MIN_DRAWER_WIDTH[side]}
      aria-valuemax={maxDrawerWidth(side)}
      title={t('Drag to resize, double-click to reset')}
      tabIndex={0}
      className={classes.handle}
      data-side={side}
      data-resizing={resizing || undefined}
      data-testid="drawer-resizer"
      onPointerDown={onPointerDown}
      onKeyDown={onKeyDown}
      onDoubleClick={() => setWidth(undefined)}
    />
  );
}
