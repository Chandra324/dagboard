// @vitest-environment jsdom
// A Logic Brick's refresh interval, which runs with setInterval while Edit is off. Its delay is a
// 32-bit signed number of ms, which wraps past about 24.8 days into a refresh every few ms, so an
// interval a dagboard saved before at more than 24 days refreshes every 24 days instead.
import { act } from 'react';
import { FN_SETTING_REFRESH_NAME } from '@microquant/model/core/utils/constants';
import type { FunctionNode, NodeType } from '@microquant/model/dashboards/types/DashboardWrapper';
import { MAX_REFRESH_SECONDS } from '@microquant/model/dashboards/utils/refresh-interval';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import FunctionRefresher from './FunctionRefresher.tsx';

const dagboard = vi.hoisted(() => ({
  state: { nodesById: {}, refreshOnTick: () => {} } as {
    nodesById: Record<number, NodeType>;
    refreshOnTick: (nodeId?: number) => void;
  },
}));
vi.mock('../providers/DagboardProvider/DagboardProvider.tsx', () => ({
  useDagboardContext: (selector: (state: unknown) => unknown) => selector(dagboard.state),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const brick = (refreshSeconds: number): FunctionNode => ({
  type: 'function',
  functionId: '_private/fit',
  inputs: [],
  outputs: [],
  settings: [{ name: FN_SETTING_REFRESH_NAME, type: 'int', container: 'scalar', value: refreshSeconds }],
});

let root: Root;
let delays: (number | undefined)[];
let ticks: (() => void)[];

beforeEach(() => {
  delays = [];
  ticks = [];
  vi.spyOn(globalThis, 'setInterval').mockImplementation(((tick: () => void, ms?: number) => {
    delays.push(ms);
    ticks.push(tick);
    return delays.length as unknown as ReturnType<typeof setInterval>;
  }) as typeof setInterval);
  root = createRoot(document.createElement('div'));
});

afterEach(() => {
  act(() => root.unmount());
  vi.restoreAllMocks();
});

const refreshes = (nodesById: Record<number, NodeType>) => {
  dagboard.state = { ...dagboard.state, nodesById };
  act(() => root.render(<FunctionRefresher />));
  return delays;
};

describe('FunctionRefresher', () => {
  it('refreshes a brick at its interval, and not one at 0', () => {
    expect(refreshes({ 1: brick(60), 2: brick(0) })).toEqual([60000]);
  });

  it("refreshes on each tick through the dagboard's refreshOnTick, which skips a tick while a run goes on", () => {
    const refreshOnTick = vi.fn();
    dagboard.state = { ...dagboard.state, refreshOnTick };
    refreshes({ 7: brick(5) });
    ticks[0]!();
    expect(refreshOnTick).toHaveBeenCalledTimes(1);
    // a number, as the dagboard compares node ids
    expect(refreshOnTick).toHaveBeenCalledWith(7);
  });

  it('refreshes a brick saved with an interval over 24 days every 24 days, never sooner than a second', () => {
    expect(refreshes({ 1: brick(3000000), 2: brick(2147483647) })).toEqual([
      MAX_REFRESH_SECONDS * 1000,
      MAX_REFRESH_SECONDS * 1000,
    ]);
  });
});
