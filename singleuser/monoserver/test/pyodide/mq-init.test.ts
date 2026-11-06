// The shared mq-init object-store and function fixtures (@microquant/conformance's) on Pyodide,
// run by the conformance runner against the router over postMessage, as test/mq-init.test.ts runs
// them on a fake host. Here SaveTmpFunction reads each brick's metadata in the Pyodide host, Compute
// runs the echo brick there, and ValidateSyntax checks code there. The pool also runs multi-user's
// runtime, test.shared/examples, which the fixtures' bricks name. The libraries are the assets',
// so the same fixtures differ by design.

import { DEFAULT_FIXTURES, parseRequestName, requestFiles, run, type RunSummary } from '@microquant/conformance';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DIFFERENT, MQ_INIT_RUNTIME, mqInitServices } from '../store/fixtures.ts';
import { MonoserverTarget } from '../target.ts';
import { pyodideMonoserver, type PyodideMonoserver } from '../../src/node/pyodide-monoserver.ts';

const fixtures = requestFiles(DEFAULT_FIXTURES).map(parseRequestName)
  .filter(({ method }) => /^mq\.(object_store\.SimpleObjectStore|faasd\.FunctionService)\//.test(method));
// The ones the Pyodide host answers: SaveTmpFunction, Compute and ValidateSyntax
const ON_PYODIDE = ['41', '42', '58', '59', '72', '88', '89'];

let monoserver: PyodideMonoserver;
let target: MonoserverTarget;
let summary: RunSummary;

// In order, since they read what the ones before them saved
beforeAll(async () => {
  const { store } = mqInitServices();
  monoserver = await pyodideMonoserver({ store }, [MQ_INIT_RUNTIME]);
  target = new MonoserverTarget(monoserver.router);
  summary = await run(target, { only: fixtures.map(({ n }) => n) });
});

afterAll(() => {
  target?.close();
  monoserver?.close();
});

describe('mq-init object-store and function fixtures on Pyodide', () => {
  it('include those that call the runtime host', () => {
    expect(fixtures.map(({ n }) => n)).toEqual(expect.arrayContaining(ON_PYODIDE));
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
