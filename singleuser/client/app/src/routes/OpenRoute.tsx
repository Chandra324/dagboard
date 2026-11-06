// A link that opens a dagboard where it lives, as openLink writes it: the page reads its
// repo at once, or asks for its folder, and opens it in the preview, in the link's place, where it
// runs in its sandbox
import { OpenLinkPage } from '@microquant/ui-core/core/bundles/sources/OpenLinkPage.tsx';
import { useLocation, useNavigate, useRouter } from '@tanstack/react-router';

export default function OpenRoute() {
  const router = useRouter();
  const { searchStr } = useLocation();
  const navigate = useNavigate();
  return <OpenLinkPage search={linkSearch(router, searchStr)} go={(to) => void navigate({ to, replace: true })} />;
}

/**
 * The link's query as the address has it. The router reads each search value as JSON and writes
 * its `searchStr` back from what it read, so a dagboard titled `2.0` would read as `2`, `1e3` as
 * `1000` and `"Q3"` as `Q3`, and a ref `1.0` as `1`. The history's search is the one typed, while
 * it's the one the router's location was read from.
 */
function linkSearch(router: ReturnType<typeof useRouter>, searchStr: string): string {
  const { search } = router.history.location;
  return router.options.stringifySearch(router.options.parseSearch(search)) === searchStr ? search : searchStr;
}
