import { useHasAssistant } from '../../../ai-assistant/hooks/useAskAssistant.ts';
import OpenAIAssistantButton from '../../../ai-assistant/OpenAiAssistantButton.tsx';
import useLayoutStore, {
  useHeaderShown,
} from '../../../hooks/useLayoutStore.ts';
import { useDrawerShown } from '../drawers/drawer-store.ts';
import { MenuToggle } from '../drawers/MenuToggle.tsx';

/**
 * The header's assistant, at the end of a page's own top bar, for a page whose navbar takes the
 * header's place, on a wide screen, where there's no header; a phone's header has it. The
 * robot is the bar's last icon: no menu goes after it, as the left drawer is the one menu,
 * and a dagboard's own entries are in its toolbar's ⋯. A page with the header shows nothing
 * here, nor does an edition with no assistant of its own.
 */
export function ShellActions() {
  // ** global state ** //
  const navbarInPlace = useLayoutStore((s) => !s.header);
  const headerShown = useHeaderShown();
  const hasAssistant = useHasAssistant();

  if (!navbarInPlace || headerShown || !hasAssistant) {
    return null;
  }
  return <OpenAIAssistantButton compact />;
}

/**
 * The header's menu button, at the start of a page's own top bar, for a page whose navbar takes the
 * header's place, while the header doesn't show and the navbar is away: in the dagboard's full view,
 * which hides both drawers but keeps their toggles.
 */
export function ShellStart() {
  // ** global state ** //
  const navbarInPlace = useLayoutStore((s) => !s.header && s.Navbar !== null);
  const headerShown = useHeaderShown();
  const leftShown = useDrawerShown('left');

  if (!navbarInPlace || headerShown || leftShown) {
    return null;
  }
  return <MenuToggle compact />;
}
