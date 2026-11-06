// R bricks through the router, in the R pool's webR host, beside Pyodide's: code that isn't
// saved, described and run in R, a dagboard that wires a Python brick's DataFrame into an R brick
// and the R brick's data.frame into a Python brick, and the runtime lock of a bundle with an R
// brick, which pins R and its packages. The R pool starts its worker only when the first R brick
// runs.

import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { EXPORT_BUNDLE } from '@microquant/contracts/bundles';
import type { DagResultsJson } from '@microquant/contracts/shared/dag';
import { R_DEPENDENCIES, R_VERSION } from '@microquant/webr-host/runtime';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { pyodideMonoserver, type PyodideMonoserver } from '../../src/node/pyodide-monoserver.ts';
import { unzip } from '../../src/bundles/files.ts';
import { LOCK, readLock } from '../../src/bundles/repo.ts';
import { ObjectStore } from '../../src/store/index.ts';
import { arc, fn, t, v } from '../engine/builders.ts';

const PYTHON = { org: '_root', bucket: 'lib', name: 'pyodide' };
const R = { org: '_root', bucket: 'lib', name: 'r' };
const DATAFRAME = { dataframe: { arrays: [], colsIndex: [], rowsIndex: [] } };

let monoserver: PyodideMonoserver;
let store: ObjectStore;

beforeAll(async () => {
  store = new ObjectStore({ indexedDB: new IDBFactory(), persist: async () => true });
  monoserver = await pyodideMonoserver({ store });
});

afterAll(() => {
  monoserver?.close();
  store?.close();
});

const save = (name: string, code: string, runtimeEnvId: object) =>
  monoserver.client.unary('mq.faasd.FunctionService/SaveTmpFunction', { functionCode: { functionId: `_private/${name}`, code, runtimeEnvId } });

describe('R bricks', () => {
  it('start no webR until the first R brick runs, then describe and run code in R', async () => {
    expect(monoserver.rPool.describe()).toMatch(/^0 of 1 workers/);
    const functionId = '_private/scaled';
    const code = "#' Scales a number.\n#' @param x numeric The number\n#' @return numeric\nhandle <- function(x = 2) x * 1.5\n";
    await expect(monoserver.client.unary('mq.faasd.FunctionService/DescribeCode', { runtimeEnvId: R, functionId, code })).resolves.toMatchObject({
      inputs: [{ name: 'x', spec: { dataType: { scalar: 'FLOAT' } } }], outputs: [{ name: '', dataType: { scalar: 'FLOAT' } }], runtimeEnvId: R,
    });
    const inputs = { items: [{ name: 'x', value: v.float(4) }] };
    await expect(monoserver.client.unary('mq.faasd.FunctionService/ComputeCode', { runtimeEnvId: R, functionId, code, inputs })).resolves.toMatchObject({
      functionId, outputs: { items: [{ name: '', value: { scalar: { float: 6 } } }] },
    });
    expect(monoserver.rPool.describe()).toMatch(/^1 of 1 workers/);
  });

  it("wire a Python brick's DataFrame into an R brick, and the R brick's data.frame into a Python brick", async () => {
    await save('points', [
      'import pandas as pd', '', '', 'def handle(n: int) -> pd.DataFrame:',
      '    return pd.DataFrame({"x": [float(i) for i in range(n)], "y": [2.0 * i + 1 for i in range(n)]})', '',
    ].join('\n'), PYTHON);
    await save('fit', [
      "#' Fits y on x.", "#' @param points data.frame The points", "#' @return data.frame",
      'handle <- function(points) {', '  fit <- lm(y ~ x, points)',
      '  data.frame(term = names(coef(fit)), estimate = round(unname(coef(fit)), 6))', '}', '',
    ].join('\n'), R);
    await save('summary', [
      'import pandas as pd', '', '', 'def handle(fit: pd.DataFrame) -> str:',
      '    return ",".join(f"{term}={estimate:g}" for term, estimate in zip(fit["term"], fit["estimate"]))', '',
    ].join('\n'), PYTHON);
    const dag = {
      nodes: {
        1: fn('_private/points', { n: { type: t.int, fixture: v.int(4) } }, { '': DATAFRAME }),
        2: fn('_private/fit', { points: DATAFRAME }, { '': DATAFRAME }),
        3: fn('_private/summary', { fit: DATAFRAME }, { '': t.str }),
      },
      arcs: [arc(1, '', 2, 'points'), arc(2, '', 3, 'fit')],
    };
    const { results } = (await monoserver.client.unary('mq.dag.DagService/Compute', { dag })) as DagResultsJson;
    const byId = Object.fromEntries((results ?? []).map((r) => [r.id, r]));
    expect(byId[2]?.error).toBeUndefined();
    expect(byId[3]?.error).toBeUndefined();
    expect(byId[3]?.results?.items?.[0]?.value?.scalar).toEqual({ string: '(Intercept)=1,x=2' });
  });

  it('pin R and its packages in the runtime lock of a bundle with an R brick', async () => {
    const files = unzip((await monoserver.client.unary(EXPORT_BUNDLE, {})) as Uint8Array);
    const lock = readLock(files.get(LOCK)!);
    expect(lock.runtimes.find(({ id }) => id?.name === 'r')).toMatchObject({ language: 'r', languageVersion: R_VERSION, dependencies: R_DEPENDENCIES });
  });
});
