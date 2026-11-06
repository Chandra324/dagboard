// @vitest-environment jsdom
// jsdom provides the browser globals that React reads.
import { act } from 'react';
import type { WorkspaceChanges } from '@microquant/api-core';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createRoot } from 'react-dom/client';
import { describe, expect, it, vi } from 'vitest';

import { BackendProvider } from '../backend/BackendProvider.tsx';
import { fakeBackend } from '../backend/fake-backend.ts';
import { refreshChanged, StorageChanges } from './storage-changes.ts';

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

describe('StorageChanges', () => {
  it("reads again the bricks that changed under the page, and all of them once the backend listens, until it's unmounted", () => {
    const queryClient = new QueryClient();
    const invalidated = vi.spyOn(queryClient, 'invalidateQueries');
    let tell: ((changes: WorkspaceChanges) => void) | undefined;
    const stop = vi.fn();
    const onChange = vi.fn((changed: (changes: WorkspaceChanges) => void) => {
      tell = changed;
      return stop;
    });
    const root = createRoot(document.createElement('div'));
    act(() =>
      root.render(
        <QueryClientProvider client={queryClient}>
          <BackendProvider backend={fakeBackend({ storage: { onChange } })}>
            <StorageChanges />
          </BackendProvider>
        </QueryClientProvider>
      )
    );
    const keys = () =>
      invalidated.mock.calls.map(([filters]) => filters?.queryKey);

    tell!({ bricks: [], all: true });
    expect(keys()).toEqual([
      ['dashboard-search-data'],
      ['dashboard'],
      ['functions'],
      ['function'],
    ]);
    invalidated.mockClear();
    tell!({ bricks: ['_private/double'] });
    expect(keys()).toEqual([['functions'], ['function', '_private/double']]);
    invalidated.mockClear();
    tell!({ bricks: [] });
    expect(keys()).toEqual([]);

    act(() => root.unmount());
    expect(stop).toHaveBeenCalledOnce();
    expect(onChange).toHaveBeenCalledOnce();
  });

  it('reads again the dagboards that changed under the page, by their buckets and ids, and the Dagboards list, and all of them once the backend listens', () => {
    const queryClient = new QueryClient();
    const keys = {
      prices: ['dashboard', 'local', 'mine', 'Prices'],
      other: ['dashboard', 'local', 'mine', 'Other'],
      list: ['dashboard-search-data', 'local'],
      brick: ['function', '_private/double'],
    };
    const invalidated = () =>
      Object.entries(keys)
        .filter(([, key]) => queryClient.getQueryState(key)?.isInvalidated)
        .map(([name]) => name);
    const reset = () => {
      for (const key of Object.values(keys)) queryClient.setQueryData(key, {});
    };

    reset();
    refreshChanged(queryClient, { bricks: [], dagboards: ['mine/Prices'] });
    expect(invalidated()).toEqual(['prices', 'list']);
    reset();
    refreshChanged(queryClient, { bricks: [], dagboards: [], all: true });
    expect(invalidated()).toEqual(['prices', 'other', 'list', 'brick']);
    reset();
    refreshChanged(queryClient, { bricks: ['_private/double'] });
    expect(invalidated()).toEqual(['brick']);
    reset();
    refreshChanged(queryClient, { bricks: [], dagboards: ['rates/FX'] });
    expect(invalidated()).toEqual(['list']);
  });

  it('reads again the sources, and all the bricks and dagboards they show, once they changed elsewhere', () => {
    const queryClient = new QueryClient();
    const keys = {
      sources: ['workspace-sources'],
      dagboard: ['dashboard', 'local', 'rates', 'FX'],
      list: ['dashboard-search-data', 'local'],
      bricks: ['functions'],
      brick: ['function', 'rates/fx.convert'],
      settings: ['user-settings'],
    };
    for (const key of Object.values(keys)) queryClient.setQueryData(key, {});
    refreshChanged(queryClient, { bricks: [], dagboards: [], sources: true });
    // Read again, or dropped where nothing shows them
    expect(
      Object.entries(keys)
        .filter(
          ([, key]) => queryClient.getQueryState(key)?.isInvalidated ?? true
        )
        .map(([name]) => name)
    ).toEqual(['sources', 'dagboard', 'list', 'bricks', 'brick']);
  });

  it('lists the widget packages, their sources and the publishers allowed again, once they changed elsewhere', () => {
    const queryClient = new QueryClient();
    const keys = {
      installed: ['installed-widgets'],
      sources: ['package-sources'],
      publishers: ['allowed-publishers'],
      bricks: ['functions'],
    };
    const invalidated = () =>
      Object.entries(keys)
        .filter(([, key]) => queryClient.getQueryState(key)?.isInvalidated)
        .map(([name]) => name);
    for (const key of Object.values(keys)) queryClient.setQueryData(key, []);
    refreshChanged(queryClient, { bricks: [] });
    expect(invalidated()).toEqual([]);
    refreshChanged(queryClient, { bricks: [], widgets: true });
    expect(invalidated()).toEqual(['installed', 'sources', 'publishers']);
  });

  it("reads the storage's status again once it changed under the page, as when a sync stopped for the user's word", () => {
    const queryClient = new QueryClient();
    const status = ['workspace-storage'];
    queryClient.setQueryData(status, { location: 'folder' });
    refreshChanged(queryClient, { bricks: [] });
    expect(queryClient.getQueryState(status)?.isInvalidated).toBe(false);
    refreshChanged(queryClient, { bricks: [], status: true });
    expect(queryClient.getQueryState(status)?.isInvalidated).toBe(true);
  });
});
