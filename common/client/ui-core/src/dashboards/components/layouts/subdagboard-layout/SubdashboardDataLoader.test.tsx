// @vitest-environment jsdom
// jsdom provides the browser globals that React, Mantine and the router read.
import { act, forwardRef } from 'react';
import {
  Code,
  errorResponse,
  type DagboardRepository,
} from '@microquant/api-core';
import { PRIVATE_BUCKET, ROOT_ORG } from '@microquant/contracts/names';
import { MantineProvider } from '@mantine/core';
import { emotionTransform, MantineEmotionProvider } from '@mantine/emotion';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { createRoot, type Root } from 'react-dom/client';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type Mock,
} from 'vitest';

import type { DefaultAppearance } from '../../../../core/appearance/Appearance.types.ts';
import { AppearanceProvider } from '../../../../core/appearance/AppearanceProvider.tsx';
import { BackendProvider } from '../../../../core/backend/BackendProvider.tsx';
import { fakeBackend } from '../../../../core/backend/fake-backend.ts';
import { ShellSlotsProvider } from '../../../../core/layouts/main-layout/ShellSlots.tsx';
import type { Scope } from '../../../../core/tenant/scope.ts';
import { TenantProvider } from '../../../../core/tenant/TenantProvider.tsx';
import SubdashboardDataLoader from './SubdashboardDataLoader.tsx';

// Iconify fetches icons over the network
vi.mock('@iconify/react', () => ({
  Icon: forwardRef(function Icon() {
    return null;
  }),
}));

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

// The single-user edition's scope
const SCOPE: Scope = {
  org: ROOT_ORG,
  rootOrg: ROOT_ORG,
  privateBucket: PRIVATE_BUCKET,
  links: {
    home: () => '/',
    dashboards: () => '/dashboards',
    dashboard: (_org, bucket, dashboardId) =>
      `/dashboards/${bucket}/${dashboardId}`,
    storedDashboard: (_org, bucket, dashboardId) =>
      `/dashboards/${bucket}/${dashboardId}`,
    function: (fnInfo) => `/functions/${fnInfo.bucket}/${fnInfo.name}`,
    pagePath: (pathname) => pathname,
  },
};

// An edition's appearance, with no settings, which the loader's spinner reads
const APPEARANCE: DefaultAppearance = {
  fields: [],
  branding: {
    name: 'Edition',
    title: 'Edition',
    logo: { light: '/light.svg', dark: '/dark.svg' },
  },
};

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  window.matchMedia = vi.fn((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
  // The router scrolls to the top on each load, which jsdom doesn't do
  window.scrollTo = vi.fn();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

/** Renders the subdagboard `other` of the user's own dagboards, read with `get`. */
async function renderSubdagboard(get: Mock<DagboardRepository['get']>) {
  // Failed reads are tried again at once, so the tests don't wait for the backoff
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retryDelay: 0 } },
  });
  const backend = fakeBackend({
    dagboardRepository: { get },
    settingsRepository: {
      // Nothing stored, so the edition's appearance applies
      getAppearance: async () => {
        throw new Response('{"code":5}', { status: 404 });
      },
    },
  });
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => (
        <SubdashboardDataLoader
          org={ROOT_ORG}
          bucket={PRIVATE_BUCKET}
          dashboardId="other"
          outputFixtures={{}}
          isSubdagboard
        />
      ),
    }),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  });

  await act(async () => {
    root.render(
      <MantineProvider stylesTransform={emotionTransform}>
        <MantineEmotionProvider>
          <QueryClientProvider client={queryClient}>
            <BackendProvider backend={backend}>
              <TenantProvider scope={SCOPE}>
                <AppearanceProvider defaults={APPEARANCE}>
                  <ShellSlotsProvider slots={{}}>
                    <RouterProvider router={router} />
                  </ShellSlotsProvider>
                </AppearanceProvider>
              </TenantProvider>
            </BackendProvider>
          </QueryClientProvider>
        </MantineEmotionProvider>
      </MantineProvider>
    );
    await router.load();
  });
}

/** Lets the page settle until the check passes. */
const settle = (check: () => void) =>
  vi.waitFor(async () => {
    await act(() => new Promise((resolve) => setTimeout(resolve)));
    check();
  });

const titles = () =>
  [...container.querySelectorAll('h2')].map((title) => title.textContent);

const buttons = () => [...container.querySelectorAll('button')];

describe("a subdagboard's side, when its dagboard can't be read", () => {
  it("says a dagboard the backend doesn't have isn't found, at once", async () => {
    const get = vi
      .fn<DagboardRepository['get']>()
      .mockRejectedValue(
        errorResponse({ code: Code.NOT_FOUND, message: 'no', details: [] })
      );
    await renderSubdagboard(get);

    await settle(() => expect(titles()).toEqual(['other not found']));
    expect(container.textContent).toContain('404');
    expect(get).toHaveBeenCalledOnce();
  });

  it("says a dagboard it couldn't read couldn't be opened, with the backend's reason, and reads it again on Try again", async () => {
    const get = vi.fn<DagboardRepository['get']>().mockRejectedValue(
      errorResponse({
        code: Code.UNAVAILABLE,
        message: 'The service is unavailable',
        details: [],
      })
    );
    await renderSubdagboard(get);

    await settle(() => expect(titles()).toEqual(["Couldn't open other"]));
    expect(container.textContent).toContain('The service is unavailable');
    expect(container.textContent).not.toContain('404');
    expect(container.textContent).not.toContain('renamed or deleted');
    // the first read, and the 3 tries again
    expect(get).toHaveBeenCalledTimes(4);

    // this time the backend says it isn't there
    get.mockRejectedValue(
      errorResponse({ code: Code.NOT_FOUND, message: 'no', details: [] })
    );
    const tryAgain = buttons().find((button) =>
      button.textContent?.includes('Try again')
    );
    expect(tryAgain).toBeDefined();
    await act(async () => tryAgain!.click());

    await settle(() => expect(titles()).toEqual(['other not found']));
    expect(get).toHaveBeenCalledTimes(5);
  });

  it("says why when the browser can't reach the backend, as offline", async () => {
    const get = vi
      .fn<DagboardRepository['get']>()
      .mockRejectedValue(new TypeError('Failed to fetch'));
    await renderSubdagboard(get);

    await settle(() => expect(titles()).toEqual(["Couldn't open other"]));
    expect(container.textContent).toContain(
      "The app couldn't reach the server, as when you're offline. Check your connection, then try again."
    );
  });
});
