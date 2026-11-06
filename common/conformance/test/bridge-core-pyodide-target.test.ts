import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BridgeCorePyodideTarget } from '../src/encoder/bridge-core-pyodide-target.ts';
import { TargetFailure } from '../src/target.ts';

// Booting Pyodide takes seconds and its packages must be fetched first, so the vectors run against
// this target in npm run test:pyodide, not here.

const dirs: string[] = [];

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const SAVE = 'mq.faasd.FunctionService/SaveTmpFunction';

describe('BridgeCorePyodideTarget', () => {
  it("has the bridge-core target's bridge and known failures", () => {
    const target = new BridgeCorePyodideTarget();
    expect(target.name).toBe('bridge-core-pyodide');
    expect(target.bridge).toBe('faasd-worker');
  });

  it('answers no other method, without starting Pyodide', async () => {
    await expect(new BridgeCorePyodideTarget().call('mq.dag.DagService/Validate', {})).resolves.toEqual({
      ok: false, error: { code: 12, message: 'bridge-core-pyodide has no mq.dag.DagService/Validate', details: [] },
    });
  });

  it("fails a call when Pyodide's packages aren't there", async () => {
    const packageDir = mkdtempSync(join(tmpdir(), 'bridge-core-pyodide-'));
    dirs.push(packageDir);
    const target = new BridgeCorePyodideTarget({ packageDir });
    const save = { function_code: { code: 'def handle() -> int:\n    return 1\n', function_id: '_private/f' } };
    await expect(target.call(SAVE, save)).rejects.toThrow(TargetFailure);
    await expect(target.call(SAVE, save)).rejects.toThrow('npm run fetch --workspace @microquant/bridge-core-pyodide');
  });
});
