import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FunctionServiceBridge } from '../src/encoder/bridge.ts';
import { checkerId } from '../src/encoder/checker.ts';
import { runEncoderVectors } from '../src/encoder/run.ts';
import { checkName, loadEncoderVectors } from '../src/encoder/vectors.ts';
import { fail, fixturesDir, ok } from './fake-target.ts';
import { COMPUTE, functionService, type Override, output, SAVE } from './fake-function-service.ts';

const vectors = loadEncoderVectors();
const checks = vectors.flatMap((v) => v.directions.map((d) => checkName(v.id, d)));

const lines = () => {
  const log: string[] = [];
  return { log, logger: (line: string) => void log.push(line) };
};

// The known failures' issues, which the expectations name through these: the public repo's export
// rewrites a #-number in running text, but not one in quotes (oss-export).
const [I1, I7, I50, I323] = ['#1', '#7', '#50', '#323'];

const knownFile = (entries: Record<string, Record<string, string>>): string => {
  const file = join(fixturesDir({}), 'known.json');
  writeFileSync(file, JSON.stringify(entries));
  return file;
};

async function runWith(override?: Override, options: { known?: string; only?: string[] } = {}) {
  const target = functionService(vectors, override);
  const { log, logger } = lines();
  const summary = await runEncoderVectors(new FunctionServiceBridge(target), { ...options, log: logger });
  return { summary, log, target };
}

describe('the encoder vectors, against their own answers', () => {
  it('all pass', async () => {
    const { summary, log } = await runWith();
    expect(summary).toMatchObject({ failed: [], knownFailed: [], nowPassing: [], ok: true });
    expect(summary.results.map((r) => checkName(r.id, r.direction))).toEqual(checks);
    expect(log.at(-1)).toBe(`All ${checks.length} checks were Ok!`);
  });

  it('saves each checker brick once, with the type and runtime environment of mq-init', async () => {
    const { target } = await runWith();
    const saves = target.calls.filter((c) => c.method === SAVE);
    const ids = new Set(vectors.flatMap((v) => v.directions.map((d) => checkerId(d, v.dataType))));
    expect(saves.map((c) => (c.body as { function_code: { function_id: string } }).function_code.function_id).sort()).toEqual([...ids].sort());
    expect(saves[0].body).toMatchObject({ function_code: { runtime_env_id: { org: 'test', bucket: 'shared', name: 'examples' } } });
    expect(target.calls.filter((c) => c.method === COMPUTE)).toHaveLength(checks.length);
  });

  it('sends -0 as "-0", which JSON.stringify would write as 0', async () => {
    const { target } = await runWith(undefined, { only: ['scalars/float-negative-zero'] });
    const decode = target.calls.find((c) => c.method === COMPUTE && JSON.stringify(c.body).includes('"x"'));
    expect(JSON.stringify(decode?.body)).toContain('{"scalar":{"float":"-0"}}');
  });

  it('runs only the vectors or files asked for', async () => {
    const { summary, log } = await runWith(undefined, { only: ['multimaps', 'scalars/float'] });
    expect([...new Set(summary.results.map((r) => r.id))]).toEqual([
      'multimaps/map', 'multimaps/map-strings', 'multimaps/map-untyped', 'multimaps/map-timestamps',
      'multimaps/orderedmap', 'multimaps/multimap', 'multimaps/pairs', 'scalars/float',
    ]);
    expect(log[0]).toMatch(/^Running encoder vectors \[multimaps scalars\/float\] in: /);
    await expect(runWith(undefined, { only: ['nope'] })).rejects.toThrow('No vectors match nope');
  });
});

