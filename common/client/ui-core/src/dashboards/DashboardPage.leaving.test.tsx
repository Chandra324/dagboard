// @vitest-environment jsdom
// Leaving a dagboard with a brick's editor open: the editor, a dialog with no history entry
// of its own, closes as the page goes, rather than staying open over the next page, where its
// Save would save nothing. With changes in it, Back asks first, as the dagboard's own unsaved
// changes do: Cancel keeps the page and the editor with its changes, Discard changes goes.
// The page's history is the browser's, since a router's in memory doesn't block Back.

// First, so its mock of Iconify comes before any module that imports Iconify
import {
  button,
  click,
  openPage,
  waitForPage,
} from './DashboardPage.testing.tsx';
import { act } from 'react';
import { modals } from '@mantine/modals';
import {
  createBrowserHistory,
  type RouterHistory,
} from '@tanstack/react-router';
import { afterEach, describe, expect, it } from 'vitest';

import useLayoutStore from '../core/hooks/useLayoutStore.ts';

describe('leaving a dagboard with a brick editor open', () => {
  let history: RouterHistory | undefined;

  afterEach(() => {
    act(() => modals.closeAll());
    act(() => useLayoutStore.getState().setDashboardEditMode(undefined));
    history?.destroy();
    history = undefined;
  });

  const titles = () =>
    [...document.querySelectorAll('.mantine-Modal-title')].map(
      (title) => title.textContent
    );
  const labelInput = () =>
    [
      ...document.querySelectorAll<HTMLInputElement>(
        '.mantine-Modal-content input'
      ),
    ].find((input) => input.value.startsWith('Upper'));
  const dialogButton = (label: string) =>
    [
      ...document.querySelectorAll<HTMLButtonElement>(
        '.mantine-Modal-content button'
      ),
    ].find((b) => b.textContent === label)!;
  // Lets the router settle, and a popstate's blocker run
  const settle = () =>
    act(() => new Promise((resolve) => setTimeout(resolve, 20)));
  const back = async () => {
    await act(async () => window.history.back());
    await settle();
  };

  // The dagboard, gone to from another page, with Upper's editor open
  async function openEditor() {
    window.history.replaceState(null, '', '/before');
    history = createBrowserHistory();
    const { router } = await openPage({ history });
    await act(async () => {
      await router.navigate({ to: '/', search: { layout: 'xl' } as never });
    });
    await click(button('Edit'));
    await click(
      document.querySelector<HTMLElement>("[aria-label='Edit Upper']")!
    );
    await waitForPage(() => expect(titles()).toEqual(['Edit Viz Brick']));
    return router;
  }

  async function typeLabel(text: string) {
    await act(async () => {
      const input = labelInput()!;
      Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value'
      )!.set!.call(input, text);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
  }

  it('closes an editor with no changes as Back leaves the page, and asks nothing', async () => {
    const router = await openEditor();

    await back();
    expect(router.state.location.pathname).toBe('/before');
    await waitForPage(() => expect(titles()).toEqual([]));
  });

  it("asks before Back drops the editor's changes: Cancel keeps them, Discard changes goes and closes it", async () => {
    const router = await openEditor();
    await typeLabel('Upper edited');

    await back();
    await waitForPage(() => expect(titles()).toEqual(['Unsaved changes']));
    await act(async () => dialogButton('Cancel').click());
    await settle();
    expect(router.state.location.pathname).toBe('/');
    expect(window.location.pathname).toBe('/');
    // The editor is back, with its change
    await waitForPage(() => expect(titles()).toEqual(['Edit Viz Brick']));
    expect(labelInput()?.value).toBe('Upper edited');

    await back();
    await waitForPage(() => expect(titles()).toEqual(['Unsaved changes']));
    await act(async () => dialogButton('Discard changes').click());
    await settle();
    expect(router.state.location.pathname).toBe('/before');
    await waitForPage(() => expect(titles()).toEqual([]));
  });
});
