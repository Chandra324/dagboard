// The sequencer that splits a package's test files into Vitest's shards by their times
// (vitest-sequencer.mjs).
import { describe, expect, test } from 'vitest';
import { FILE, timedShard } from '../vitest-sequencer.mjs';

describe("the sequencer's shards", () => {
  const files = ['p/a', 'p/b', 'p/c', 'p/d', 'p/e', 'p/f'];
  const times = { 'p/a': 30, 'p/b': 20, 'p/c': 10, 'p/d': 10, 'p/e': 5, 'p/f': 5 };
  const shards = (count: number, t: Record<string, number> = times, fs: string[] = files) =>
    Array.from({ length: count }, (_, i) => timedShard(fs, (f) => f, t, i + 1, count));

  test('hold every file once, the longest first into the part with the least time', () => {
    const parts = shards(2);
    // With the time each file takes to load: 30.5 + 10.5 = 41, and 20.5 + 10.5 + 5.5 + 5.5 = 42
    expect(parts).toEqual([
      ['p/a', 'p/d'],
      ['p/b', 'p/c', 'p/e', 'p/f'],
    ]);
    expect(parts.flat().sort()).toEqual(files);
  });

  test("count a file the times lack as their median, and break ties by path, so every shard splits alike", () => {
    expect(shards(3, { 'p/a': 9, 'p/b': 1, 'p/c': 3 }, ['p/c', 'p/x', 'p/a', 'p/b'])).toEqual([['p/a'], ['p/c', 'p/b'], ['p/x']]);
    expect(shards(2, {}, ['p/b', 'p/a', 'p/c'])).toEqual([['p/a', 'p/c'], ['p/b']]);
    expect(FILE).toBeGreaterThan(0);
  });
});
