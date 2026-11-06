// A target with canned answers, so the runner's tests need no stack.

import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { canonical } from '../src/compare.ts';
import { type EngineSetup, type EngineVector, loadEngineVectors, namingBefore } from '../src/engine-vectors.ts';
import { loadFixture, requestFiles } from '../src/fixtures.ts';
import { ADMIN, type CallOptions, type Reply, type RpcError, type Target, type User } from '../src/target.ts';

export const ok = (response: unknown): Reply => ({ ok: true, response });
export const fail = (code: number, message = '', details: unknown[] = []): Reply =>
  ({ ok: false, error: { code, message, details } });

type Answer = (method: string, body: unknown, user: User) => Reply | Promise<Reply>;

export class FakeTarget implements Target {
  readonly name = 'fake';
  readonly skipsEnterpriseOnly: boolean;
  readonly calls: { method: string; body: unknown; user: User; options?: CallOptions }[] = [];
  private readonly answer: Answer;

  constructor(answer: Answer, skipsEnterpriseOnly = false) {
    this.answer = answer;
    this.skipsEnterpriseOnly = skipsEnterpriseOnly;
  }

  async call(method: string, body: unknown, user: User, options?: CallOptions): Promise<Reply> {
    this.calls.push({ method, body, user, options });
    return this.answer(method, body, user);
  }
}

/**
 * Answers each fixture's request in `dir` with its recorded response or error, Validate with
 * no node errors, and anything else with NotFound. A request that several fixtures make, as the
 * same user, gets their answers in turn, then the last one again.
 */
export function replay(dir: string): FakeTarget {
  const canned = new Map<string, Reply[]>();
  for (const file of requestFiles(dir)) {
    const fixture = loadFixture(dir, file);
    const key = canonical([fixture.method, fixture.request, fixture.user ?? ADMIN]);
    canned.set(key, [...canned.get(key) ?? [], fixture.error !== undefined
      ? { ok: false, error: fixture.error as RpcError }
      : ok(fixture.response ?? {})]);
  }
  return new FakeTarget((method, body, user) => {
    const answers = canned.get(canonical([method, body, user]));
    if (answers) {
      return answers.length > 1 ? answers.shift()! : answers[0];
    }
    return method === 'mq.dag.DagService/Validate' ? ok({ items: {} }) : fail(5, 'not found');
  });
}

/** A fixtures folder with these files, objects written as JSON. */
export function fixturesDir(files: Record<string, unknown>): string {
  const dir = mkdtempSync(join(tmpdir(), 'conformance-'));
  for (const [name, content] of Object.entries(files)) {
    writeFileSync(join(dir, name), typeof content === 'string' ? content : JSON.stringify(content));
  }
  return dir;
}

/**
 * Answers each engine vector in `dir` with its recorded answers in turn, then the first again,
 * as an in-process engine target would: prepareEngine says which vector's calls follow. A
 * vector's `before` gets a new computationUuid, which its request must then name.
 */
export class VectorReplay extends FakeTarget {
  readonly setups: EngineSetup[] = [];
  readonly deterministic: boolean;
  private readonly vectors: Map<string, EngineVector>;
  private readonly next = new Map<string, number>();
  private current: EngineVector | undefined;
  private computations = 0;

  /** A deterministic replay gives each vector's first answer every time. */
  constructor(dir?: string, deterministic = false) {
    super((method, body) => {
      const vector = this.current;
      if (vector?.before !== undefined && method === vector.method && canonical(body) === canonical(vector.before)) {
        return ok({ computationUuid: `computation-${++this.computations}`, results: [] });
      }
      const request = vector && namingBefore(vector.request, `computation-${this.computations}`);
      if (!vector || method !== vector.method || canonical(body) !== canonical(request)) {
        return fail(5, 'not this vector\'s request');
      }
      const i = this.next.get(vector.name) ?? 0;
      this.next.set(vector.name, deterministic ? i : (i + 1) % vector.answers.length);
      const answer = vector.answers[i];
      return 'response' in answer ? ok(answer.response) : { ok: false, error: answer.error as RpcError };
    });
    this.deterministic = deterministic;
    this.vectors = new Map(loadEngineVectors(dir).map((v) => [v.name, v]));
  }

  prepareEngine(setup: EngineSetup): undefined {
    this.setups.push(setup);
    this.current = this.vectors.get(setup.name);
    return undefined;
  }
}
