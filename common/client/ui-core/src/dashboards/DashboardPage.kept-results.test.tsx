// @vitest-environment jsdom
// Keeping a dagboard's results with it follows the dagboard: the setting names the workspace's
// dagboards by their names alone, so a dagboard that moves out of the workspace, to the source
// whose bricks it uses, stops keeping them there, and a dagboard saved later under its name
// keeps none until the user says so.

// First, so its mock of Iconify comes before any module that imports Iconify
import {
  button,
  click,
  connect,
  handle,
  isDirty,
  openPage,
  showView,
  unsaved,
  waitForPage,
} from './DashboardPage.testing.tsx';
import { act } from 'react';
import { modals } from '@mantine/modals';
import { Code, type DagboardRef } from '@microquant/api-core';
import type { DagboardJson } from '@microquant/contracts/shared/dagboard';
import type { UserSettingsJson } from '@microquant/contracts/shared/settings';
import {
  CROSS_SOURCE,
  SOURCES_ERROR_DOMAIN,
  type Source,
} from '@microquant/contracts/sources';
import settingsAndLayouts from '@microquant/model/dashboards/utils/converters/dashboard-converter/mocks/lossless/settings-and-layouts.json';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { FakeStreamCall } from '../core/backend/fake-compute-stream.ts';
import useLayoutStore from '../core/hooks/useLayoutStore.ts';

const STORED = settingsAndLayouts as unknown as DagboardJson;

const WORKSPACE: Source = {
  namespace: 'workspace',
  kind: 'browser',
  title: 'Workspace',
  access: 'read-write',
  library: 'workspace',
  published: false,
  status: { writable: true },
};
const RATES: Source = {
  namespace: 'rates',
  kind: 'folder',
  title: 'Rates',
  access: 'read-write',
  library: 'rates',
  published: false,
  location: 'Rates',
  status: { writable: true },
};

// The workspace keeps the results of the dagboard the page shows, and another one's
const KEPT: UserSettingsJson = {
  siteAppearance: { styles: { committedResults: ['FX', 'prices'] } },
};

// The backend's refusal of a save whose dagboard uses the Rates source's brick
const crossSource = () =>
  new Response(
    JSON.stringify({
      code: Code.FAILED_PRECONDITION,
      message: '"prices" uses a brick from another source',
      details: [
        {
          '@type': 'type.googleapis.com/google.rpc.ErrorInfo',
          reason: CROSS_SOURCE,
          domain: SOURCES_ERROR_DOMAIN,
          metadata: { source: 'workspace', bricks: 'rates/fx.convert' },
        },
      ],
    }),
    { status: 400 }
  );

const tour = (id: string) =>
  document.querySelector<HTMLElement>(`[data-tour='${id}']`);
const moveButton = () =>
  document.querySelector<HTMLElement>("[data-testid='cross-source-move']");

// Ends each run the page started since the last call, as openPage ends the first, with node 2
// picking the subdagboard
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

describe('a dagboard whose results are kept, moved out of the workspace', () => {
  afterEach(() => {
    act(() => useLayoutStore.getState().setDashboardEditMode(undefined));
    act(() => modals.closeAll());
  });

  it("stops keeping them, and keeps the other dagboards'", async () => {
    // The workspace has the dagboard, and Rates none with its name
    const get = vi.fn(async ({ bucket }: DagboardRef) => {
      if (bucket !== 'mine') {
        throw new Response('{"code":5,"message":"not found"}', { status: 404 });
      }
      return { dagboard: STORED };
    });
    const put = vi
      .fn(async () => undefined)
      .mockRejectedValueOnce(crossSource());
    const del = vi.fn(async () => undefined);
    const { calls, saveUserSettings } = await openPage({
      dagboardRepository: { get, put, delete: del },
      workspaceSources: {
        list: async () => ({ sources: [WORKSPACE, RATES], kinds: ['folder'] }),
      },
      userSettings: KEPT,
    });
    await click(button('Edit'));
    await showView('Split');
    await waitForPage(() => expect(handle(5, 'source')).not.toBeNull());
    await connect(5, 3);
    await waitForPage(() => expect(isDirty()).toBe(true));

    await click(
      unsaved()!.querySelector("[data-tour='save-dashboard-button']")!
    );
    await waitForPage(() =>
      expect(tour('save-dashboard-form-save-button')).not.toBeNull()
    );
    await click(tour('save-dashboard-form-save-button')!);
    await waitForPage(() => {
      endRuns(calls);
      expect(moveButton()).not.toBeNull();
    });
    expect(moveButton()!.textContent).toBe('Move the dagboard to Rates');
    await click(moveButton()!);

    await waitForPage(() => {
      endRuns(calls);
      expect(del).toHaveBeenCalledWith({
        org: 'local',
        bucket: 'mine',
        id: 'prices',
      });
    });
    expect(put).toHaveBeenLastCalledWith(
      { org: 'local', bucket: 'rates', id: 'prices' },
      expect.anything(),
      expect.anything(),
      { disallowOverwrite: true }
    );
    await waitForPage(() =>
      expect(saveUserSettings).toHaveBeenCalledWith(
        'local',
        'mine',
        expect.objectContaining({
          siteAppearance: expect.objectContaining({
            styles: expect.objectContaining({ committedResults: ['FX'] }),
          }),
        })
      )
    );
  });
});
