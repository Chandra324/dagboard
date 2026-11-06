// @vitest-environment jsdom
// jsdom provides the browser globals that React reads.
import { act } from 'react';
import type { Backend } from '@microquant/api-core';
import {
  createMemoryHistory,
  createRootRouteWithContext,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { BackendProvider, useBackend } from './BackendProvider.tsx';

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let backends: Backend[];

function BackendProbe() {
  backends.push(useBackend());
  return null;
}

beforeEach(() => {
  root = createRoot(document.createElement('div'));
  backends = [];
});

afterEach(() => {
  act(() => root.unmount());
  vi.restoreAllMocks();
});

describe('useBackend', () => {
  it('returns the backend the provider supplies', () => {
    const backend = {
      runtimeCatalog: { list: async () => [] },
    } as unknown as Backend;

    act(() =>
      root.render(
        <BackendProvider backend={backend}>
          <BackendProbe />
        </BackendProvider>
      )
    );

    expect(backends).toEqual([backend]);
    expect(backends[0]).toBe(backend);
  });

  it('throws without a provider', () => {
    // React logs the error it rethrows
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    expect(() => act(() => root.render(<BackendProbe />))).toThrow(
      'Missing BackendProvider in the tree'
    );
  });
});

describe('the router context', () => {
  it('gives loaders the backend that RouterProvider supplies', async () => {
    // As studio's router does, until its providers supply the backend
    const backend = { assistant: {} } as unknown as Backend;
    const loaded: Backend[] = [];
    const router = createRouter({
      routeTree: createRootRouteWithContext<{ backend: Backend }>()({
        loader: ({ context }) => {
          loaded.push(context.backend);
        },
      }),
      history: createMemoryHistory({ initialEntries: ['/'] }),
      context: { backend: undefined! },
    });

    await act(async () => {
      root.render(<RouterProvider router={router} context={{ backend }} />);
    });

    expect(loaded.length).toBeGreaterThan(0);
    expect(loaded.every((b) => b === backend)).toBe(true);
  });
});
