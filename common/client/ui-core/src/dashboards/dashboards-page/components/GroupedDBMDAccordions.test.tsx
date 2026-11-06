// @vitest-environment jsdom
// jsdom provides the browser globals that React and Mantine read.
//
// The dagboard list's groups: a space's group has Share where the edition has a share tab, which
// opens the tab for the whole space, and none without it.
import { act, forwardRef } from 'react';
import { MantineProvider } from '@mantine/core';
import { emotionTransform, MantineEmotionProvider } from '@mantine/emotion';
import { PRIVATE_BUCKET } from '@microquant/contracts/names';
import type { DashboardSearchData } from '@microquant/model/dashboards/types/DashboardSearchData';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { BackendProvider } from '../../../core/backend/BackendProvider.tsx';
import { fakeBackend } from '../../../core/backend/fake-backend.ts';
import {
  ShellSlotsProvider,
  type ShareTarget,
  type ShellSlots,
} from '../../../core/layouts/main-layout/ShellSlots.tsx';
import { groupDBMDByField } from './data-list-processing/utils/DBMD-list-processing-utils.ts';
import { GroupedDBMDAccordionsWrapper } from './GroupedDBMDAccordions.tsx';

// Iconify fetches icons over the network
vi.mock('@iconify/react', () => ({
  Icon: forwardRef(function Icon() {
    return null;
  }),
}));

// The groups' cards, which need the app's router, aren't what's tested
vi.mock('../DashboardList.tsx', () => ({ DashboardList: () => null }));

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const dagboard = (org: string, bucket: string): DashboardSearchData => ({
  org,
  bucket,
  dashboardId: 'prices',
  description: '',
  tags: [],
  icon: '',
  lastUpdated: '2025-01-01T00:00:00Z',
});

// The edition's share tab, which says what it's given
const shareTab = {
  label: 'People',
  Panel: ({ org, bucket, item }: ShareTarget) => (
    <p data-testid="share-people">
      {item ? 'an item' : 'the space'} {org}.{bucket}
    </p>
  ),
};

let container: HTMLDivElement;
let root: Root;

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
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.restoreAllMocks();
});

/** The list of `items`, grouped by org, then bucket, or by `groupBy`, in an edition with `slots`. */
async function renderList(
  items: DashboardSearchData[],
  slots: ShellSlots,
  groupBy: (keyof DashboardSearchData)[] = ['org', 'bucket']
) {
  await act(async () =>
    root.render(
      <BackendProvider backend={fakeBackend({})}>
        <QueryClientProvider client={new QueryClient()}>
          <MantineProvider stylesTransform={emotionTransform}>
            <MantineEmotionProvider>
              <ShellSlotsProvider slots={slots}>
                <GroupedDBMDAccordionsWrapper
                  data={groupDBMDByField(items, groupBy, [])}
                  searchTerm=""
                />
              </ShellSlotsProvider>
            </MantineEmotionProvider>
          </MantineProvider>
        </QueryClientProvider>
      </BackendProvider>
    )
  );
}

const shares = () =>
  [
    ...container.querySelectorAll('[data-tour="dagboard-list-share"]'),
  ].map((b) => b.getAttribute('aria-label'));

describe("the dagboard list's Share on a space", () => {
  const items = [
    dagboard('acme', 'research'),
    dagboard('acme', PRIVATE_BUCKET),
    dagboard('beta', 'design'),
  ];

  it("is on each space's group, and opens the edition's tab for the whole space", async () => {
    await renderList(items, { shareTab });
    expect(shares()).toEqual(['Share research', 'Share design']);
    expect(document.querySelector('[data-testid="share-people"]')).toBeNull();

    await act(async () =>
      container
        .querySelector<HTMLButtonElement>('[aria-label="Share design"]')!
        .click()
    );

    const panel = await vi.waitFor(() => {
      const found = document.querySelector('[data-testid="share-people"]');
      expect(found).not.toBeNull();
      return found!;
    });
    expect(panel.textContent).toBe('the space beta.design');
    expect(document.querySelector('.mantine-Modal-title')!.textContent).toBe(
      'Share design'
    );
  });

  it("isn't there in an edition without a share tab", async () => {
    await renderList(items, {});
    expect(container.textContent).toContain('research');
    expect(shares()).toEqual([]);
  });
});

describe("the dagboard list's sections by tag", () => {
  const tagged = (bucket: string, tags: string[]) => ({
    ...dagboard('acme', bucket),
    tags,
  });

  it('are named by tag, with how many dagboards each holds, No tag last, and no Share', async () => {
    await renderList(
      [
        tagged('research', ['rates', 'fx']),
        tagged('design', ['fx']),
        tagged('research', []),
      ],
      { shareTab },
      ['tags']
    );

    expect(
      [...container.querySelectorAll('.mantine-Accordion-control')].map(
        (control) => control.textContent
      )
    ).toEqual(['fx2', 'rates1', 'No tag1']);
    expect(shares()).toEqual([]);
  });

  it("are written in the theme's link colour, which keeps AA contrast in both schemes", async () => {
    await renderList([tagged('research', ['fx'])], { shareTab }, ['tags']);

    const label = container.querySelector(
      '.mantine-Accordion-control .mantine-Text-root'
    ) as HTMLElement;
    expect(label.textContent).toBe('fx');
    expect(label.style.color).toBe('var(--mantine-color-anchor)');
  });
});

describe("the dagboard list's collapsed groups", () => {
  const tagged = (tags: string[]) => ({ ...dagboard('acme', 'research'), tags });
  const expanded = () =>
    Object.fromEntries(
      [...container.querySelectorAll('.mantine-Accordion-control')].map(
        (control) => [
          control.textContent,
          control.getAttribute('aria-expanded'),
        ]
      )
    );

  it('stay collapsed as the list changes, and a new group shows open', async () => {
    const items = [tagged(['fx']), tagged([])];
    await renderList(items, {}, ['tags']);
    expect(expanded()).toEqual({ fx1: 'true', 'No tag1': 'true' });

    await act(async () =>
      container
        .querySelectorAll<HTMLButtonElement>('.mantine-Accordion-control')[1]!
        .click()
    );
    expect(expanded()).toEqual({ fx1: 'true', 'No tag1': 'false' });

    // The same groups again, as when a dagboard is starred
    await renderList([...items], {}, ['tags']);
    expect(expanded()).toEqual({ fx1: 'true', 'No tag1': 'false' });

    // A group that wasn't there
    await renderList([...items, tagged(['rates'])], {}, ['tags']);
    expect(expanded()).toEqual({
      fx1: 'true',
      rates1: 'true',
      'No tag1': 'false',
    });
  });
});
