import { useHotkeys } from '@mantine/hooks';
import { spotlight } from '@mantine/spotlight';
import { onAnyLayout } from '@microquant/ui-kit/core/utils/layout-keys.ts';

import { OVER_THE_PAGE } from '../../../dashboards/toolbar/useFullView.ts';

/**
 * Ctrl/⌘+K opens Search, but not over a dialog, a menu or a list, as Make's N doesn't: Search sits
 * under the dialogs, so it would open hidden behind one, with the keys typed going into it, and an
 * Escape would then close both. The browser's own Ctrl+K never runs.
 */
export function useSearchKey() {
  useHotkeys(
    // On any layout, as a Russian or Greek one, whose keys type no Latin letter
    onAnyLayout('mod+K', () => {
      if (document.querySelector(OVER_THE_PAGE) === null) spotlight.open();
    })
  );
}
