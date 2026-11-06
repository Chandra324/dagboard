// The mq-init fixtures both editions share (@microquant/conformance's, the ones that aren't enterprise-only),
// run by the conformance runner against the router over postMessage, with
// fakes of the bricks they use, a store over an in-memory IndexedDB and a fake runtime host with
// the metadata the fixtures recorded. They must pass, apart from four that get the answers
// single-user's design gives. All of them run over each storage driver too. Also checks that every
// dagboard they store passes DagService/Validate, as mq-init's test.sh does.

import type { JsonValue } from '@bufbuild/protobuf';
import { DEFAULT_FIXTURES, loadFixture, parseRequestName, PUT_OBJECT, requestFiles, run, type RunSummary } from '@microquant/conformance';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createRouter } from '../src/router.ts';
import type { ObjectStore, StorageDriver } from '../src/store/index.ts';
import { DRIVERS } from './store/drivers.ts';
import { DIFFERENT, mqInitServices } from './store/fixtures.ts';
import { MonoserverTarget, MqInitExecutor } from './target.ts';

const files = requestFiles(DEFAULT_FIXTURES);
let targets: MonoserverTarget[] = [];
let stores: ObjectStore[] = [];

const target = (parallelization: number, driver?: StorageDriver): MonoserverTarget => {
  const services = mqInitServices(driver);
  const t = new MonoserverTarget(createRouter({ executor: new MqInitExecutor(), parallelization, ...services }));
  targets.push(t);
  stores.push(services.store);
  return t;
};

afterEach(() => {
  targets.forEach((t) => t.close());
  stores.forEach((s) => s.close());
  targets = [];
  stores = [];
});

const shared = files.map(parseRequestName);

describe('mq-init DagService fixtures', () => {
  const fixtures = shared.filter(({ method }) => method.startsWith('mq.dag.DagService/'));

  it('are the six recorded ones', () => {
    expect(fixtures.map(({ n }) => n)).toEqual(['40', '44', '54', '64', '65', '66']);
  });

  for (const { n, method } of fixtures) {
    it(`${n}: ${method}`, async () => {
      for (const parallelization of [1, 8]) {
        const summary = await run(target(parallelization), { only: [n] });
        expect(summary.results).toEqual([{ n, method }]);
      }
    });
  }
});

describe('mq-init object-store and function fixtures', () => {
  const fixtures = shared.filter(({ method }) => /^mq\.(object_store\.SimpleObjectStore|faasd\.FunctionService)\//.test(method));
  let summary: RunSummary;

  // In order, since they read what the ones before them saved
  beforeAll(async () => {
    summary = await run(target(1), { only: fixtures.map(({ n }) => n) });
  });

  it('are the 37 recorded ones', () => {
    expect(fixtures.map(({ n }) => n)).toEqual([
      '27', '41', '42', '43', '45', '46', '47', '48', '49', '50', '51', '52', '53', '55', '56', '58', '59', '60', '61', '62', '63', '67',
      '68', '69', '71', '72', '76', '77', '78', '79', '80', '82', '85', '86', '87', '88', '89',
    ]);
  });

  for (const { n, method } of fixtures) {
    if (Object.hasOwn(DIFFERENT, n)) {
      it(`${n}: ${method} differs: ${DIFFERENT[n].why}`, () => {
        expect(summary.results.find((r) => r.n === n)?.failure).toMatch(DIFFERENT[n].failure);
      });
    } else {
      it(`${n}: ${method}`, () => {
        expect(summary.results.find((r) => r.n === n)).toEqual({ n, method });
      });
    }
  }
});

describe.each(DRIVERS)('all of mq-init fixtures, over the $name driver,', ({ storage }) => {
  it('pass or differ by design', async () => {
    const summary = await run(target(1, storage()()));
    expect(summary.failed).toEqual(Object.keys(DIFFERENT));
    expect(summary.results.filter((r) => r.skipped === undefined).map((r) => r.n)).toEqual(shared.map(({ n }) => n));
    expect(summary.results.filter((r) => r.skipped !== undefined)).toEqual([]);
  });
});

describe('mq-init dagboards pass DagService/Validate', () => {
  for (const file of files) {
    const fixture = loadFixture(DEFAULT_FIXTURES, file);
    const object = (fixture.request as { object?: { '@type'?: string; dag?: JsonValue } }).object;
    if (fixture.method !== PUT_OBJECT || object?.['@type'] !== 'mq.dagboard.Dagboard') {
      continue;
    }
    it(fixture.n, async () => {
      await expect(target(1).call('mq.dag.DagService/Validate', object.dag ?? {})).resolves.toEqual({ ok: true, response: { items: {} } });
    });
  }
});
