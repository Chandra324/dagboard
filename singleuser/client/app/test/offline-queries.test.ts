// @vitest-environment jsdom
// The app's queries and mutations go to the monoserver, in a worker of the page, so they run
// while the browser is offline, as the router the app starts with sets up.
import { queryClient } from '@microquant/ui-core/core/utils/queryClient.tsx';
import { MutationObserver, onlineManager } from '@tanstack/react-query';
import { afterEach, describe, expect, it } from 'vitest';
import '../src/router.tsx';

// What `work` gives, or 'paused' where it hasn't settled in a moment
const settled = <T>(work: Promise<T>): Promise<T | 'paused'> =>
  Promise.race([work, new Promise<'paused'>((resolve) => setTimeout(() => resolve('paused'), 200))]);

describe("the app's query client offline", () => {
  afterEach(() => {
    onlineManager.setOnline(true);
    queryClient.clear();
  });

  it('runs a query that starts once the browser has gone offline', async () => {
    onlineManager.setOnline(false);
    expect(await settled(queryClient.fetchQuery({ queryKey: ['offline-check'], queryFn: () => Promise.resolve('read') }))).toBe('read');
  });

  it('runs a mutation that starts once the browser has gone offline', async () => {
    onlineManager.setOnline(false);
    const save = new MutationObserver(queryClient, { mutationFn: () => Promise.resolve('saved') });
    expect(await settled(save.mutate())).toBe('saved');
  });

  it('keeps the shell\'s other defaults', () => {
    expect(queryClient.getDefaultOptions().queries).toMatchObject({ staleTime: 5 * 60 * 1000, refetchOnWindowFocus: false, networkMode: 'always' });
  });
});
