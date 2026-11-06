// @vitest-environment jsdom
// A dagboard's tab row in edit mode: the arrow keys move between its tabs and never add
// one, the + that adds a tab is a button named for it, and the tab list holds only tabs. The
// Tab key goes to the next tab with the focus on the page, but not in a report, which shows them all.

// First, so its mock of Iconify comes before any module that imports Iconify
import {
  button,
  click,
  container,
  isDirty,
  openPage,
  waitForPage,
} from './DashboardPage.testing.tsx';
import { act } from 'react';
import { createMemoryHistory } from '@tanstack/react-router';
import { afterEach, describe, expect, it } from 'vitest';

import useLayoutStore from '../core/hooks/useLayoutStore.ts';

describe("a dagboard's tab row in edit mode", () => {
  afterEach(() => {
    act(() => useLayoutStore.getState().setDashboardEditMode(undefined));
  });

  // The dagboard's tab list, the one with its first tab
  const tabList = () =>
    [...document.querySelectorAll<HTMLElement>("[role='tablist']")].find(
      (list) => list.textContent?.includes('Upper case')
    )!;
  const tabs = () =>
    [...tabList().querySelectorAll<HTMLElement>("[role='tab']")].map(
      (tab) => tab.textContent
    );
  const selected = () =>
    tabList().querySelector("[role='tab'][aria-selected='true']")
      ?.textContent;
  const press = (key: string) =>
    act(() => {
      document.activeElement!.dispatchEvent(
        new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
      );
    });
  const addTab = () =>
    document.querySelector<HTMLElement>("[aria-label='Add a tab']");
  const openEditing = async () => {
    await openPage();
    await click(button('Edit'));
    await waitForPage(() => expect(addTab()).not.toBeNull());
  };

  it('moves between the tabs with the arrow keys, Home and End, and never adds one', async () => {
    await openEditing();
    expect(tabs()).toEqual(['Upper case', 'Echo']);
    act(() => tabList().querySelector<HTMLElement>("[role='tab']")!.focus());

    press('ArrowRight');
    expect(selected()).toBe('Echo');
    // Past the last tab, which once reached the + and added a tab each time
    press('ArrowRight');
    expect(selected()).toBe('Upper case');
    // Home and End move the focus to the first and the last tab, which once was the +
    press('End');
    expect(document.activeElement?.textContent).toBe('Echo');
    press('Home');
    expect(document.activeElement?.textContent).toBe('Upper case');
    press('End');
    // and from the last tab, the arrow keys go round
    press('ArrowRight');
    expect(selected()).toBe('Upper case');
    press('ArrowLeft');
    expect(selected()).toBe('Echo');

    expect(tabs()).toEqual(['Upper case', 'Echo']);
    expect(isDirty()).toBe(false);
  });

  it('adds a tab with a button named "Add a tab", beside the tab list, not in it', async () => {
    await openEditing();
    const add = addTab()!;
    expect(add.tagName).toBe('BUTTON');
    expect(add.getAttribute('role')).toBeNull();
    expect(tabList().contains(add)).toBe(false);

    await click(add);
    await waitForPage(() => expect(tabs()).toHaveLength(3));
    expect(selected()).toBe(tabs()[2]);
    expect(isDirty()).toBe(true);
  });

  it("holds only tabs in the tab list, with each tab's ⋯ beside it", async () => {
    await openEditing();
    const list = tabList();
    // Nothing in the tab list but its tabs is focusable or has a role
    const others = [
      ...list.querySelectorAll<HTMLElement>(
        'button, a, input, select, textarea, [tabindex], [role]'
      ),
    ].filter((element) => element.getAttribute('role') !== 'tab');
    expect(others).toEqual([]);
    for (const name of ['Upper case', 'Echo']) {
      const dots = document.querySelector<HTMLElement>(
        `[aria-label='Actions for ${name}']`
      )!;
      expect(dots.tagName).toBe('BUTTON');
      expect(list.contains(dots)).toBe(false);
    }
  });
});

describe("the Tab key on a dagboard's page", () => {
  const selected = () =>
    document.querySelector("[role='tab'][aria-selected='true']")?.textContent;
  // Tab pressed with the focus on the page itself, and whether the page took it
  const tabOnPage = () => {
    const event = new KeyboardEvent('keydown', {
      key: 'Tab',
      bubbles: true,
      cancelable: true,
    });
    act(() => {
      document.body.dispatchEvent(event);
    });
    return event.defaultPrevented;
  };

  it('goes to the next tab with the focus on the page', async () => {
    await openPage();
    expect(selected()).toBe('Upper case');
    expect(tabOnPage()).toBe(true);
    await waitForPage(() => expect(selected()).toBe('Echo'));
  });

  it('moves the focus as the browser does in a report, which shows every tab, and keeps the tab shown after it', async () => {
    const { router } = await openPage({
      history: createMemoryHistory({ initialEntries: ['/?layout=report'] }),
    });
    await waitForPage(() => expect(container.textContent).toContain('Echo'));
    expect(document.querySelector("[role='tab']")).toBeNull();
    expect(tabOnPage()).toBe(false);
    expect(tabOnPage()).toBe(false);

    await act(async () => {
      await router.navigate({ to: '/', search: { layout: 'xl' } as never });
    });
    await waitForPage(() => expect(selected()).toBe('Upper case'));
  });
});
