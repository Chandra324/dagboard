import { useEffect } from 'react';

import useLayoutStore from '../../core/hooks/useLayoutStore.ts';
import {
  useLeftDrawer,
  useRightDrawer,
} from '../../core/layouts/main-layout/drawers/drawer-store.ts';
import { BESIDE_THE_PAGE } from '../../core/tips/anchors.ts';

// Both drawers go for the full view, and come back as they were after it
function hideDrawers() {
  useLeftDrawer.getState().hide();
  useRightDrawer.getState().hide();
}

function showDrawers() {
  useLeftDrawer.getState().show();
  useRightDrawer.getState().show();
}

// What Escape closes before it leaves the full view, or the expanded graph: a dialog, a menu or a
// list, but not a tip or the tutorial's card, which can stay on screen for long
export const OVER_THE_PAGE = `[role="dialog"]:not([${BESIDE_THE_PAGE}]), [role="menu"], [role="listbox"]`;

const inFullScreen = () => document.fullscreenElement != null;

/**
 * Asks the browser for its full screen, for the whole page. One that refuses, such as in a frame
 * without the permission, or that has no Fullscreen API for a page, as iOS Safari on a phone, leaves
 * the full view in the window.
 */
function requestFullScreen() {
  const page = document.documentElement;
  if (typeof page.requestFullscreen !== 'function') return;
  try {
    page.requestFullscreen().then(
      () => {
        // Left before the browser was done
        if (!useLayoutStore.getState().dashboardFullView) exitFullScreen();
      },
      () => {}
    );
  } catch {
    // Refused too
  }
}

function exitFullScreen() {
  if (inFullScreen()) document.exitFullscreen().catch(() => {});
}

/**
 * The dagboard's full view, for the toolbar's Full screen button: on, the page asks for
 * the browser's full screen, and the runtime graph shows the bricks' slots. It hides both drawers as
 * it starts, the menu and the assistant, so only the dagboard and its toolbar show;
 * the toolbar's toggles open them again, and they come back as it ends as the user had left them.
 * The button, Escape, the end of the browser's full screen, a report, and leaving the page
 * each return it to compact, and end the full screen with it. `shown` is whether the toolbar shows.
 */
export function useFullView(shown: boolean) {
  // ** global state ** //
  const fullView = useLayoutStore((state) => state.dashboardFullView);
  const setFullView = useLayoutStore((state) => state.setDashboardFullView);

  // ** effects ** //
  // Only beside the toolbar: a report, which has its own controls, ends it
  useEffect(() => {
    if (!shown && fullView) setFullView(false);
  }, [shown, fullView, setFullView]);

  useEffect(() => {
    if (!fullView) return undefined;
    // The browser's full screen ends with its own Escape or controls
    const onFullScreenChange = () => {
      if (!inFullScreen()) setFullView(false);
    };
    // The page's Escape ends it too, in the window as well, once nothing's open over the page
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        event.key === 'Escape' &&
        !event.defaultPrevented &&
        document.querySelector(OVER_THE_PAGE) === null
      )
        setFullView(false);
    };
    document.addEventListener('fullscreenchange', onFullScreenChange);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', onFullScreenChange);
      window.removeEventListener('keydown', onKeyDown);
      exitFullScreen();
      showDrawers();
    };
  }, [fullView, setFullView]);

  // ** handlers ** //
  // The browser takes the request only during the click
  const toggleFullView = () => {
    if (fullView) {
      setFullView(false);
    } else {
      requestFullScreen();
      setFullView(true);
      hideDrawers();
    }
  };

  return { fullView, toggleFullView };
}
