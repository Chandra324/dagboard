import type { ErrorOrNamedVariableWithValues } from '@microquant/model/dashboards/types/DashboardWrapper';
import { produce, type Draft } from 'immer';
import { describe, expect, test } from 'vitest';

import type { DagboardRun, DagboardState } from './dagboard-state.ts';
import {
  finishedCounts,
  latestRun,
  loadingStateOf,
  mergeResults,
  replaceResults,
} from './run-results.ts';

describe("a widget's loader in a run", () => {
  test('shows while its node is queued or running, unless the run shows none for it', () => {
    expect(loadingStateOf('queued', true)).toBe('loading');
    expect(loadingStateOf('running', true)).toBe('loading');
    expect(loadingStateOf('running', false)).toBe('re-loading');
    for (const finished of ['done', 'failed', 'cancelled'] as const) {
      expect(loadingStateOf(finished, true)).toBe('idle');
    }
  });
});

describe("a run's record", () => {
  test('counts the nodes done and failed', () => {
    expect(
      finishedCounts(['done', 'queued', 'failed', 'done', 'cancelled'])
    ).toEqual({ doneCount: 2, failedCount: 1 });
  });

  const run = (seq: number): DagboardRun => ({
    seq,
    functionIds: {},
    nodeCount: 0,
    doneCount: 0,
    failedCount: 0,
    resultNodeIds: [],
    startedAt: 0,
  });

  test('the latest of the runs is the one started last', () => {
    expect(latestRun([run(2), run(5), run(3)])?.seq).toBe(5);
    expect(latestRun([])).toBeUndefined();
  });
});

describe("applying a node's results", () => {
  const n = (name: string, value: number) => ({
    name,
    container: 'scalar' as const,
    type: 'int' as const,
    value,
  });
  const before = {
    valuesByNodeId: { 4: { values: [n('a', 1), n('b', 2)] } },
    resultsByNodeId: { 4: { values: [n('', 0)] } },
  } as unknown as DagboardState;
  const answer = {
    values: { values: [n('b', 3)] },
    results: { values: [n('', 9)], logs: [] },
  } as {
    values: ErrorOrNamedVariableWithValues;
    results: ErrorOrNamedVariableWithValues;
  };
  const apply = (
    recipe: (state: Draft<DagboardState>) => void
  ): DagboardState => produce(before, recipe);

  test('a merge keeps the values the answer leaves out', () => {
    const after = apply((state) => mergeResults(state, 4, answer, {}));
    expect(after.valuesByNodeId[4]).toEqual({
      error: undefined,
      values: [n('a', 1), n('b', 3)],
    });
    expect(after.resultsByNodeId[4]).toEqual({
      error: undefined,
      values: [n('', 9)],
      logs: [],
    });
  });

  test("a replace keeps nothing of the node's earlier values", () => {
    const after = apply((state) => replaceResults(state, 4, answer, {}));
    expect(after.valuesByNodeId[4]).toEqual(answer.values);
    expect(after.resultsByNodeId[4]).toEqual(answer.results);
  });
});
