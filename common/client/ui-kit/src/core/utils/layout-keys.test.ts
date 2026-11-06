// @vitest-environment jsdom
import { getHotkeyHandler } from '@mantine/hooks';
import { describe, expect, it, vi } from 'vitest';

import { onAnyLayout, shortcutLetter } from './layout-keys.ts';

/** A keydown with Ctrl, as a layout sends it: the character it types, and the key's place. */
const ctrl = (key: string, code: string) =>
  new KeyboardEvent('keydown', { key, code, ctrlKey: true, cancelable: true });

describe('shortcutLetter', () => {
  it('is the Latin letter a key types, whatever its place', () => {
    expect(shortcutLetter({ key: 's', code: 'KeyS' })).toBe('s');
    expect(shortcutLetter({ key: 'S', code: 'KeyS' })).toBe('s');
    // Dvorak's O is on S's place
    expect(shortcutLetter({ key: 'o', code: 'KeyS' })).toBe('o');
  });

  it("is the key's place on a layout whose letters aren't Latin", () => {
    expect(shortcutLetter({ key: 'ы', code: 'KeyS' })).toBe('s');
    expect(shortcutLetter({ key: 'σ', code: 'KeyS' })).toBe('s');
    expect(shortcutLetter({ key: '1', code: 'Digit1' })).toBeUndefined();
  });
});

describe('onAnyLayout', () => {
  it('acts once on a Latin layout, and on a key whose place is the letter on another', () => {
    const save = vi.fn();
    const handle = getHotkeyHandler(onAnyLayout('mod+S', save));
    const latin = ctrl('s', 'KeyS');
    handle(latin);
    expect(save).toHaveBeenCalledTimes(1);
    expect(latin.defaultPrevented).toBe(true);
    const russian = ctrl('ы', 'KeyS');
    handle(russian);
    expect(save).toHaveBeenCalledTimes(2);
    expect(russian.defaultPrevented).toBe(true);
  });

  it("leaves a Latin letter on the letter's place to the browser, as Dvorak's Ctrl + O", () => {
    const save = vi.fn();
    const dvorak = ctrl('o', 'KeyS');
    getHotkeyHandler(onAnyLayout('mod+S', save))(dvorak);
    expect(save).not.toHaveBeenCalled();
    expect(dvorak.defaultPrevented).toBe(false);
  });

  it("keeps a hotkey's preventDefault: false", () => {
    const run = vi.fn();
    const russian = ctrl('к', 'KeyR');
    getHotkeyHandler(onAnyLayout('mod+R', run, { preventDefault: false }))(russian);
    expect(run).toHaveBeenCalledTimes(1);
    expect(russian.defaultPrevented).toBe(false);
  });
});
