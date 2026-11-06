// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';

import { withBrowserModifier } from './browser-keys.ts';

describe('withBrowserModifier', () => {
  it('is false for a plain key, and for Shift, which handlers use for bigger steps', () => {
    expect(withBrowserModifier(new KeyboardEvent('keydown', { key: 'ArrowLeft' }))).toBe(false);
    expect(
      withBrowserModifier(new KeyboardEvent('keydown', { key: 'ArrowLeft', shiftKey: true }))
    ).toBe(false);
  });

  it("is true with Ctrl, ⌘ or Alt, the browser's zoom, Back and Forward", () => {
    expect(withBrowserModifier(new KeyboardEvent('keydown', { key: '=', ctrlKey: true }))).toBe(true);
    expect(withBrowserModifier(new KeyboardEvent('keydown', { key: '-', metaKey: true }))).toBe(true);
    expect(
      withBrowserModifier(new KeyboardEvent('keydown', { key: 'ArrowLeft', altKey: true }))
    ).toBe(true);
  });

  it('is false for AltGr, which types characters and reports Ctrl and Alt too', () => {
    const altGraph = {
      key: '+',
      ctrlKey: true,
      altKey: true,
      metaKey: false,
      getModifierState: (key: string) => key === 'AltGraph',
    };
    expect(withBrowserModifier(altGraph)).toBe(false);
  });
});
