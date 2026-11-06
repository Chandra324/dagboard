import { describe, expect, it } from 'vitest';
import { checkDagboard, staleness } from '../src/dagboard.ts';
import { run } from '../src/runner.ts';
import { ADMIN } from '../src/target.ts';
import { FakeTarget, fail, fixturesDir, ok } from './fake-target.ts';

const dagboard = (nodes: Record<string, unknown>) =>
  ({ bucket: 'b', object: { '@type': 'mq.dagboard.Dagboard', dag: { nodes } } });

const sqrtNode = { function: { functionId: 'math.sqrt', inputs: [{ name: 'x' }], outputs: [{ name: '' }] } };
const sqrt = ok({ metadata: { inputs: [{ name: 'x' }], outputs: [{ name: '' }] } });

const answers = (validate = ok({ items: {} }), getFunction = sqrt) => new FakeTarget((method) =>
  method === 'mq.dag.DagService/Validate' ? validate
    : method === 'mq.faasd.FunctionService/GetFunction' ? getFunction : ok({}));

const check = async (target: FakeTarget, request: unknown) => {
  const log: string[] = [];
  return { failure: await checkDagboard(target, request, ADMIN, (line) => void log.push(line)), log };
};

describe('checkDagboard', () => {
  it('validates the DAG and checks function nodes against their bricks', async () => {
    const target = answers();
    expect(await check(target, dagboard({ 1: sqrtNode, 2: { widget: {} } })))
      .toEqual({ failure: undefined, log: ['Ok (valid DAG)', 'Ok (function nodes match their bricks)'] });
    expect(target.calls.map((c) => [c.method, c.body])).toEqual([
      ['mq.dag.DagService/Validate', { nodes: { 1: sqrtNode, 2: { widget: {} } } }],
      ['mq.faasd.FunctionService/GetFunction', { functionId: 'math.sqrt' }],
    ]);
  });

  it('checks only dagboards', async () => {
    const target = answers();
    expect(await check(target, { object: { '@type': 'mq.settings.UserSettings' } })).toEqual({ failure: undefined, log: [] });
    expect(target.calls).toEqual([]);
  });

  it('fails a DAG with node errors', async () => {
    const { failure } = await check(answers(ok({ items: { 1: { message: 'bad arc' } } })), dagboard({}));
    expect(failure).toBe('Invalid DAG\n\n{"items":{"1":{"message":"bad arc"}}}');
    expect((await check(answers(fail(3, 'no')), dagboard({}))).failure).toMatch(/^Invalid DAG/);
  });

  it('accepts a Validate response without items', async () => {
    expect((await check(answers(ok({})), dagboard({}))).failure).toBeUndefined();
  });

  it('fails a node that has fallen behind its brick', async () => {
    const changed = ok({ metadata: { inputs: [{ name: 'x' }, { name: 'y' }], outputs: [{ name: 'root' }] } });
    expect((await check(answers(undefined, changed), dagboard({ 1: sqrtNode }))).failure).toBe(
      'Stale node 1 (math.sqrt): lacks input "y"; lacks output "root"; lists output "", which the brick no longer has');
  });

  it("skips nodes whose brick the target doesn't have", async () => {
    expect(await check(answers(undefined, fail(5, 'no such function')), dagboard({ 1: sqrtNode })))
      .toEqual({ failure: undefined, log: ['Ok (valid DAG)', 'Skipped node 1 (math.sqrt): no such brick', 'Ok (function nodes match their bricks)'] });
  });

  it('runs after a PutObject fixture, even one that expects an error', async () => {
    const dir = fixturesDir({
      '1.req.mq.object_store.SimpleObjectStore.PutObject.json': dagboard({ 1: sqrtNode }), '1.err.json': { code: 7 },
    });
    const target = new FakeTarget((method) =>
      method.endsWith('/PutObject') ? fail(7, 'denied') : method.endsWith('/Validate') ? ok({ items: { 1: {} } }) : sqrt);
    expect((await run(target, { fixtures: dir })).results[0].failure).toMatch(/^Invalid DAG/);
  });
});

// As mq-init's test.sh says them: the multi-user side checks that they agree
describe('staleness', () => {
  const node = { id: '1', fid: 'f', inputs: ['a', 'b', null], outputs: [''] };
  const lists = (what: string) => `lists ${what}, which the brick no longer has`;

  it('finds none when the brick has the same names, in any order', () => {
    expect(staleness(node, { inputs: [{ name: 'b' }, { name: 'a' }, {}], outputs: [{ name: '' }] })).toEqual([]);
  });

  it('lists every kind of difference', () => {
    expect(staleness(node, { inputs: [{ name: 'a' }, { name: 'c' }], outputs: [{ name: 'out' }] })).toEqual([
      'lacks input "c"', lists('input "b"'), lists('input ""'), 'lacks output "out"', lists('output ""'),
    ]);
  });

  it('counts no metadata as no names, and reads names from maps too', () => {
    expect(staleness(node, undefined)).toEqual([lists('input "a"'), lists('input "b"'), lists('input ""'), lists('output ""')]);
    expect(staleness(node, { inputs: { a: { name: 'a' } }, outputs: null })).toEqual([lists('input "b"'), lists('input ""'), lists('output ""')]);
  });
});
