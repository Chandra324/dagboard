// @vitest-environment jsdom
// The Enter that submits a field, and not the one that confirms an input method's word.
import { describe, expect, it } from 'vitest';
import { isSubmitEnter } from './keyboard.ts';

const keydown = (init: KeyboardEventInit) => new KeyboardEvent('keydown', init);

describe('isSubmitEnter', () => {
  it("is an Enter, and not the one that confirms an input method's word", () => {
    expect(isSubmitEnter(keydown({ key: 'Enter' }))).toBe(true);
    expect(isSubmitEnter(keydown({ key: 'Enter', isComposing: true }))).toBe(
      false
    );
    // Safari's, after the composition ends
    expect(isSubmitEnter(keydown({ key: 'Enter', keyCode: 229 }))).toBe(false);
    expect(isSubmitEnter(keydown({ key: 'a' }))).toBe(false);
  });

  it("reads a React event's native event", () => {
    const nativeEvent = keydown({ key: 'Enter', isComposing: true });
    const event = { key: 'Enter', nativeEvent } as unknown as Parameters<
      typeof isSubmitEnter
    >[0];
    expect(isSubmitEnter(event)).toBe(false);
  });
});
