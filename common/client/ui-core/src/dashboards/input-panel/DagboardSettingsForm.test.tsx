// @vitest-environment jsdom
// The dagboard's settings form over a fake backend: "Keep its results with it", a user
// setting kept in the workspace's files, only for a backend with storage, the single-user
// edition's, and a dagboard that has been saved in the workspace. Saving the form adds or removes
// the dagboard's id, and leaves the user's settings alone when it's unchanged.
import { act, forwardRef } from 'react';
import { MantineProvider } from '@mantine/core';
import { emotionTransform, MantineEmotionProvider } from '@mantine/emotion';
import type { UserSettingsJson } from '@microquant/contracts/shared/settings';
import type { SubdagboardSelectorJson } from '@microquant/contracts/shared/dagboard';
import type {
  DashboardSettings,
  NodeType,
} from '@microquant/model/dashboards/types/DashboardWrapper';
import { NEW_PAGE_ID } from '@microquant/ui-kit/core/utils/constants.ts';
import { QueryClientProvider } from '@tanstack/react-query';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { BackendProvider } from '../../core/backend/BackendProvider.tsx';
import {
  fakeBackend,
  type FakePorts,
} from '../../core/backend/fake-backend.ts';
import type { Scope } from '../../core/tenant/scope.ts';
import { TenantProvider } from '../../core/tenant/TenantProvider.tsx';
import { queryClient } from '../../core/utils/queryClient.tsx';
import { DagboardSettingsForm } from './DagboardSettingsForm.tsx';

// Iconify fetches icons over the network
vi.mock('@iconify/react', () => ({
  Icon: forwardRef(function Icon() {
    return null;
  }),
}));

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const SCOPE: Scope = {
  org: 'local',
  rootOrg: 'local',
  privateBucket: 'mine',
  // unused here
  links: {} as Scope['links'],
};

const SETTINGS: DashboardSettings = {
  refreshOnInputChange: false,
  automaticRefreshTimeout: 0,
  subdagboardSelector: [],
  hideRefreshButton: false,
  report: {
    orientation: 'Portrait',
    paperSize: 'A4',
    margins: { top: 0, right: 0, bottom: 0, left: 0 },
    header: { left: '', center: '', right: '' },
    footer: { left: '', center: '', right: '' },
  },
};

// The single-user edition's storage port
const STORAGE: FakePorts = {
  storage: { status: async () => ({ location: 'browser', persisted: false }) },
};

let root: Root;
let stored: UserSettingsJson | null;
let saves: number;
let updated: DashboardSettings[];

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
  globalThis.ResizeObserver = vi.fn(
    class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    }
  ) as unknown as typeof ResizeObserver;
  stored = null;
  saves = 0;
  updated = [];
  queryClient.clear();
  root = createRoot(document.body.appendChild(document.createElement('div')));
});

afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

/**
 * Renders the form of the dagboard `dashboardId` over a backend with the ports given, with the
 * subdagboard selectors and the nodes with a `_target` output given, in the workspace's bucket
 * unless another is given.
 */
async function render(
  dashboardId: string,
  ports: FakePorts = {},
  {
    selectors = [],
    targetNodes = [],
    bucket = SCOPE.privateBucket,
  }: {
    selectors?: SubdagboardSelectorJson[];
    targetNodes?: [string, NodeType][];
    bucket?: string;
  } = {}
) {
  const backend = fakeBackend({
    settingsRepository: {
      getUserSettings: async () => stored ?? {},
      saveUserSettings: async (_org, _bucket, settings) => {
        saves++;
        stored = settings;
      },
    },
    ...ports,
  });
  await act(async () =>
    root.render(
      <QueryClientProvider client={queryClient}>
        <MantineProvider stylesTransform={emotionTransform}>
          <MantineEmotionProvider>
            <TenantProvider scope={SCOPE}>
              <BackendProvider backend={backend}>
                <DagboardSettingsForm
                  dashboardId={dashboardId}
                  bucket={bucket}
                  refreshOnInputChange={SETTINGS.refreshOnInputChange}
                  automaticRefreshTimeout={SETTINGS.automaticRefreshTimeout}
                  hideRefreshButton={SETTINGS.hideRefreshButton}
                  updateDagboardSettings={(settings) => updated.push(settings)}
                  subDagboardSelector={selectors}
                  nodesWithTargetOutput={targetNodes}
                  currentDagboardSettings={SETTINGS}
                />
              </BackendProvider>
            </TenantProvider>
          </MantineEmotionProvider>
        </MantineProvider>
      </QueryClientProvider>
    )
  );
  await settle();
}

/** Lets the queries answer and the requests settle. */
async function settle() {
  for (let i = 0; i < 5; i++) {
    await act(() => new Promise((resolve) => setTimeout(resolve, 10)));
  }
}

async function click(element: Element | null | undefined) {
  expect(element).toBeTruthy();
  await act(async () => (element as HTMLElement).click());
  await settle();
}

const field = (name: string) =>
  document.querySelector<HTMLInputElement>(`[data-tour="form-${name}"]`);
