// For tests: renders shared code under the appearance and the theme, as an edition's root does, with
// fakes for what the providers read from the backend and the router.
import { act, type ReactNode } from 'react';
import type { AppearanceJson } from '@microquant/contracts/shared/settings';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { AnyRouter } from '@tanstack/react-router';
import { createRoot } from 'react-dom/client';
import { vi } from 'vitest';

import { BackendProvider } from '../backend/BackendProvider.tsx';
import { fakeBackend } from '../backend/fake-backend.ts';
import ThemeProvider from '../providers/ThemeProvider.tsx';
import type { Scope } from '../tenant/scope.ts';
import { TenantProvider } from '../tenant/TenantProvider.tsx';
import type { DefaultAppearance } from './Appearance.types.ts';
import { AppearanceProvider } from './AppearanceProvider.tsx';

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const SCOPE: Scope = {
  org: 'acme',
  rootOrg: 'acme',
  privateBucket: 'home',
  // unused here
  links: {} as Scope['links'],
};

// A router that never loads a page, so no page forces a theme
const ROUTER = { subscribe: () => () => undefined } as unknown as AnyRouter;

const READY = 'data-appearance-ready';

/**
 * Renders `ui` with `appearance` stored for the org, or nothing stored when it is left out, the
 * edition's `defaults`, and the user's `colorScheme`, under a `forcedTheme` if any. Resolves once the appearance has loaded and `ui` has rendered.
 */
export async function renderWithAppearance(
  ui: ReactNode,
  {
    defaults,
    appearance,
    colorScheme = 'light',
    forcedTheme,
  }: {
    defaults: DefaultAppearance;
    appearance?: AppearanceJson;
    colorScheme?: 'light' | 'dark';
    /** The theme ThemeProvider forces, as an AI client's. */
    forcedTheme?: 'light' | 'dark';
  }
) {
  // Mantine reads the browser's color scheme, and the appearance is kept in local storage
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
  localStorage.clear();

  const backend = fakeBackend({
    settingsRepository: {
      getUserSettings: async () => ({ siteAppearance: { colorScheme } }),
      getAppearance: async () => {
        if (appearance === undefined) {
          throw new Response('{"code":5}', { status: 404 });
        }
        return appearance;
      },
    },
  });
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);

  await act(async () =>
    root.render(
      <QueryClientProvider client={new QueryClient()}>
        <TenantProvider scope={SCOPE}>
          <BackendProvider backend={backend}>
            <AppearanceProvider defaults={defaults}>
              <ThemeProvider router={ROUTER} forcedTheme={forcedTheme}>
                <div {...{ [READY]: true }}>{ui}</div>
              </ThemeProvider>
            </AppearanceProvider>
          </BackendProvider>
        </TenantProvider>
      </QueryClientProvider>
    )
  );
  // Lets the fakes answer and the providers render
  await vi.waitFor(async () => {
    await act(() => new Promise((resolve) => setTimeout(resolve, 0)));
    if (container.querySelector(`[${READY}]`) === null) {
      throw new Error('the appearance has not loaded');
    }
  });

  return {
    container,
    unmount: () => {
      act(() => root.unmount());
      container.remove();
    },
  };
}
