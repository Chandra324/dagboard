// @vitest-environment jsdom
// A save under a name its place has a dagboard with already: Duplicate dagboard, and a
// rename in the toolbar's breadcrumb, ask before they replace that dagboard, and a save in place
// replaces the dagboard as before.

// First, so its mock of Iconify comes before any module that imports Iconify
import {
  button,
  click,
  connect,
  handle,
  isDirty,
  openPage,
  showView,
  toolbar,
  unsaved,
  waitForPage,
} from './DashboardPage.testing.tsx';
import { act } from 'react';
import { modals } from '@mantine/modals';
import { notifications } from '@mantine/notifications';
import type { DagboardRef } from '@microquant/api-core';
import type { DagboardJson } from '@microquant/contracts/shared/dagboard';
import settingsAndLayouts from '@microquant/model/dashboards/utils/converters/dashboard-converter/mocks/lossless/settings-and-layouts.json';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { FakeStreamCall } from '../core/backend/fake-compute-stream.ts';
import useLayoutStore from '../core/hooks/useLayoutStore.ts';

const STORED = settingsAndLayouts as unknown as DagboardJson;

const tour = (id: string) =>
  document.querySelector<HTMLElement>(`[data-tour='${id}']`);
const modal = () =>
  document.querySelector<HTMLElement>('.mantine-Modal-content');
const nameInput = () =>
  document.querySelector<HTMLInputElement>(
    "input[data-tour='save-dashboard-name-input']"
  )!;

const type = (input: HTMLInputElement, value: string) =>
  act(() => {
    Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value'
    )!.set!.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });

// Ends each run the page started since the last call, as the first one ends, with node 2 picking
// the subdagboard
function endRuns(calls: FakeStreamCall[]) {
  for (const call of calls.slice(ended.get(calls) ?? 1)) {
    act(() => {
      call.send({ computationUuid: 'c-2' }, { results: { id: 2 } });
      call.end();
    });
  }
  ended.set(calls, calls.length);
}
const ended = new WeakMap<FakeStreamCall[], number>();

// The page, over a repository whose place has the dagboard and those `others` names, and that
// saves each put
async function openOver(others: string[]) {
  const there = new Set(['prices', ...others]);
  const get = vi.fn(async ({ id }: DagboardRef) => {
    if (!there.has(id)) {
      throw new Response('{"code":5,"message":"not found"}', { status: 404 });
    }
    return { dagboard: STORED };
  });
  const put = vi.fn(async () => undefined);
  const opened = await openPage({ dagboardRepository: { get, put } });
  return { ...opened, get, put };
}

// The dialog's Save, or another of its buttons
const submit = (id = 'save-dashboard-form-save-button') => click(tour(id)!);

// Waits for the saves, with the runs a save waits for ended
const saved = (calls: FakeStreamCall[], put: () => void, times = 1) =>
  waitForPage(() => {
    endRuns(calls);
    expect(put).toHaveBeenCalledTimes(times);
  });

describe('a save under a name its place has a dagboard with already', () => {
  afterEach(() => {
    act(() => useLayoutStore.getState().setDashboardEditMode(undefined));
    act(() => modals.closeAll());
  });

  it("Duplicate dagboard asks before it replaces a copy saved before, and replaces it once the user chooses Replace it", async () => {
    const { calls, put } = await openOver(['prices copy']);
    await click(button('More'));
    await waitForPage(() =>
      expect(tour('dagboard-more-duplicate')).not.toBeNull()
    );
    await click(tour('dagboard-more-duplicate')!);
    await waitForPage(() => expect(nameInput().value).toBe('prices copy'));

    await submit();
    await waitForPage(() =>
      expect(modal()?.textContent).toContain(
        'A dagboard called prices copy exists already.'
      )
    );
    expect(put).not.toHaveBeenCalled();

    await submit('save-dashboard-form-replace-button');
    await saved(calls, put);
    expect(put).toHaveBeenCalledWith(
      { org: 'local', bucket: 'mine', id: 'prices copy' },
      expect.anything(),
      expect.anything()
    );
  });

  it('Duplicate under a name no dagboard has saves it, and refuses to replace one saved there meanwhile, and says so', async () => {
    const shown = vi.spyOn(notifications, 'show');
    const { calls, put } = await openOver([]);
    // Saved elsewhere since the dialog asked: the store refuses to replace it
    put.mockRejectedValueOnce(
      new Response('{"code":6,"message":"exists"}', { status: 409 })
    );
    await click(button('More'));
    await waitForPage(() =>
      expect(tour('dagboard-more-duplicate')).not.toBeNull()
    );
    await click(tour('dagboard-more-duplicate')!);
    await waitForPage(() => expect(nameInput().value).toBe('prices copy'));

    await submit();
    await saved(calls, put);
    expect(put).toHaveBeenCalledWith(
      { org: 'local', bucket: 'mine', id: 'prices copy' },
      expect.anything(),
      expect.anything(),
      { disallowOverwrite: true }
    );
    await waitForPage(() =>
      expect(shown).toHaveBeenCalledWith(
        expect.objectContaining({
          message: 'A dagboard called prices copy exists already.',
        })
      )
    );
  });

  it('a rename in the breadcrumb asks before it replaces the dagboard with the name typed', async () => {
    const { calls, put } = await openOver(['Alpha']);
    await click(button('Edit'));
    const name = toolbar()!.querySelector<HTMLInputElement>(
      "input[data-tour='dagboard-toolbar-name']"
    )!;
    type(name, 'Alpha');
    act(() => {
      name.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })
      );
    });
    await waitForPage(() => expect(nameInput().value).toBe('Alpha'));

    await submit();
    await waitForPage(() =>
      expect(modal()?.textContent).toContain(
        'A dagboard called Alpha exists already.'
      )
    );
    expect(put).not.toHaveBeenCalled();

    // Another name: the dialog no longer says it, and saves
    type(nameInput(), 'Beta');
    await waitForPage(() =>
      expect(modal()?.textContent).not.toContain('exists already')
    );
    expect(tour('save-dashboard-form-replace-button')).toBeNull();
    await submit();
    await saved(calls, put);
    expect(put).toHaveBeenCalledWith(
      { org: 'local', bucket: 'mine', id: 'Beta' },
      expect.anything(),
      expect.anything(),
      { disallowOverwrite: true }
    );
  });

  it('Save under its own name replaces the dagboard, as before, without asking', async () => {
    const { calls, get, put } = await openOver([]);
    await click(button('Edit'));
    await showView('Split');
    await waitForPage(() => expect(handle(5, 'source')).not.toBeNull());
    await connect(5, 3);
    await waitForPage(() => expect(isDirty()).toBe(true));
    get.mockClear();

    await click(
      unsaved()!.querySelector("[data-tour='save-dashboard-button']")!
    );
    await waitForPage(() => expect(nameInput().value).toBe('prices'));
    await submit();
    await saved(calls, put);
    expect(get).not.toHaveBeenCalled();
    expect(put).toHaveBeenCalledWith(
      { org: 'local', bucket: 'mine', id: 'prices' },
      expect.anything(),
      expect.anything()
    );
  });
});
