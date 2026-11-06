// @vitest-environment jsdom
// jsdom provides the browser globals that React, Mantine and the router read.
import { act } from 'react';
import { MantineProvider } from '@mantine/core';
import { emotionTransform, MantineEmotionProvider } from '@mantine/emotion';
import { QueryClientProvider } from '@tanstack/react-query';
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { DefaultAppearance } from '../appearance/Appearance.types.ts';
import { AppearanceProvider } from '../appearance/AppearanceProvider.tsx';
import { BackendProvider } from '../backend/BackendProvider.tsx';
import { fakeBackend } from '../backend/fake-backend.ts';
import useOverlayStore from '../hooks/useOverlayStore.ts';
import { ShellSlotsProvider } from '../layouts/main-layout/ShellSlots.tsx';
import type { Scope } from '../tenant/scope.ts';
import { TenantProvider } from '../tenant/TenantProvider.tsx';
import { openSettings } from '../user-settings/openSettings.ts';
import { queryClient } from '../utils/queryClient.tsx';
import { CombinedOverlays, REMOVED_STORAGE_KEYS } from './CombinedOverlays.tsx';

// The overlays this test doesn't use
vi.mock('./spotlight/AppSpotlight.tsx', () => ({
  AppSpotlight: () => null,
}));
// A stand-in, to see when the dialog mounts
vi.mock('../user-settings/SettingsDialog.tsx', () => ({
  default: () => <div data-testid="settings-dialog" />,
}));

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const NO_ORGS: Scope = {
  org: 'local',
  rootOrg: 'local',
  privateBucket: 'mine',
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

const APPEARANCE: DefaultAppearance = {
  fields: [],
  branding: {
    name: 'Edition',
    title: 'Edition',
    logo: { light: '/light.svg', dark: '/dark.svg' },
  },
};

// A user with no settings and no appearance saved
const BACKEND = fakeBackend({
  settingsRepository: {
    getUserSettings: async () => ({}),
    getAppearance: async () => {
      throw new Response('{"code":5}', { status: 404 });
    },
  },
});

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
  queryClient.clear();
  useOverlayStore.setState({ activeOverlay: null });
  localStorage.clear();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

async function renderOverlays() {
  const rootRoute = createRootRoute({ component: CombinedOverlays });
  const router = createRouter({
    routeTree: rootRoute,
    history: createMemoryHistory({ initialEntries: ['/'] }),
  });
  await act(async () => {
    root.render(
      <QueryClientProvider client={queryClient}>
        <MantineProvider stylesTransform={emotionTransform}>
          <MantineEmotionProvider>
            <TenantProvider scope={NO_ORGS}>
              <BackendProvider backend={BACKEND}>
                <ShellSlotsProvider slots={{}}>
                  <AppearanceProvider defaults={APPEARANCE}>
                    <RouterProvider router={router} />
                  </AppearanceProvider>
                </ShellSlotsProvider>
              </BackendProvider>
            </TenantProvider>
          </MantineEmotionProvider>
        </MantineProvider>
      </QueryClientProvider>
    );
    await router.load();
  });
}

describe('the overlays', () => {
  it('clear what the removed walkthroughs kept in localStorage, and leave the rest', async () => {
    REMOVED_STORAGE_KEYS.forEach((key) => localStorage.setItem(key, '{}'));
    localStorage.setItem('kept', '1');

    await renderOverlays();

    expect(REMOVED_STORAGE_KEYS).toHaveLength(3);
    for (const key of REMOVED_STORAGE_KEYS) {
      expect(localStorage.getItem(key)).toBeNull();
    }
    expect(localStorage.getItem('kept')).toBe('1');
  });

  it('mount the Settings dialog once it is first opened, and keep it', async () => {
    await renderOverlays();
    const dialog = () =>
      container.querySelector('[data-testid="settings-dialog"]');
    expect(dialog()).toBeNull();

    await act(async () => openSettings('storage'));
    await vi.waitFor(() => expect(dialog()).not.toBeNull());

    await act(async () => useOverlayStore.getState().setActiveOverlay(null));
    expect(dialog()).not.toBeNull();
  });
});
