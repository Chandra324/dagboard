// @vitest-environment jsdom
// The tab a dagboard shows goes on showing when the page reads the dagboard again or puts it back
// as it was saved: after Save, after Discard changes, and once it follows a change made elsewhere.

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
import type { DagboardJson } from '@microquant/contracts/shared/dagboard';
import settingsAndLayouts from '@microquant/model/dashboards/utils/converters/dashboard-converter/mocks/lossless/settings-and-layouts.json';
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

const tour = (id: string) =>
  document.querySelector<HTMLElement>(`[data-tour='${id}']`);
const modal = () =>
  document.querySelector<HTMLElement>('.mantine-Modal-content');
const selected = () =>
  document.querySelector("[role='tab'][aria-selected='true']")?.textContent;
const tabNamed = (name: string) =>
  [...document.querySelectorAll<HTMLElement>("[role='tab']")].find(
    (tab) => tab.textContent === name
  )!;

// Ends each run the page started since the last call, with node 2 picking the subdagboard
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

// An unsaved change made with the "Echo" tab shown: a wire drawn in the graph, while Edit is on
async function changeOnEcho() {
  await click(button('Edit'));
  await showView('Split');
  await waitForPage(() => expect(handle(5, 'source')).not.toBeNull());
  await click(tabNamed('Echo'));
  await connect(5, 3);
  await waitForPage(() => expect(isDirty()).toBe(true));
  expect(selected()).toBe('Echo');
}

describe('the tab a dagboard shows', () => {
  afterEach(() => {
    act(() => useLayoutStore.getState().setDashboardEditMode(undefined));
    act(() => modals.closeAll());
  });

  it('goes on showing after Save', async () => {
    const get = vi.fn().mockResolvedValue({ dagboard: STORED, version: 'v1' });
    const put = vi.fn().mockResolvedValue({ version: 'v2' });
    const { calls } = await openPage({ dagboardRepository: { get, put } });
    ended.set(calls, 1);
    await changeOnEcho();

    await click(
      unsaved()!.querySelector("[data-tour='save-dashboard-button']")!
    );
    await waitForPage(() =>
      expect(tour('save-dashboard-form-save-button')).not.toBeNull()
    );
    await click(tour('save-dashboard-form-save-button')!);
    await waitForPage(() => {
      endRuns(calls);
      expect(put).toHaveBeenCalledOnce();
      expect(modal()).toBeNull();
      expect(isDirty()).toBe(false);
    });
    await waitForPage(() => {
      endRuns(calls);
      expect(selected()).toBe('Echo');
    });
  });

  it('goes on showing after Discard changes', async () => {
    const { calls } = await openPage();
    ended.set(calls, 1);
    await changeOnEcho();

    await click(
      unsaved()!.querySelector("[data-tour='dagboard-unsaved-discard']")!
    );
    await waitForPage(() => expect(isDirty()).toBe(false));
    expect(selected()).toBe('Echo');
  });

  it('goes on showing once the page follows a change made elsewhere', async () => {
    const { queryClient, calls } = await openPage();
    await click(tabNamed('Echo'));

    act(() => {
      queryClient.setQueryData<LoadedDagboard>(KEY, {
        dashboard: ELSEWHERE,
        version: 'v2',
      });
    });
    await waitForPage(() => {
      ended.set(calls, ended.get(calls) ?? 1);
      endRuns(calls);
      expect(container.textContent).toContain('Lower case');
    });
    expect(selected()).toBe('Echo');
  });
});
