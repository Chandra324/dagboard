import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  switchSoon,
  useViewSwitch,
  type PendingSwitch,
} from './view-switch.ts';

const PRESS: PendingSwitch = {
  button: 'edit',
  editing: true,
  graphOn: false,
  view: 'dagboard',
};

// A frame every 16 ms, on the fake timers
const frames = () => {
  vi.useFakeTimers({ toFake: ['setTimeout'] });
  vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) =>
    setTimeout(() => run(performance.now()), 16)
  );
};

describe('a press of the toolbar that paints before its switch', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    useViewSwitch.setState({ pending: undefined });
  });

  it('shows at once, and makes its switch once the next frame has painted, only once', () => {
    frames();
    const make = vi.fn(() =>
      // still pending as it's made, so the page's render shows the switch and the press together
      expect(useViewSwitch.getState().pending).toEqual(PRESS)
    );

    switchSoon(PRESS, make);
    expect(useViewSwitch.getState().pending).toEqual(PRESS);
    expect(make).not.toHaveBeenCalled();

    // The frame comes at 16 ms, and the timer that its callback starts runs just after it
    vi.advanceTimersByTime(16);
    expect(make).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(make).toHaveBeenCalledOnce();
    expect(useViewSwitch.getState().pending).toBeUndefined();

    // and the timer for a hidden tab finds it made
    vi.advanceTimersByTime(1_000);
    expect(make).toHaveBeenCalledOnce();
  });

  it('makes it in a hidden tab too, which paints no frames', () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    vi.stubGlobal('requestAnimationFrame', () => 0);
    const make = vi.fn();

    switchSoon(PRESS, make);
    vi.advanceTimersByTime(199);
    expect(make).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(make).toHaveBeenCalledOnce();
    expect(useViewSwitch.getState().pending).toBeUndefined();
  });

  it('takes no other press while one is pending', () => {
    frames();
    const first = vi.fn();
    const second = vi.fn();

    switchSoon(PRESS, first);
    switchSoon({ ...PRESS, button: 'graph', view: 'split' }, second);
    expect(useViewSwitch.getState().pending).toEqual(PRESS);
    vi.advanceTimersByTime(1_000);
    expect(first).toHaveBeenCalledOnce();
    expect(second).not.toHaveBeenCalled();

    // and takes the next once that one is made
    switchSoon(PRESS, second);
    vi.advanceTimersByTime(1_000);
    expect(second).toHaveBeenCalledOnce();
  });

  it('lets go of the press when its switch fails', () => {
    frames();

    switchSoon(PRESS, () => {
      throw new Error('no switch');
    });
    expect(() => vi.advanceTimersByTime(1_000)).toThrow('no switch');
    expect(useViewSwitch.getState().pending).toBeUndefined();
  });
});
