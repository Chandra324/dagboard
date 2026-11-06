// @vitest-environment jsdom
// The links that lead outside the router in an AI client's frame: the site's pages, which a
// link loads, a link the router leaves to the browser, and a window of the frame's own origin open
// on the app's host through the client, or a tab where it refuses, and the app stays in the frame.
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { createMemoryHistory, createRootRoute, createRoute, createRouter, Link, Outlet, RouterProvider, type AnyRouter } from '@tanstack/react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { keepLinksInFrame } from '../src/mcp-app/outside-links.ts';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const BASE = 'https://dagboard.test/';

function makeRouter(): AnyRouter {
  const root = createRootRoute({
    component: () => (
      <>
        <Link to="/samples/" reloadDocument>
          Samples
        </Link>
        <Link to="/dagboards">Dagboards</Link>
        <Outlet />
      </>
    ),
  });
  const dagboards = createRoute({ getParentRoute: () => root, path: 'dagboards', component: () => <p>The dagboards</p> });
  const home = createRoute({ getParentRoute: () => root, path: '/', component: () => <p>Home</p> });
  return createRouter({ routeTree: root.addChildren([home, dagboards]), history: createMemoryHistory({ initialEntries: ['/'] }), trailingSlash: 'preserve' });
}

let router: AnyRouter;
let open: ReturnType<typeof vi.fn<(url: string) => Promise<void>>>;
let windowOpen: ReturnType<typeof vi.fn>;
let undo: () => void;
let root: Root | undefined;
let container: HTMLDivElement;
const realOpen = window.open;

beforeEach(() => {
  router = makeRouter();
  open = vi.fn(async () => {});
  // jsdom has no window.open: this one stands for the browser's
  windowOpen = vi.fn(() => null);
  window.open = windowOpen as unknown as Window['open'];
  // nor scrolling, which the router restores
  vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  undo = keepLinksInFrame({ router, base: BASE, open });
  container = document.createElement('div');
  document.body.append(container);
});

afterEach(() => {
  if (root !== undefined) act(() => root!.unmount());
  root = undefined;
  container.remove();
  undo();
  window.open = realOpen;
  vi.restoreAllMocks();
});

/** Clicks `anchor` as the user would, and says whether anything took the click. */
function click(anchor: Element, init: MouseEventInit = {}): boolean {
  const event = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, ...init });
  anchor.dispatchEvent(event);
  return event.defaultPrevented;
}

function anchor(attributes: Record<string, string>): HTMLAnchorElement {
  const link = document.createElement('a');
  Object.entries(attributes).forEach(([name, value]) => link.setAttribute(name, value));
  link.textContent = 'a link';
  container.append(link);
  return link;
}

describe("the frame's links outside the router", () => {
  it("open a page that a link of the router's loads on the app's host, and keep the app", async () => {
    root = createRoot(container);
    await act(async () => {
      root!.render(<RouterProvider router={router} />);
      await router.load();
    });
    const samples = [...container.querySelectorAll('a')].find((link) => link.textContent === 'Samples')!;
    await act(async () => void click(samples));
    expect(open).toHaveBeenCalledWith(`${BASE}samples/`);
    expect(router.state.location.pathname).toBe('/');
    expect(container.textContent).toContain('Home');

    // A route of the router's stays in the frame
    const dagboards = [...container.querySelectorAll('a')].find((link) => link.textContent === 'Dagboards')!;
    await act(async () => void click(dagboards));
    expect(router.state.location.pathname).toBe('/dagboards');
    expect(container.textContent).toContain('The dagboards');
    expect(open).toHaveBeenCalledTimes(1);
  });

  it("open a page that a navigation loads, such as the docs' search, on the app's host", async () => {
    await router.load();
    await router.navigate({ to: '/docs/widgets/', hash: 'tokens', reloadDocument: true });
    await router.navigate({ href: 'https://example.com/elsewhere' });
    expect(open.mock.calls).toEqual([[`${BASE}docs/widgets/#tokens`], ['https://example.com/elsewhere']]);
    expect(router.state.location.pathname).toBe('/');
  });

  it('open the links that the router leaves to the browser through the client', () => {
    expect(click(anchor({ href: '/docs/bricks/', target: '_blank', rel: 'noopener' }))).toBe(true);
    expect(click(anchor({ href: '/legal/terms/' }), { ctrlKey: true })).toBe(true);
    expect(click(anchor({ href: 'https://github.com/micro-quant' }))).toBe(true);
    const middle = new MouseEvent('auxclick', { bubbles: true, cancelable: true, button: 1 });
    anchor({ href: '/samples/' }).dispatchEvent(middle);
    expect(middle.defaultPrevented).toBe(true);
    expect(open.mock.calls).toEqual([[`${BASE}docs/bricks/`], [`${BASE}legal/terms/`], ['https://github.com/micro-quant'], [`${BASE}samples/`]]);
  });

  it('leave alone the clicks something took, a part of the page, downloads and other schemes', () => {
    // What the browser gets after the frame's handler, which jsdom can't follow
    const left: boolean[] = [];
    const browser = (event: MouseEvent) => {
      left.push(!event.defaultPrevented);
      event.preventDefault();
    };
    window.addEventListener('click', browser);
    const taken = anchor({ href: '/samples/' });
    taken.addEventListener('click', (event) => event.preventDefault());
    click(taken);
    click(anchor({ href: '#results' }));
    click(anchor({ href: 'blob:https://dagboard.test/1', download: 'data.csv' }));
    click(anchor({ href: 'mailto:someone@example.com' }));
    window.removeEventListener('click', browser);
    expect(left).toEqual([false, true, true, true]);
    const right = new MouseEvent('auxclick', { bubbles: true, cancelable: true, button: 2 });
    anchor({ href: '/samples/' }).dispatchEvent(right);
    expect(right.defaultPrevented).toBe(false);
    expect(open).not.toHaveBeenCalled();
  });

  it("open a window of the frame's own origin on the app's host, and others as the browser does", () => {
    expect(window.open('/samples/', '_blank', 'noopener')).toBeNull();
    expect(open).toHaveBeenCalledWith(`${BASE}samples/`);
    expect(windowOpen).not.toHaveBeenCalled();
    // A sign-in's window, and an empty one that a sign-in then sends on
    window.open('https://accounts.example.com/sign-in', 'sign-in', 'popup');
    window.open('', 'drive');
    expect(windowOpen.mock.calls).toEqual([
      ['https://accounts.example.com/sign-in', 'sign-in', 'popup'],
      ['', 'drive', undefined],
    ]);
  });

  it("open a tab on the app's host where the client refuses", async () => {
    open.mockRejectedValue(new Error('no ui/open-link'));
    click(anchor({ href: '/legal/privacy/' }));
    await vi.waitFor(() => expect(windowOpen).toHaveBeenCalledWith(`${BASE}legal/privacy/`, '_blank', 'noopener'));
  });

  it('undo what they did', () => {
    const navigate = router.navigate;
    undo();
    undo = () => {};
    expect(router.navigate).not.toBe(navigate);
    // jsdom would follow the link, so something else takes the click once the browser has it
    const link = anchor({ href: '/samples/', target: '_blank' });
    window.addEventListener('click', (event) => event.preventDefault(), { once: true });
    click(link);
    window.open('/samples/');
    expect(open).not.toHaveBeenCalled();
    expect(windowOpen).toHaveBeenCalledWith('/samples/');
  });
});
