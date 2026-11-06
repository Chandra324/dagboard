import { copyFileSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { canonical } from '../src/compare.ts';
import {
  type Answer, BEFORE, DEFAULT_ENGINE_VECTORS, engineBricks, type EngineSetup, type EngineVector, engineVectorFiles,
  loadEngineVectors, matchAnswer, runEngineVectors,
} from '../src/engine-vectors.ts';
import { ADMIN, type Reply, TargetFailure } from '../src/target.ts';
import { FakeTarget, fail, ok, VectorReplay } from './fake-target.ts';

const lines = () => {
  const log: string[] = [];
  return { log, logger: (line: string) => void log.push(line) };
};

const vectors = loadEngineVectors();

/** A vectors folder with these vectors, by name. */
function vectorsDir(files: Record<string, unknown>): string {
  const dir = mkdtempSync(join(tmpdir(), 'vectors-'));
  for (const [name, content] of Object.entries(files)) {
    writeFileSync(join(dir, `${name}.json`), typeof content === 'string' ? content : JSON.stringify(content, null, 2));
  }
  return dir;
}

const COMPUTE = 'mq.dag.DagService/Compute';
const results = (...ids: number[]) => ({ results: ids.map((id) => ({ id, version: '' })) });
const vector = (answers: Answer[], extra: object = {}) =>
  ({ about: 'a vector', method: COMPUTE, request: { dag: {} }, answers, ...extra });

describe('the engine vectors', () => {
  it('load, and each has an answer', () => {
    expect(vectors.length).toBe(engineVectorFiles(DEFAULT_ENGINE_VECTORS).length);
    expect(vectors.filter((v) => v.answers.length === 0).map((v) => v.name)).toEqual([]);
  });

  it('give each function id one brick, as vector_bricks.py needs', () => {
    expect(Object.keys(engineBricks(vectors)).length).toBeGreaterThan(0);
  });

  // An in-process target gets each vector's bricks only. The empty id is the brick that doesn't exist.
  it('list the bricks their requests use', () => {
    type Request = { dag?: { nodes?: Record<string, { function?: { functionId?: string } }> } };
    for (const v of vectors) {
      const nodes = [v.before, v.request].flatMap((r) => Object.values((r as Request | undefined)?.dag?.nodes ?? {}));
      const used = new Set(nodes.flatMap((node) => (node.function?.functionId ? [node.function.functionId] : [])));
      expect([v.name, Object.keys(v.bricks).sort()]).toEqual([v.name, [...used].sort()]);
    }
  });

  it('pass against their recorded answers, every answer and each run the same', async () => {
    const { log, logger } = lines();
    const summary = await runEngineVectors(new VectorReplay(), { runs: 4, log: logger });
    expect(summary).toMatchObject({ ran: vectors.length, failed: [], ok: true });
    expect(log.at(-1)).toBe(`All ${vectors.length} vectors were Ok!`);
    expect((await runEngineVectors(new VectorReplay(undefined, true), { runs: 2 })).ok).toBe(true);
  });

  it('give a target their bricks and typing before their calls', async () => {
    const target = new VectorReplay();
    await runEngineVectors(target, { only: ['compute-chain', 'validate-scalar-groups-strict'] });
    expect(target.setups).toEqual([
      { name: 'compute-chain', bricks: vectors.find((v) => v.name === 'compute-chain')!.bricks, optimistic: true },
      { name: 'validate-scalar-groups-strict', bricks: {}, optimistic: false },
    ]);
    expect(target.calls.map((c) => [c.method, c.user])).toEqual([[COMPUTE, ADMIN], ['mq.dag.DagService/Validate', ADMIN]]);
  });
});

describe('matchAnswer', () => {
  const answers: Answer[] = [{ response: results(1, 2) }, { response: results(1) }, { error: { code: 3, message: 'bad', details: [] } }];

  it("matches a response after test.sh's normalisation, and names which", () => {
    expect(matchAnswer(answers, ok({ computationUuid: 'u', results: [{ id: 2, version: '' }, { id: 1, version: '' }] })))
      .toEqual({ index: 0 });
    expect(matchAnswer(answers, ok(results(1)))).toEqual({ index: 1 });
  });

  it('matches an error by code and detail keys, not message', () => {
    expect(matchAnswer(answers, fail(3, 'other text'))).toEqual({ index: 2 });
  });

  it('shows the differences from the closest answer', () => {
    expect(matchAnswer(answers, ok(results(2)))).toEqual({
      failure: 'Mismatching Response, closest to answer 2 of 3\n\n  $.results[0].id: got 2, expected 1',
    });
    expect(matchAnswer(answers, fail(5))).toEqual({ failure: 'Mismatching Error\n\n  $.code: got 5, expected 3' });
  });

  it('fails a response where only errors pass, an error where only responses pass, and no answers', () => {
    expect(matchAnswer([answers[2]], ok({}))).toEqual({ failure: 'Missing Error: expected {"code":3,"details":[],"message":"bad"}' });
    expect(matchAnswer([answers[0]], fail(13, 'boom'))).toEqual({ failure: 'Error: {"code":13,"details":[],"message":"boom"}' });
    expect(matchAnswer([], ok({}))).toEqual({ failure: 'No recorded answers: record them with --record' });
  });
});

describe('runEngineVectors', () => {
  const dir = vectorsDir({
    one: vector([{ response: results(1) }]),
    two: vector([{ response: results(1) }, { response: results(2) }], { optimistic: false, request: { dag: { nodes: {} } } }),
  });

  it('passes any recorded answer, and logs which', async () => {
    let n = 0;
    const target = new FakeTarget(() => ok(results(1 + (n++ % 2))));
    const { log, logger } = lines();
    expect(await runEngineVectors(target, { vectors: dir, only: ['two'], runs: 2, log: logger })).toMatchObject({ ran: 1, ok: true });
    expect(log).toEqual([
      `Running vectors [two] in: ${dir}`,
      `> two: testing ${COMPUTE}@fake, 2 runs`, 'Ok (answers 1, 2 of 2)',
      '\n*** Testing Done! ***\n', 'Target: fake', 'The vector was Ok!',
    ]);
  });

  it('fails a deterministic target that changes its answer', async () => {
    let n = 0;
    const target = Object.assign(new FakeTarget(() => ok(results(1 + (n++ % 2)))), { deterministic: true });
    const summary = await runEngineVectors(target, { vectors: dir, only: ['two'], runs: 3 });
    expect(summary.results[0].failure).toBe('Run 2: answer 2, where run 1 gave answer 1: fake must give the same answer on every run');
  });

  it("fails a wrong answer, a call the target can't make, and a vector it can't load", async () => {
    const broken = vectorsDir({ a: vector([{ response: results(1) }]), b: '{', c: { about: 'no method' } });
    const summary = await runEngineVectors(new FakeTarget(() => ok(results(9))), { vectors: broken });
    expect(summary).toMatchObject({ ran: 3, failed: ['a', 'b', 'c'], ok: false });
    expect(summary.results[0].failure).toBe('Mismatching Response\n\n  $.results[0].id: got 9, expected 1');
    expect(summary.results[1].failure).toMatch(/^Can't load the vector: b\.json: /);
    expect(summary.results[2].failure).toBe('Can\'t load the vector: c.json: "method" must be mq.dag.DagService/<Method>');
    const unreachable = new FakeTarget(() => Promise.reject(new TargetFailure('no route')));
    expect((await runEngineVectors(unreachable, { vectors: dir, only: ['one'] })).results[0].failure).toBe('The request failed: no route');
  });

  it('fails a vector name that has no file', async () => {
    const summary = await runEngineVectors(new FakeTarget(() => ok(results(1))), { vectors: dir, only: ['one', 'nope'] });
    expect(summary).toMatchObject({ ran: 2, failed: ['nope'], ok: false });
    expect(summary.results[1]).toEqual({ name: 'nope', method: '', failure: 'No such vector: nope.json' });
  });

  it('skips the vectors the target says it can\'t run', async () => {
    // As the HTTP target says it, of a stack whose dagger types optimistically
    const prepareEngine = ({ optimistic }: EngineSetup) => (optimistic ? undefined : 'needs dagger with optimistic typing off (--optimistic false)');
    const target = Object.assign(new FakeTarget(() => ok(results(1))), { prepareEngine });
    const { log, logger } = lines();
    const summary = await runEngineVectors(target, { vectors: dir, log: logger });
    expect(summary).toMatchObject({ ran: 1, failed: [], ok: true });
    expect(summary.results[1]).toEqual({ name: 'two', method: COMPUTE, skipped: 'needs dagger with optimistic typing off (--optimistic false)' });
    expect(log.slice(-3)).toEqual(['Target: fake', 'Skipped 1 vector', 'The vector was Ok!']);
  });

  it('records every distinct answer, normalised and in order, and keeps the rest of the file', async () => {
    const recorded = mkdtempSync(join(tmpdir(), 'vectors-'));
    copyFileSync(join(dir, 'two.json'), join(recorded, 'two.json'));
    const replies = [ok({ computationUuid: 'u1', results: [{ version: '', id: 2 }] }), ok(results(1)), fail(3, 'bad'), ok({ computationUuid: 'u2', ...results(2) })];
    let n = 0;
    const { log, logger } = lines();
    expect((await runEngineVectors(new FakeTarget(() => replies[n++]), { vectors: recorded, runs: 4, record: true, log: logger })).ok).toBe(true);
    const file = readFileSync(join(recorded, 'two.json'), 'utf8');
    expect(JSON.parse(file)).toEqual({
      about: 'a vector', method: COMPUTE, request: { dag: { nodes: {} } }, optimistic: false,
      answers: [{ error: { code: 3, details: [], message: 'bad' } }, { response: results(1) }, { response: results(2) }],
    });
    expect(file.endsWith('}\n')).toBe(true);
    expect(log.slice(1, 3)).toEqual([`> two: recording ${COMPUTE}@fake, 4 runs`, 'Recorded 3 answers, changed']);
    expect(log.at(-1)).toBe('Recorded 1 vector');
  });

  describe('with a before', () => {
    const before = { dag: { nodes: { 1: {} } } };
    const request = { dag: {}, subdagRoots: [1], knownComputationUuid: BEFORE };
    const dir = vectorsDir({ known: vector([{ response: results(1) }], { before, request }) });
    // answers before with a new computationUuid, and the request with its node ids
    const computing = (beforeReply: (n: number) => Reply = (n) => ok({ computationUuid: `u${n}`, results: [] })) => {
      let n = 0;
      return new FakeTarget((_, body) => (canonical(body) === canonical(before) ? beforeReply(++n) : ok(results(1))));
    };

    it('sends it first on every run, and names its computationUuid in the request', async () => {
      const target = computing();
      expect((await runEngineVectors(target, { vectors: dir, runs: 2 })).ok).toBe(true);
      expect(target.calls.map((c) => c.body)).toEqual([
        before, { ...request, knownComputationUuid: 'u1' }, before, { ...request, knownComputationUuid: 'u2' },
      ]);
    });

    it("records the request's answers only", async () => {
      const recorded = mkdtempSync(join(tmpdir(), 'vectors-'));
      copyFileSync(join(dir, 'known.json'), join(recorded, 'known.json'));
      expect((await runEngineVectors(computing(), { vectors: recorded, runs: 3, record: true })).ok).toBe(true);
      expect(JSON.parse(readFileSync(join(recorded, 'known.json'), 'utf8'))).toMatchObject({ before, request, answers: [{ response: results(1) }] });
    });

    it('fails a run whose before gets an error or no computationUuid', async () => {
      const failure = async (target: FakeTarget) => (await runEngineVectors(target, { vectors: dir })).results[0].failure;
      expect(await failure(computing(() => fail(13, 'boom')))).toBe('The request failed: "before" got an error: {"code":13,"details":[],"message":"boom"}');
      expect(await failure(computing(() => ok({ results: [] })))).toBe('The request failed: "before" got no computationUuid');
    });

    it("isn't needed by a request that doesn't name it, and a request can't name it without one", async () => {
      const unnamed = vectorsDir({ a: vector([{ response: results(1) }], { before, request: { dag: {} } }) });
      const target = computing(() => fail(13, 'boom'));
      expect((await runEngineVectors(target, { vectors: unnamed })).ok).toBe(true);
      expect(target.calls.map((c) => c.body)).toEqual([before, { dag: {} }]);
      const lacking = vectorsDir({ a: vector([{ response: results(1) }], { request }), b: vector([], { before: [], request }) });
      expect((await runEngineVectors(target, { vectors: lacking })).results.map((r) => r.failure)).toEqual([
        'Can\'t load the vector: a.json: a knownComputationUuid of "$before" needs "before"',
        'Can\'t load the vector: b.json: "before" must be an object',
      ]);
    });
  });

  it('reports a missing folder and bad runs', async () => {
    const target = new FakeTarget(() => ok({}));
    await expect(runEngineVectors(target, { vectors: '/no/such/vectors' })).rejects.toThrow('Missing directory: /no/such/vectors');
    await expect(runEngineVectors(target, { vectors: dir, runs: 0 })).rejects.toThrow('runs must be a whole number from 1, not 0');
  });
});

describe('engineBricks', () => {
  const v = (name: string, bricks: EngineVector['bricks']) => ({ name, bricks }) as EngineVector;

  it('merges the bricks, and refuses two for one id', () => {
    const id = { result: { echo: true } };
    expect(engineBricks([v('a', { 'f/id': id }), v('b', { 'f/id': { result: { echo: true } }, 'f/x': {} })])).toEqual({ 'f/id': id, 'f/x': {} });
    expect(() => engineBricks([v('a', { 'f/id': id }), v('b', { 'f/id': {} })])).toThrow("a.json and b.json give 'f/id' different bricks");
  });
});
