// @vitest-environment jsdom
// An open dagboard whose stored one changes under the page, as the assistant, a sync or
// another tab saves it: the page follows it with no unsaved changes, and says so under some, and
// Save never writes over a change it wasn't told of.

// First, so its mock of Iconify comes before any module that imports Iconify
import {
  button,
  click,
  connect,
  container,
  handle,
  isDirty,
  openPage,
  showView,
  unsaved,
  waitForPage,
} from './DashboardPage.testing.tsx';
import { act } from 'react';
import { modals } from '@mantine/modals';
import { notifications } from '@mantine/notifications';
import type { DagboardJson } from '@microquant/contracts/shared/dagboard';
import settingsAndLayouts from '@microquant/model/dashboards/utils/converters/dashboard-converter/mocks/lossless/settings-and-layouts.json';
import type { QueryClient } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { FakeStreamCall } from '../core/backend/fake-compute-stream.ts';
import useLayoutStore from '../core/hooks/useLayoutStore.ts';
import type { LoadedDagboard } from './hooks/useDashboard.ts';

const KEY = ['dashboard', 'local', 'mine', 'prices'];
const STORED = settingsAndLayouts as unknown as DagboardJson;
// The dagboard as it was saved elsewhere: its first tab renamed
const ELSEWHERE: DagboardJson = {
  ...STORED,
  tabs: STORED.tabs!.map((tab, i) =>
    i === 0 ? { ...tab, name: 'Lower case' } : tab
  ),
};

const banner = () =>
  container.querySelector<HTMLElement>(
    "[data-testid='dagboard-changed-elsewhere']"
  );
const tour = (id: string) =>
  document.querySelector<HTMLElement>(`[data-tour='${id}']`);
const modal = () =>
  document.querySelector<HTMLElement>('.mantine-Modal-content');

// Ends each run the page started since the last call, as the first one ends, with node 2 picking
// the subdagboard
function endRuns(calls: FakeStreamCall[]) {
  for (const call of calls.slice(ended.get(calls) ?? 0)) {
    act(() => {
      call.send({ computationUuid: 'c-2' }, { results: { id: 2 } });
      call.end();
    });
  }
  ended.set(calls, calls.length);
}
const ended = new WeakMap<FakeStreamCall[], number>();

// The stored dagboard as the page reads it again, as after the assistant's answer or a sync
const readAgain = (queryClient: QueryClient, loaded: LoadedDagboard) =>
  act(() => {
    queryClient.setQueryData<LoadedDagboard>(KEY, loaded);
  });

// An unsaved change: a wire drawn in the graph, while Edit is on
async function change() {
  await click(button('Edit'));
  await showView('Split');
  await waitForPage(() => expect(handle(5, 'source')).not.toBeNull());
  await connect(5, 3);
  await waitForPage(() => expect(isDirty()).toBe(true));
}

// Save, from the unsaved changes, and its dialog's Save, with the runs the save waits for ended
async function save(calls: FakeStreamCall[]) {
  await click(unsaved()!.querySelector("[data-tour='save-dashboard-button']")!);
  await waitForPage(() =>
    expect(tour('save-dashboard-form-save-button')).not.toBeNull()
  );
  await click(tour('save-dashboard-form-save-button')!);
  // The dialog stays open until the save, which waits for the runs, ends
  await waitForPage(() => {
    endRuns(calls);
    expect(modal()).toBeNull();
  });
}

describe('a dagboard that changes under the page', () => {
  afterEach(() => {
    act(() => useLayoutStore.getState().setDashboardEditMode(undefined));
    act(() => modals.closeAll());
  });

  it('shows the stored dagboard once it changes, while the page has no unsaved changes', async () => {
    const { queryClient, calls } = await openPage();
    expect(container.textContent).not.toContain('Lower case');

    readAgain(queryClient, { dashboard: ELSEWHERE, version: 'v2' });
    // It computes what changed, and shows it
    await waitForPage(() => expect(calls).toHaveLength(2));
    ended.set(calls, 1);
    endRuns(calls);
    await waitForPage(() =>
      expect(container.textContent).toContain('Lower case')
    );
    expect(banner()).toBeNull();
  });

  it('keeps the unsaved changes and says so, until the user loads the stored dagboard', async () => {
    const { queryClient } = await openPage();
    await change();

    readAgain(queryClient, { dashboard: ELSEWHERE, version: 'v2' });
    await waitForPage(() => expect(banner()).not.toBeNull());
    expect(banner()!.textContent).toContain('This dagboard changed elsewhere');
    expect(container.textContent).not.toContain('Lower case');
    expect(isDirty()).toBe(true);

    await click(
      container.querySelector("[data-testid='load-saved-dagboard']")!
    );
    await waitForPage(() =>
      expect(container.textContent).toContain('Lower case')
    );
    expect(banner()).toBeNull();
    await waitForPage(() => expect(isDirty()).toBe(false));
  });

  it("refuses a save over a stored dagboard that changed and wasn't read, says so, and saves over it once the user keeps the changes", async () => {
    const get = vi
      .fn()
      .mockResolvedValueOnce({ dagboard: STORED, version: 'v1' })
      .mockResolvedValue({ dagboard: ELSEWHERE, version: 'v2' });
    const put = vi.fn().mockResolvedValue({ version: 'v3' });
    const shown = vi.spyOn(notifications, 'show');
    const { calls } = await openPage({ dagboardRepository: { get, put } });
    ended.set(calls, 1);
    await change();

    // The save reads the stored dagboard first, which isn't the version the changes are based on
    await save(calls);
    await waitForPage(() => {
      endRuns(calls);
      expect(banner()).not.toBeNull();
    });
    expect(put).not.toHaveBeenCalled();
    expect(shown).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Error: The dagboard wasn't saved",
      })
    );
    expect(isDirty()).toBe(true);

    // Keep my edits: Save writes over the version kept, and the page shows what it saved
    await click(
      container.querySelector("[data-testid='keep-dagboard-edits']")!
    );
    expect(banner()).toBeNull();
    await save(calls);
    await waitForPage(() => {
      endRuns(calls);
      expect(put).toHaveBeenCalledOnce();
    });
    expect(put.mock.calls[0]![0]).toEqual({
      org: 'local',
      bucket: 'mine',
      id: 'prices',
    });
    expect(put.mock.calls[0]![1].tabs[0].name).toBe('Upper case');
    await waitForPage(() => expect(isDirty()).toBe(false));
    expect(banner()).toBeNull();
    expect(container.textContent).not.toContain('Lower case');
  });
});
