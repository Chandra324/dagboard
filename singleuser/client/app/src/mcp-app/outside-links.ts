// What keeps the app in an AI client's frame when a link leads outside its router. The
// frame's page is the client's, at its sandbox origin, and its routes are in memory, so a link
// that loads a page, such as the site's gallery at /samples/, its docs or its legal documents,
// would load it on the client's origin: in place of the app, which loses what it holds,
// or in a tab of the client's origin. Here, such a link opens its page on the app's host (APP_BASE)
// in the user's browser, which the client does (ui/open-link), or else a tab of its own. That
// covers the router's navigations that load a page (reloadDocument), the clicks on links that the
// router leaves to the browser, such as one with a target or a modifier key, and window.open on the
// frame's own origin, as the shell's links beside a draft use. A link to a part of the page, by its
// hash alone, and window.open elsewhere, such as a sign-in's window, stay as they are.
import type { AnyRouter } from '@tanstack/react-router';

interface OutsideLinksOptions {
  /** The router whose navigations that load a page open it outside. */
  router: AnyRouter;
  /** The app's base on its own host, which the page's paths resolve against. */
  base: string;
  /** Asks the client to open the URL in the user's browser. */
  open(url: string): Promise<void>;
  /** The frame's window, by default this one. */
  view?: Window;
}

/** Opens what leaves the frame on the app's host; returns what undoes it. */
export function keepLinksInFrame({ router, base, open, view = window }: OutsideLinksOptions): () => void {
  const windowOpen = view.open.bind(view);
  // The page's own address, which its links resolve against: the client's sandbox page's, since the
  // frame's document is that page's srcdoc, whose own URL is about:srcdoc
  const here = () => new URL(view.document.baseURI);

  /** The URL on the app's host of an address on the frame's origin; other URLs as they are. */
  const onAppHost = (address: string): URL => {
    const url = new URL(address, here());
    return url.origin === here().origin ? new URL(`${url.pathname}${url.search}${url.hash}`, base) : url;
  };

  const openOutside = (url: URL) => {
    const href = url.href;
    open(href).catch(() => windowOpen(href, '_blank', 'noopener'));
  };

  // The router's navigations that would load a page in this document
  const navigate = router.navigate;
  router.navigate = (async (options: Parameters<AnyRouter['navigate']>[0]) => {
    if (!options.reloadDocument && !(options.href !== undefined && /^[a-z][a-z\d+.-]*:/i.test(options.href))) {
      return navigate(options);
    }
    const href = options.href ?? router.buildLocation(options as Parameters<AnyRouter['buildLocation']>[0]).publicHref;
    openOutside(onAppHost(href));
  }) as AnyRouter['navigate'];

  // The clicks on links that the router didn't take, after its own handlers have run
  const clicked = (event: MouseEvent) => {
    if (event.defaultPrevented || (event.type === 'auxclick' && event.button !== 1) || !(event.target instanceof Element)) return;
    const anchor = event.target.closest('a[href]');
    if (anchor === null || anchor.hasAttribute('download')) return;
    const address = anchor.getAttribute('href')!;
    if (address.startsWith('#')) return;
    const url = new URL(address, here());
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return;
    event.preventDefault();
    openOutside(onAppHost(url.href));
  };
  view.addEventListener('click', clicked);
  view.addEventListener('auxclick', clicked);

  // A window of the frame's own origin, such as the shell's link beside a draft
  view.open = ((url?: string | URL, target?: string, features?: string) => {
    const address = url === undefined ? '' : String(url);
    if (address === '' || address.startsWith('about:')) return windowOpen(url, target, features);
    const resolved = new URL(address, here());
    if (resolved.origin !== here().origin) return windowOpen(url, target, features);
    openOutside(onAppHost(resolved.href));
    return null;
  }) as Window['open'];

  return () => {
    router.navigate = navigate;
    view.removeEventListener('click', clicked);
    view.removeEventListener('auxclick', clicked);
    view.open = windowOpen;
  };
}
