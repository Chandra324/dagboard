// Learn more's "Tutorial: build your first app", apart from the tutorial itself, which the
// dagboard's page loads, so the sidebar doesn't bring it into the first load.
import { useCallback } from 'react';
import { NEW_PAGE_ID } from '@microquant/ui-kit/core/utils/constants.ts';
import { useNavigate } from '@tanstack/react-router';

import { leaveThen } from '../hooks/useAppRouter.tsx';
import { useScope } from '../tenant/TenantProvider.tsx';
import { useFirstAppStore } from './useFirstAppStore.ts';

/**
 * A new dagboard, which starts the tutorial at once. Where the page has unsaved changes, it asks
 * first, and the tutorial is asked for only once the user leaves, so Cancel keeps their work with no
 * tutorial over it. On a new dagboard's own page, which the navigation keeps, the tutorial then
 * discards the draft the user agreed to leave (FirstAppTutorial).
 */
export function useShowFirstAppAgain(): () => void {
  const scope = useScope();
  const navigate = useNavigate();
  const ask = useFirstAppStore((s) => s.ask);
  return useCallback(() => {
    leaveThen(() => {
      ask();
      void navigate({
        to: scope.links.dashboard(undefined, scope.privateBucket, NEW_PAGE_ID),
        ignoreBlocker: true,
      });
    });
  }, [ask, navigate, scope]);
}
