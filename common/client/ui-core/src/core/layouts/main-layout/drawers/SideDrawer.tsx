import { t } from '@microquant/model/core/i18n/locale';
import {
  useEffect,
  useRef,
  type DragEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { AppShell, CloseButton } from '@mantine/core';

import {
  drawerShown,
  drawerStore,
  useWide,
  type DrawerSide,
} from './drawer-store.ts';
import { DrawerResizer } from './DrawerResizer.tsx';
import classes from './side-drawer.module.css';

// How far a swipe towards its outer edge goes before the sheet closes, in pixels
const SWIPE = 60;

interface SideDrawerProps {
  side: DrawerSide;
  /** What it holds, which its close button, its handle and its label name, such as "assistant" */
  name: string;
  /** The width it's drawn at on a wide screen, in pixels */
  width: number;
  /** Says when its handle's drag starts and ends, while the page follows its edge at once */
  onResizing: (resizing: boolean) => void;
  'data-testid'?: string;
  children: ReactNode;
}

/**
 * One of the shell's two drawers, which work the same way, one on each side: the left one is
 * the menu, and the right one the assistant's. On a wide screen it docks, so the page beside
 * it narrows, with a handle on its inner edge and a close button at its outer top corner, or it's a
 * rail of icons, where it has one, with neither. On a phone it's a full-height sheet over the page,
 * which its close button, the scrim, a swipe towards its edge and Escape close. One with a rail, as
 * the single-user app's sidebar, has no close button, on any screen: its own collapse button takes
 * the button's place. The focus goes into it as it opens and back to its toggle as it closes
 * (`drawer-store.ts`), and while it's away nothing in it takes the focus.
 */
export function SideDrawer({
  side,
  name,
  width,
  onResizing,
  'data-testid': testId,
  children,
}: SideDrawerProps) {
  // ** global state ** //
  const wide = useWide();
  const state = drawerStore(side)((drawer) => drawer.state);
  const sheet = drawerStore(side)((drawer) => drawer.sheet);
  const shown = drawerStore(side)((drawer) => drawerShown(drawer, wide));
  const close = drawerStore(side)((drawer) => drawer.close);
  const hasRail = drawerStore(side)((drawer) => drawer.hasRail);

  // ** local state ** //
  const ref = useRef<HTMLDivElement>(null);
  const swipe = useRef<{ x: number; y: number } | null>(null);

  // ** local vars ** //
  const isSheet = !wide && sheet;
  const docked = wide && shown && state === 'open';
  const Section = side === 'left' ? AppShell.Navbar : AppShell.Aside;

  // ** effects ** //
  // Out of the tab order while it's away. React 18 has no `inert` prop
  useEffect(() => {
    if (ref.current) ref.current.inert = !shown;
  }, [shown]);

  // Escape closes the sheet, from in it or with the focus nowhere, as after a tap on the page
  useEffect(() => {
    if (!isSheet) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as Node | null;
      if (
        event.key === 'Escape' &&
        !event.defaultPrevented &&
        (target === document.body || ref.current?.contains(target))
      )
        close();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isSheet, close]);

  // ** handlers ** //
  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    swipe.current = isSheet ? { x: event.clientX, y: event.clientY } : null;
  };
  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    if (!swipe.current) return;
    const across =
      (event.clientX - swipe.current.x) * (side === 'left' ? -1 : 1);
    if (across > SWIPE && across > Math.abs(event.clientY - swipe.current.y)) {
      swipe.current = null;
      close();
    }
  };
  const onPointerEnd = () => {
    swipe.current = null;
  };
  // A mouse's swipe that starts on a link or a picture would drag it instead
  const onDragStart = (event: DragEvent<HTMLElement>) => {
    if (isSheet) event.preventDefault();
  };

  return (
    <Section
      ref={ref}
      className={classes.drawer}
      data-drawer={side}
      data-sheet={isSheet || undefined}
      data-testid={testId}
      aria-label={t('{name, select, menu {Menu} assistant {Assistant} other {{name}}}', { name })}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onDragStart={onDragStart}
    >
      {docked && (
        <DrawerResizer
          side={side}
          name={name}
          width={width}
          onResizing={onResizing}
        />
      )}
      {children}
      {(docked || isSheet) && !hasRail && (
        <CloseButton
          className={classes.close}
          data-side={side}
          aria-label={t('{name, select, menu {Close the menu} assistant {Close the assistant} other {Close the {name}}}', { name })}
          onClick={close}
        />
      )}
    </Section>
  );
}
