import { describe, expect, it } from 'vitest';
import { isHostMessage, isWidgetMessage } from '../src/protocol.ts';

describe("the frame's messages", () => {
  it("take a widget's messages of the right shape", () => {
    expect(isWidgetMessage({ type: 'ready', protocol: 1 })).toBe(true);
    expect(isWidgetMessage({ type: 'update', outputs: { '': { scalar: { string: 'a' } } } })).toBe(true);
    expect(isWidgetMessage({ type: 'update', outputs: {} })).toBe(true);
    expect(isWidgetMessage({ type: 'height', height: 36 })).toBe(true);
    expect(isWidgetMessage({ type: 'error', message: 'Broken' })).toBe(true);
  });

  it("refuse anything else from a widget, whose code isn't trusted", () => {
    for (const data of [
      null,
      'ready',
      [],
      { type: 'ready' },
      { type: 'update' },
      { type: 'update', outputs: [] },
      { type: 'update', outputs: { '': 'a' } },
      { type: 'update', outputs: { '': null } },
      { type: 'height', height: -1 },
      { type: 'height', height: Infinity },
      { type: 'height', height: '36' },
      { type: 'error', message: 1 },
      { type: 'props', props: {} },
      { type: 'navigate', url: 'https://example.com' },
    ]) {
      expect(isWidgetMessage(data), JSON.stringify(data)).toBe(false);
    }
  });

  it("tell the host's messages", () => {
    expect(isHostMessage({ type: 'props', props: {} })).toBe(true);
    expect(isHostMessage({ type: 'theme', theme: {} })).toBe(true);
    expect(isHostMessage({ type: 'size', size: { width: 1, height: 1 } })).toBe(true);
    expect(isHostMessage({ type: 'size' })).toBe(false);
    expect(isHostMessage({ type: 'ready', protocol: 1 })).toBe(false);
  });
});
