// @vitest-environment jsdom
// jsdom provides the browser globals that React, Mantine and the router read.
import { act, forwardRef } from 'react';
import { MantineProvider } from '@mantine/core';
import { emotionTransform, MantineEmotionProvider } from '@mantine/emotion';
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PRIVATE_BUCKET, ROOT_ORG } from '@microquant/contracts/names';

import {
  ShellSlotsProvider,
  type ShellSlots,
} from '../../core/layouts/main-layout/ShellSlots.tsx';
import type { Scope } from '../../core/tenant/scope.ts';
import { TenantProvider } from '../../core/tenant/TenantProvider.tsx';
import { NoDagboardFound } from './NoDagboardFound.tsx';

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
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

async function renderNotFound(
  org: string,
  bucket: string,
  slots: ShellSlots = {}
) {
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => (
        <NoDagboardFound
          org={org}
          bucket={bucket}
          dashboardId="prices"
          withBackButton
        />
      ),
    }),
    history: createMemoryHistory({ initialEntries: ['/'] }),
  });

  await act(async () => {
    root.render(
      <MantineProvider stylesTransform={emotionTransform}>
        <MantineEmotionProvider>
          <TenantProvider scope={SCOPE}>
            <ShellSlotsProvider slots={slots}>
              <RouterProvider router={router} />
            </ShellSlotsProvider>
          </TenantProvider>
        </MantineEmotionProvider>
      </MantineProvider>
    );
    await router.load();
  });
}

// The page's headings, by role, as a screen reader lists them
const titles = () =>
  [...container.querySelectorAll('h1, h2, h3, h4, h5, h6, [role="heading"]')]
    .filter((title) => title.closest('[aria-hidden="true"]') === null)
    .map((title) => title.textContent);

const reasons = () =>
  [...container.querySelectorAll('li')].map((reason) => reason.textContent);

describe('the page for a dagboard that is not found', () => {
  it("names the user's own dagboard alone in its one heading, with reasons that name no bucket, org or permissions", async () => {
    await renderNotFound(ROOT_ORG, PRIVATE_BUCKET);

    expect(titles()).toEqual(['prices not found']);
    expect(container.textContent).toContain('404');
    expect(reasons()).toEqual([
      'The name is wrong, or the dagboard was renamed or deleted',
      "It's kept in a source that was removed or isn't connected",
      "It was made in another browser, whose dagboards aren't here",
    ]);
    expect(container.textContent).not.toMatch(/bucket/i);
    // Home, and the user's dagboards, where it may be under another name
    expect(
      [...container.querySelectorAll('button')].map(
        (button) => button.textContent
      )
    ).toEqual(['Go home', 'Your dagboards']);
    expect(container.textContent).not.toContain('permissions');
    expect(container.textContent).not.toContain('org');
  });

  it('names the bucket of a dagboard in another one', async () => {
    await renderNotFound(ROOT_ORG, 'shared');

    expect(titles()).toEqual(['shared/prices not found']);
  });

  it('names the org too of a dagboard in another org', async () => {
    await renderNotFound('acme', 'shared');

    expect(titles()).toEqual(['acme/shared/prices not found']);
  });

  it("lists the edition's reasons alone, for the dagboard it looked for", async () => {
    const dagboardNotFoundReasons = vi.fn(() => [
      'Invalid permissions',
      'Incorrect bucket (shared)',
    ]);
    await renderNotFound('acme', 'shared', { dagboardNotFoundReasons });

    expect(dagboardNotFoundReasons).toHaveBeenCalledWith({
      bucket: 'shared',
      name: 'prices',
      privateBucket: PRIVATE_BUCKET,
    });
    expect(reasons()).toEqual([
      'Invalid permissions',
      'Incorrect bucket (shared)',
    ]);
  });
});
