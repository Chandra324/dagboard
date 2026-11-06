import { QueryClient, QueryObserver } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';

import {
  refreshImported,
  refreshImportedSettings,
} from './imported-queries.ts';

describe('refreshImported', () => {
  it('drops what an import wrote that nothing shows, and reads again what is shown', async () => {
    const queryClient = new QueryClient();
    const unrelated = ['settings'];
    for (const queryKey of [
      ['dashboard-search-data', 'acme'],
      ['dashboard', 'acme', 'shared', 'prices'],
      ['dashboard-snapshot', 'acme', 'shared', 'prices'],
      ['dashboard-preview', 'acme', 'shared', 'prices'],
      ['functions'],
      ['function', 'shared/fit'],
      unrelated,
    ]) {
      queryClient.setQueryData(queryKey, 'before');
    }
    // The page shows one dagboard's snapshot
    const shown = ['dashboard-snapshot', 'acme', 'shared', 'rates'];
    const read = vi.fn(async () => 'after');
    const unsubscribe = new QueryObserver(queryClient, {
      queryKey: shown,
      queryFn: read,
      staleTime: Infinity,
    }).subscribe(() => undefined);
    await vi.waitFor(() =>
      expect(queryClient.getQueryData(shown)).toBe('after')
    );

    refreshImported(queryClient);

    await vi.waitFor(() => expect(read).toHaveBeenCalledTimes(2));
    expect(
      queryClient
        .getQueryCache()
        .getAll()
        .map(({ queryKey }) => queryKey)
    ).toEqual([unrelated, shown]);
    unsubscribe();
  });
});

describe('refreshImportedSettings', () => {
  it("reads the user's settings again", async () => {
    const queryClient = new QueryClient();
    const read = vi.fn(async () => 'after');
    const unsubscribe = new QueryObserver(queryClient, {
      queryKey: ['user-settings'],
      queryFn: read,
      staleTime: Infinity,
    }).subscribe(() => undefined);
    await vi.waitFor(() =>
      expect(queryClient.getQueryData(['user-settings'])).toBe('after')
    );

    refreshImportedSettings(queryClient);

    await vi.waitFor(() => expect(read).toHaveBeenCalledTimes(2));
    unsubscribe();
  });
});
