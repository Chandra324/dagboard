import { useLocation } from '@tanstack/react-router';

import useLayoutStore from '../../hooks/useLayoutStore.ts';
import { useScope } from '../../tenant/TenantProvider.tsx';
import { useUserSettings } from '../../user-settings/index.ts';
import { getSpotlightContext, useLinkBrickPages } from './spotlight-context.ts';

/**
 * Opens the spotlight as the header's search does: at the page's category when the user's
 * spotlight results are contextual, Link Bricks on a Link Brick's page, and at every
 * category when they're global.
 */
export function useOpenSearch(): () => void {
  // ** global state ** //
  const pathname = useLocation({
    select: (location) => location.pathname,
  });
  const scope = useScope();
  const { data: spotlightResults } = useUserSettings((s) => s.spotlightResults);
  const spotlightSearchType = useLayoutStore(
    (state) => state.spotlightSearchType
  );
  const setSpotlightSearchType = useLayoutStore(
    (state) => state.setSpotlightSearchType
  );
  const openSpotlight = useLayoutStore((state) => state.openSpotlight);

  // ** local vars ** //
  const linkPages = useLinkBrickPages();
  const currentSpotlightContext = getSpotlightContext(pathname, scope, linkPages);

  return () => {
    openSpotlight();
    if (
      spotlightResults === 'contextual' &&
      spotlightSearchType !== currentSpotlightContext
    ) {
      setSpotlightSearchType(currentSpotlightContext);
    } else if (spotlightResults === 'global' && spotlightSearchType !== null) {
      setSpotlightSearchType(null);
    }
  };
}
