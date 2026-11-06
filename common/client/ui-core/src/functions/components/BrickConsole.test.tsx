// @vitest-environment jsdom
// The brick page's console keeps its newest lines, however many a run prints, and says how many
// older ones it left out.
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { describe, expect, it } from 'vitest';

import {
  MAX_CONSOLE_LINES,
  runLogs,
  useConsoleLogs,
  withAdded,
  type ConsoleLog,
} from './BrickConsole.tsx';

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const printed = (count: number) =>
  runLogs(
    Array.from({ length: count }, (_, i) => ({
      message: `${i}`,
      type: 'STDOUT' as const,
    }))
  );

// The hook's state, read after each act
function consoleHook() {
  const current = {} as ReturnType<typeof useConsoleLogs>;
  function Probe() {
    Object.assign(current, useConsoleLogs());
    return null;
  }
  const root = createRoot(document.createElement('div'));
  act(() => root.render(<Probe />));
  return { current, unmount: () => act(() => root.unmount()) };
}

describe('withAdded', () => {
  it('keeps every line up to the most it keeps', () => {
    const kept = withAdded({ lines: [], leftOut: 0 }, printed(10));
    expect(kept.lines).toHaveLength(10);
    expect(kept.leftOut).toBe(0);
  });

  it('drops the oldest lines past the most it keeps, and counts them', () => {
    let kept = withAdded({ lines: [], leftOut: 0 }, printed(MAX_CONSOLE_LINES));
    kept = withAdded(kept, printed(3));
    expect(kept.lines).toHaveLength(MAX_CONSOLE_LINES);
    expect(kept.leftOut).toBe(3);
    expect(kept.lines[0]!.msg).toBe('3\n');
    expect(kept.lines.at(-1)!.msg).toBe('2\n');
  });
});

describe('the brick page console', () => {
  it("takes a run's 200,000 lines, keeping the newest after a line that counts the others", () => {
    const hook = consoleHook();
    const lines = printed(200_000);
    act(() => hook.current.log({ msg: 'Executing code...\n', type: 'info' }));
    act(() => hook.current.log(lines));
    act(() => hook.current.log({ msg: 'Code execution complete.\n', type: 'info' }));

    const { logs } = hook.current;
    expect(logs).toHaveLength(MAX_CONSOLE_LINES + 1);
    expect(logs[0]!.type).toBe('info');
    expect(logs[0]!.msg).toMatch(/^195,?002 earlier lines left out\n$/);
    expect(logs[1]!.msg).toBe('195001\n');
    expect(logs.at(-2)!.msg).toBe('199999\n');
    expect(logs.at(-1)!.msg).toBe('Code execution complete.\n');

    act(() => hook.current.clear());
    expect(hook.current.logs).toEqual([]);
    hook.unmount();
  });

  it('adds lines one by one as before', () => {
    const hook = consoleHook();
    const first: ConsoleLog = { msg: 'a\n', type: 'stdout' };
    const second: ConsoleLog = { msg: 'b\n', type: 'stderr' };
    act(() => hook.current.log(first, second));
    expect(hook.current.logs).toEqual([first, second]);
    hook.unmount();
  });
});
