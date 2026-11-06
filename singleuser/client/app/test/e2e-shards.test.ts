// The browser tests' shards (e2e/shards.ts): dealt out in turn, so that a slow file's tests
// spread over every shard, with a serial suite's tests together.
import type { Suite, TestCase } from '@playwright/test/reporter';
import { describe, expect, it } from 'vitest';
import { dealt } from '../e2e/shards.ts';

const suite = (title: string, mode: string, parent?: Suite) => ({ title, parent, _parallelMode: mode }) as unknown as Suite;
const test = (title: string, parent: Suite, expectedStatus = 'passed', tags: string[] = []) => ({ title, parent, expectedStatus, tags }) as unknown as TestCase;
const shards = (tests: TestCase[], total: number) => [...dealt(tests, total)].map(([{ title }, shard]) => `${title}: ${shard}`);

describe("the browser tests' shards", () => {
  it("deal a file's tests out to each shard in turn, across files", () => {
    const slow = suite('repos.e2e.ts', 'parallel');
    const quick = suite('welcome.e2e.ts', 'parallel');
    const tests = [test('a', slow), test('b', slow), test('c', slow), test('d', slow), test('e', quick)];
    expect(shards(tests, 3)).toEqual(['a: 1', 'b: 2', 'c: 3', 'd: 1', 'e: 2']);
  });

  it('deal the tests tagged @daily, which take minutes, in a turn of their own, so no shard gets two while another has none', () => {
    const file = suite('repos.e2e.ts', 'parallel');
    const daily = (title: string) => test(title, file, 'passed', ['@daily']);
    // Dealt with the others, both would go to shard 1
    const tests = [daily('edit on every sample'), test('a', file), test('b', file), daily('many tabs'), test('c', file), test('d', file)];
    expect(shards(tests, 3)).toEqual(['edit on every sample: 1', 'a: 1', 'b: 2', 'many tabs: 2', 'c: 3', 'd: 1']);
  });

  it('give a skipped test no turn, and keep a serial suite together', () => {
    const file = suite('folder.e2e.ts', 'parallel');
    const serial = suite('pyodide-cdn.e2e.ts', 'serial');
    const tests = [test('a', file), test('skipped', file, 'skipped'), test('b', file), test('c', serial), test('d', serial), test('e', file)];
    expect(shards(tests, 2)).toEqual(['a: 1', 'skipped: 2', 'b: 2', 'c: 1', 'd: 1', 'e: 2']);
  });

  it("keep a serial describe's tests together inside a parallel file", () => {
    const file = suite('graph.e2e.ts', 'parallel');
    const serial = suite('on the first run', 'serial', file);
    const inner = suite('inner', 'none', serial);
    const tests = [test('a', serial), test('b', inner), test('c', file)];
    expect(shards(tests, 2)).toEqual(['a: 1', 'b: 1', 'c: 2']);
  });
});
