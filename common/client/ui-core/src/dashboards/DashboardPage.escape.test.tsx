// @vitest-environment jsdom
// Escape in the + menu's choosers and the brick editor they open: it closes the chooser,
// and in the editor only a list open in it, so the editor stays open with its edits.

// First, so its mock of Iconify comes before any module that imports Iconify
import {
  button,
  click,
  openPage,
  waitForPage,
} from './DashboardPage.testing.tsx';
import { act } from 'react';
import { modals } from '@mantine/modals';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import useLayoutStore from '../core/hooks/useLayoutStore.ts';

describe("Escape in the + menu's choosers and the brick editor", () => {
  beforeAll(() => {
    // Which jsdom lacks, and an open list scrolls its option into view with
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    act(() => modals.closeAll());
    act(() => useLayoutStore.getState().setDashboardEditMode(undefined));
  });

  const tour = (id: string) =>
    document.querySelector<HTMLElement>(`[data-tour='${id}']`);
  const modal = () =>
    document.querySelector<HTMLElement>('.mantine-Modal-content');
  const modalTitle = () =>
    document.querySelector('.mantine-Modal-title')?.textContent;
  // Escape, pressed on what has the focus, or on `on`
  const escape = (on: Element = document.activeElement ?? document.body) =>
    act(() => {
      on.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
      );
    });

  // Past the dialog's closing transition, had it closed
  const settle = () =>
    act(() => new Promise((resolve) => setTimeout(resolve, 500)));

  const openInputChooser = async () => {
    await openPage();
    await click(button('Edit'));
    await click(tour('dagboard-add-floating')!);
    await waitForPage(() => expect(tour('dagboard-add-input')).not.toBeNull());
    await click(tour('dagboard-add-input')!);
    await waitForPage(() => expect(modalTitle()).toBe('Input Brick Selection'));
  };

  it('closes the chooser', async () => {
    await openInputChooser();
    escape();
    await waitForPage(() => expect(modal()).toBeNull());
  });

  it('leaves the editor open with its edits on Escape in a list open in it, and with nothing open in it', async () => {
    await openInputChooser();
    const textInput = [
      ...modal()!.querySelectorAll<HTMLElement>('button[aria-labelledby]'),
    ].find((b) => b.textContent?.includes('Text Input'))!;
    await click(textInput);
    await waitForPage(() => expect(modalTitle()).toBe('Edit Input Brick'));

    // A name typed
    const label = () =>
      tour('node-editor-label')!.querySelector('input') ??
      (tour('node-editor-label') as HTMLInputElement);
    act(() => {
      const input = label() as HTMLInputElement;
      const set = Object.getOwnPropertyDescriptor(
        HTMLInputElement.prototype,
        'value'
      )!.set!;
      set.call(input, 'Ticker');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect((label() as HTMLInputElement).value).toBe('Ticker');

    // Change Input Brick's list, open
    await click(
      tour('node-editor')!.querySelector<HTMLElement>(
        '.mantine-Accordion-control'
      )!
    );
    const select = [
      ...modal()!.querySelectorAll<HTMLInputElement>('input'),
    ].find((input) => input.closest('.mantine-Select-root'))!;
    await click(select);
    // jsdom lays nothing out, so Mantine hides the list it opens, which has the brick types
    await waitForPage(() =>
      expect(
        document.querySelectorAll('[role="listbox"] [role="option"]').length
      ).toBeGreaterThan(0)
    );

    escape(select);
    await settle();
    expect(modalTitle()).toBe('Edit Input Brick');
    expect((label() as HTMLInputElement).value).toBe('Ticker');

    // and with nothing open in it
    escape(label());
    escape(document.body);
    await settle();
    expect(modalTitle()).toBe('Edit Input Brick');
    expect((label() as HTMLInputElement).value).toBe('Ticker');
  });
});
