import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { R_CHECKER } from '../src/encoder/r-checker.ts';
import { RBridgeTarget } from '../src/encoder/r-bridge-target.ts';
import { TargetFailure } from '../src/target.ts';

// Starting webR takes a second or two and its package must be fetched first, so the vectors run
// against this target in r-bridge-target.slow.test.ts, not here.

const dirs: string[] = [];

afterEach(() => {
  dirs.splice(0).forEach((dir) => rmSync(dir, { recursive: true, force: true }));
});

const SAVE = 'mq.faasd.FunctionService/SaveTmpFunction';

describe('RBridgeTarget', () => {
  it("has the R bridge's known failures and checker bricks", () => {
    const target = new RBridgeTarget();
    expect(target.name).toBe('r-bridge');
    expect(target.bridge).toBe('r');
    expect(target.checker).toBe(R_CHECKER);
  });

  it('answers no other method, without starting webR', async () => {
    await expect(new RBridgeTarget().call('mq.dag.DagService/Validate', {})).resolves.toEqual({
      ok: false, error: { code: 12, message: 'r-bridge has no mq.dag.DagService/Validate', details: [] },
    });
  });

  it("fails a call when webR isn't there", async () => {
    const webrDir = mkdtempSync(join(tmpdir(), 'r-bridge-'));
    dirs.push(webrDir);
    const target = new RBridgeTarget({ webrDir });
    const save = { function_code: { code: 'handle <- function() 1L\n', function_id: '_private/f' } };
    await expect(target.call(SAVE, save)).rejects.toThrow(TargetFailure);
    await expect(target.call(SAVE, save)).rejects.toThrow('npm run fetch --workspace @microquant/r-bridge');
    await target.close();
  });
});