const save = () =>
  click(
    [...document.querySelectorAll('button')].find(
      (b) => b.textContent === 'Save'
    )
  );
const committed = () =>
  (stored?.siteAppearance?.styles as Record<string, unknown> | undefined)
    ?.committedResults;

describe('Keep its results with it', () => {
  it("is off by default, and keeps a saved dagboard's results with it once the form is saved", async () => {
    await render('prices', STORAGE);
    expect(document.body.textContent).toContain('Keep its results with it');
    expect(field('keepResults')?.checked).toBe(false);

    await click(field('keepResults'));
    expect(stored).toBeNull();
    await save();

    expect(committed()).toEqual(['prices']);
    // The dagboard's own settings, without it
    expect(updated).toEqual([{ ...SETTINGS, subdagboardSelector: [] }]);
  });

  it('stops keeping them, and leaves the other dagboards kept', async () => {
    stored = {
      siteAppearance: { styles: { committedResults: ['rates', 'prices'] } },
    };
    await render('prices', STORAGE);
    expect(field('keepResults')?.checked).toBe(true);

    await click(field('keepResults'));
    await save();

    expect(committed()).toEqual(['rates']);
  });

  it("saves no user setting when it's unchanged", async () => {
    await render('prices', STORAGE);

    await click(field('refreshOnInputChange'));
    await save();

    expect(updated).toEqual([
      { ...SETTINGS, refreshOnInputChange: true, subdagboardSelector: [] },
    ]);
    expect(saves).toBe(0);
  });

  it.each([
    ['for a dagboard not saved yet', NEW_PAGE_ID, STORAGE, SCOPE.privateBucket],
    [
      "for a backend without storage, as studio's",
      'prices',
      {},
      SCOPE.privateBucket,
    ],
    // Only the workspace's dagboards keep their results
    [
      'for a dagboard in a source beside the workspace',
      'prices',
      STORAGE,
      'rates',
    ],
  ])('is left out %s', async (_, dashboardId, ports, bucket) => {
    await render(dashboardId, ports, { bucket });

    expect(document.body.textContent).toContain('Refresh on input change');
    expect(document.body.textContent).not.toContain('Keep its results');
    expect(field('keepResults')).toBeNull();
  });
});

// A node the page opens a subdagboard for: one whose results name it in `_target`
describe('Sub Dagboard Position', () => {
  const node = (functionId: string) =>
    ({ functionId, outputs: [{ name: '_target' }] }) as unknown as NodeType;
  const position = (id: number) =>
    document.querySelector<HTMLInputElement>(
      `input[data-tour="form-Sub Dagboard Position for ${id}: pick"]`
    );

  it("keeps the selector of a node it doesn't list, and adds none for a listed node left at None", async () => {
    await render('prices', {}, {
      selectors: [{ id: 2, subdagboardPosition: 'SUBDAGBOARD_RIGHT' }],
      targetNodes: [['5', node('pick')]],
    });
    expect(position(5)).not.toBeNull();

    await click(field('hideRefreshButton'));
    await save();

    expect(updated).toEqual([
      {
        ...SETTINGS,
        hideRefreshButton: true,
        subdagboardSelector: [
          { id: 2, subdagboardPosition: 'SUBDAGBOARD_RIGHT' },
        ],
      },
    ]);
  });

  it('saves the position picked for a listed node in its place', async () => {
    const selectors: SubdagboardSelectorJson[] = [
      { id: 2, subdagboardPosition: 'SUBDAGBOARD_RIGHT' },
      { id: 5, subdagboardPosition: 'SUBDAGBOARD_TOP' },
    ];
    await render('prices', {}, {
      selectors,
      targetNodes: [['5', node('pick')]],
    });

    await click(field('hideRefreshButton'));
    await save();

    expect(updated[0]!.subdagboardSelector).toEqual(selectors);
  });
});

// setInterval waits at most about 24.8 days, and wraps into a refresh every few ms past it
describe('Automatic refresh interval', () => {
  async function type(input: HTMLInputElement, text: string) {
    await act(async () => {
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value'
      )!.set!.call(input, text);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    // As leaving the field, to click Save, does
    await act(async () => {
      input.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    });
    await settle();
  }
  const refreshField = () =>
    document.querySelector<HTMLInputElement>(
      '[data-tour="form-automaticRefreshTimeout"] input, input[data-tour="form-automaticRefreshTimeout"]'
    )!;

  it('refuses an interval over 24 days, naming the limit, and saves nothing', async () => {
    await render('prices');
    await type(refreshField(), '3000000');
    await save();

    expect(document.body.textContent).toContain(
      'Use 0 for no refresh, or at most 24 days (2,073,600 seconds).'
    );
    expect(updated).toEqual([]);
  });

  it('saves an interval of 24 days', async () => {
    await render('prices');
    await type(refreshField(), '2073600');
    await save();

    expect(updated).toEqual([
      { ...SETTINGS, automaticRefreshTimeout: 2073600, subdagboardSelector: [] },
    ]);
  });
});