describe('runEncoderVectors', () => {
  const wrongNanos: Override = (id, direction) =>
    (id === 'timestamps/timestamp-nanos' && direction === 'decode'
      ? output('x', { scalar: { string: JSON.stringify({ kind: 'timestamp', value: '2024-01-02T03:04:05.123457Z' }) } })
      : undefined);

  it('fails a mismatching native value, and says where', async () => {
    const { summary, log } = await runWith(wrongNanos);
    expect(summary).toMatchObject({ failed: ['timestamps/timestamp-nanos decode'], ok: false });
    expect(summary.results.find((r) => r.failure)?.failure)
      .toBe('Mismatching native value\n\n  $.value: got "2024-01-02T03:04:05.123457Z", expected "2024-01-02T03:04:05.123456789Z"');
    expect(log.at(-1)).toBe(`There was 1/${checks.length} error, in timestamps/timestamp-nanos decode`);
  });

  it("doesn't fail the run on a known failure, and reports one that passes", async () => {
    const known = knownFile({ 'timestamps/timestamp-nanos': { decode: I323 }, 'scalars/float': { encode: I1 } });
    const { summary, log } = await runWith(wrongNanos, { known });
    expect(summary).toMatchObject({
      failed: [], knownFailed: ['timestamps/timestamp-nanos decode'], nowPassing: ['scalars/float encode'], ok: true,
    });
    expect(log).toContain(`Known failure, ${I323}: Mismatching native value\n\n  $.value: got "2024-01-02T03:04:05.123457Z", expected "2024-01-02T03:04:05.123456789Z"`);
    expect(log).toContain(`It passes, but it's listed as a known failure, ${I1}: remove it from known.json`);
    expect(log.slice(-3)).toEqual([
      `1 known failure, tracked in ${I323}`,
      '1 known failure passes now: scalars/float encode',
      `No errors: ${checks.length - 1}/${checks.length} checks were Ok, and the rest are known failures`,
    ]);
  });

  it('lists the issues of the known failures in number order', async () => {
    const known = knownFile({ 'scalars/int': { decode: I323, encode: I50 }, 'scalars/float': { decode: I7 } });
    const { log } = await runWith(() => fail(13, 'no'), { known, only: ['scalars/int', 'scalars/float'] });
    expect(log).toContain(`3 known failures, tracked in ${I7} ${I50} ${I323}`);
  });

  it('fails a mismatching wire value', async () => {
    const { summary } = await runWith((id, d) => (id === 'arrays/floats-float32' && d === 'encode'
      ? output('x', { series: { values: { floats: { items: [0.1, 1.25] } } } }) : undefined));
    expect(summary.results.find((r) => r.failure)?.failure).toBe('Mismatching wire value\n\n  $.series.values.floats.items[1]: got 1.25, expected 1.5');
  });

  it('passes a vector without a wire value only when the bridge refuses to encode it', async () => {
    const only = ['scalars/int64-over-max'];
    expect((await runWith(undefined, { only })).log).toContain('Ok (failed as expected: error 13: Value out of range)');
    expect((await runWith(() => output('x', { error: { code: 'INTERNAL', message: 'no' } }), { only })).summary.ok).toBe(true);
    const encoded = await runWith(() => output('x', { scalar: { string: 'x' } }), { only });
    expect(encoded.summary.results[0].failure).toBe('Encoded as {"scalar":{"string":"x"}}, where encoding must fail');
    // The checker brick's own exception isn't the encoder's refusal
    const raised = await runWith(() => ok({ functionId: 'x', logs: [], error: { code: '2', message: 'ValueError: bad' } }), { only });
    expect(raised.summary.results[0].failure).toBe("the checker brick couldn't build the value: ValueError: bad");
  });

  it.each([
    ['an error status', fail(13, 'tzinfo argument must be None'), 'Decoding failed: error 13: tzinfo argument must be None'],
    ["the checker's exception", ok({ error: { code: '2', message: "TypeError: can't describe a Foo" } }), "Decoding failed: the checker brick couldn't describe the value: TypeError: can't describe a Foo"],
    ['no description', output('x', { scalar: { int: '1' } }), 'Decoding failed: the checker brick returned {"scalar":{"int":"1"}}, not a description'],
    ['text that isn\'t JSON', output('x', { scalar: { string: 'nan' } }), 'Decoding failed: the checker brick returned "nan", not JSON'],
    ['an answer that isn\'t a description', output('x', { scalar: { string: '{"kind":"set"}' } }), "The checker brick's answer isn't a description: $: expected a scalar's description, not {\"kind\":\"set\"}"],
    ['no output', ok({ outputs: { items: [{ name: 'a', value: {} }] } }), 'Decoding failed: Compute gave no output: {"outputs":{"items":[{"name":"a","value":{}}]}}'],
  ])('fails a decode check on %s', async (_, reply, failure) => {
    const { summary } = await runWith(() => reply, { only: ['scalars/int'] });
    expect(summary.results[0]).toEqual({ id: 'scalars/int', direction: 'decode', failure });
  });

  it('fails an encode check on an answer that isn\'t a wire value', async () => {
    const { summary } = await runWith(() => output('x', { scalar: { int: 'forty' } }), { only: ['scalars/int'] });
    expect(summary.results[1].failure).toBe('The answer isn\'t a wire_types.Value: $.scalar.int: "forty" isn\'t an int64');
  });

  it('fails every check whose checker brick declares another type, and saves it once', async () => {
    const service = functionService(vectors);
    const target = new (service.constructor as typeof import('./fake-target.ts').FakeTarget)((method, body, user) =>
      (method === SAVE ? ok({ inputs: [{ name: 'x', spec: { dataType: { series: { index: [], values: 'UNKNOWN', container: 'LIST' } } } }] }) : service.call(method, body, user)));
    const summary = await runEncoderVectors(new FunctionServiceBridge(target), { only: ['scalars/float', 'scalars/float-nan'] });
    expect(summary.results.filter((r) => r.direction === 'decode').map((r) => r.failure)).toEqual([
      'Decoding failed: the decode checker declares {"series":{"container":"LIST"}}, not {"scalar":"FLOAT"}',
      'Decoding failed: the decode checker declares {"series":{"container":"LIST"}}, not {"scalar":"FLOAT"}',
    ]);
    expect(target.calls.filter((c) => c.method === SAVE)).toHaveLength(2);
  });

  it("reports a SaveTmpFunction error, and a call the target can't make", async () => {
    const target = functionService(vectors);
    const failing = new FunctionServiceBridge({ name: 'x', call: (method, body, user) => (method === SAVE ? Promise.resolve(fail(5, "No bucket 'test'")) : target.call(method, body, user)) });
    expect((await failing.decode({ scalar: 'INT' }, { scalar: { int: '1' } }))).toEqual({
      ok: false, refused: false, message: "SaveTmpFunction failed for the decode checker: error 5: No bucket 'test'",
    });
    const unreachable = new FunctionServiceBridge({ name: 'x', call: () => Promise.reject(new Error("can't reach")) });
    expect(await unreachable.encode({ scalar: 'INT' }, { kind: 'int', value: '1' })).toEqual({ ok: false, refused: false, message: "can't reach" });
  });
});
