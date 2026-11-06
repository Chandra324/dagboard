// @vitest-environment jsdom
// A new dagboard's first save takes the place of its page, /dagboards/_new, in the history, so
// Back from the saved dagboard goes to the page the user came from, not to a blank new dagboard.
import { act } from 'react';
import { describe, expect, it } from 'vitest';
import { click, eventually, find, openApp, typeInto } from './app.tsx';

// The button labelled `label`, once the page shows it
const button = (label: string) =>
  eventually(() => {
    const found = [...document.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent ?? '').trim() === label);
    expect(found).toBeDefined();
    return found!;
  });

describe("a new dagboard's first save", () => {
  it('leaves no /dagboards/_new behind it, so Back goes to the page before', async () => {
    const { router } = await openApp('/dagboards');
    await act(() => router.navigate({ to: '/dagboards/_new' }));
    await click(await button('Add a tab'));
    await click(await button('Save'));
    await typeInto(await find<HTMLInputElement>('[role="dialog"] input'), 'Rates');
    await click(await find('[role="dialog"] button[type="submit"]'));
    await eventually(() => expect(router.state.location.pathname).toBe('/dagboards/Rates'));

    await act(async () => router.history.back());
    await eventually(() => expect(router.state.location.pathname).toBe('/dagboards'));
  });
});
