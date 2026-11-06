// @vitest-environment jsdom
// A dagboard's search params: a change of layout, from the dagboard's width or the report,
// changes only the layout, so a link's ?forcedTheme stays.

// First, so its mock of Iconify comes before any module that imports Iconify
import {
  click,
  dialogPart,
  openPage,
  openPdf,
  toolbar,
  waitForPage,
} from './DashboardPage.testing.tsx';
import { act } from 'react';
import { modals } from '@mantine/modals';
import { createMemoryHistory } from '@tanstack/react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

import useLayoutStore from '../core/hooks/useLayoutStore.ts';

describe("a dagboard's search params", () => {
  afterEach(() => {
    act(() => modals.closeAll());
    act(() => useLayoutStore.getState().setDashboardEditMode(undefined));
    vi.restoreAllMocks();
  });

  const at = (url: string) => createMemoryHistory({ initialEntries: [url] });
  // The report's own controls' close, which leaves it
  const closeReport = () =>
    click(
      document
        .querySelector("[data-tour='report-generate-pdf']")!
        .closest('.mantine-Card-root')!
        .querySelector('.mantine-CloseButton-root')!
    );
  const search = (router: { state: { location: { search: unknown } } }) =>
    router.state.location.search as Record<string, unknown>;

  it("keeps a link's forcedTheme when the dagboard's width picks another layout", async () => {
    const { router } = await openPage({
      history: at('/?layout=xl&forcedTheme=dark'),
    });
    // jsdom's dagboard has no width, so its layout isn't the link's xl
    await waitForPage(() => expect(search(router).layout).not.toBe('xl'));
    expect(search(router).forcedTheme).toBe('dark');
  });

  it('gives back the forcedTheme a link had on leaving the report', async () => {
    vi.spyOn(window, 'print').mockImplementation(() => {});
    const { router } = await openPage({ history: at('/?forcedTheme=dark') });
    await openPdf();
    await click(dialogPart('report'));
    expect(search(router)).toMatchObject({
      layout: 'report',
      forcedTheme: 'light',
    });
    await waitForPage(() => expect(toolbar()).toBeNull());

    await closeReport();
    await waitForPage(() => expect(search(router).layout).not.toBe('report'));
    expect(search(router).forcedTheme).toBe('dark');
  });

  it('leaves no forcedTheme after the report when the dagboard had none', async () => {
    vi.spyOn(window, 'print').mockImplementation(() => {});
    const { router } = await openPage();
    await openPdf();
    await click(dialogPart('report'));
    await waitForPage(() => expect(toolbar()).toBeNull());

    await closeReport();
    await waitForPage(() => expect(search(router).layout).not.toBe('report'));
    expect(search(router).forcedTheme).toBeUndefined();
  });
});
