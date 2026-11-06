// @vitest-environment jsdom
// The Dagboards page's type-to-search: the letters typed on the page go into its search, an N too,
// which opens Make elsewhere, and the keys typed in a dialog over it go to the dialog.
import { act } from 'react';
import { closeMakeDialog } from '@microquant/app-shell/make/make.ts';
import { describe, expect, it } from 'vitest';
import { click, eventually, find, openApp, openSettingsFromSidebar } from './app.tsx';

/** What the page's search has: its box shows once it has something. */
const searched = () =>
  [...document.querySelectorAll<HTMLInputElement>('input')].find((input) => /^Search da/.test(input.placeholder))?.value ?? '';
const makeOpen = () => document.querySelector('[role="dialog"] [role="radio"]') !== null;
const dialog = () => document.querySelector('.mantine-Modal-content');

/** Types `keys` one by one, on `target`, or as on the element that has the focus, or the page's body. */
async function type(keys: string, target?: Element) {
  for (const key of keys === 'Escape' ? [keys] : keys) {
    await act(async () => {
      (target ?? document.activeElement ?? document.body).dispatchEvent(
        new KeyboardEvent('keydown', { key, code: key === 'Escape' ? 'Escape' : `Key${key.toUpperCase()}`, bubbles: true, cancelable: true }),
      );
    });
  }
}

const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 50)));

async function openDagboards() {
  await openApp('/dagboards');
  // Make's dialog as a new tab has it, closed
  act(() => closeMakeDialog());
  await find('button[aria-label="Open data processing controls"]');
  act(() => (document.activeElement as HTMLElement | null)?.blur());
}

describe("the Dagboards page's type-to-search", () => {
  it('takes a word with an N into the search, and leaves Make closed', async () => {
    await openDagboards();
    // At the start of the word, before the search's box shows, and within it
    await type('nan');
    await settle();
    expect(searched()).toBe('nan');
    expect(makeOpen()).toBe(false);

    // Make's button still opens it
    await click(await find('[data-testid="sidebar"] button', 'Make'));
    await eventually(() => expect(makeOpen()).toBe(true));
  });

  it("leaves the keys typed in a dialog to it, and the Escape that closes the dialog doesn't clear the search", async () => {
    await openDagboards();
    await type('mo');
    expect(searched()).toBe('mo');

    await openSettingsFromSidebar();
    await eventually(() => expect(dialog()).not.toBeNull());
    // On the dialog, which has the focus, or one of its buttons
    await type('abc', dialog()!);
    await settle();
    expect(searched()).toBe('mo');

    await type('Escape', dialog()!);
    await eventually(() => expect(dialog()).toBeNull());
    expect(searched()).toBe('mo');

    // And with Make open, from its button
    await click(await find('[data-testid="sidebar"] button', 'Make'));
    await eventually(() => expect(makeOpen()).toBe(true));
    await type('abc', dialog()!);
    await settle();
    expect(searched()).toBe('mo');
    await type('Escape', dialog()!);
    await eventually(() => expect(makeOpen()).toBe(false));
    expect(searched()).toBe('mo');

    // Escape on the page clears it
    act(() => (document.activeElement as HTMLElement | null)?.blur());
    await type('Escape');
    expect(searched()).toBe('');
  });
});
