import { spawnSync } from 'node:child_process';
import { afterEach, describe, expect, it } from 'vitest';
import { FunctionServiceBridge } from '../src/encoder/bridge.ts';
import { BridgeCoreTarget } from '../src/encoder/bridge-core-target.ts';
import { runEncoderVectors } from '../src/encoder/run.ts';
import { knownFailuresFile } from '../src/encoder/vectors.ts';
import { TargetFailure } from '../src/target.ts';

const targets: BridgeCoreTarget[] = [];

afterEach(async () => {
  await Promise.all(targets.splice(0).map((t) => t.close()));
});

function target(python?: string): BridgeCoreTarget {
  const t = new BridgeCoreTarget({ python });
  targets.push(t);
  return t;
}

const SAVE = 'mq.faasd.FunctionService/SaveTmpFunction';
const COMPUTE = 'mq.faasd.FunctionService/Compute';
const NO_PYTHON = '/nonexistent/python3';

describe('BridgeCoreTarget', () => {
  it('answers no other method, without starting Python', async () => {
    await expect(target(NO_PYTHON).call('mq.dag.DagService/Validate', {})).resolves.toEqual({
      ok: false, error: { code: 12, message: 'bridge-core has no mq.dag.DagService/Validate', details: [] },
    });
  });

  it("can't compute a brick it hasn't saved", async () => {
    await expect(target(NO_PYTHON).call(COMPUTE, { function_id: '_private/f', inputs: { items: [] } })).resolves.toEqual({
      ok: false, error: { code: 5, message: 'no such function: _private/f', details: [] },
    });
  });

  it('fails a call when Python fails', async () => {
    const t = target(NO_PYTHON);
    const save = { function_code: { code: 'def handle() -> int:\n    return 1\n', function_id: '_private/f' } };
    await expect(t.call(SAVE, save)).rejects.toThrow(TargetFailure);
    await expect(t.call(SAVE, save)).rejects.toThrow(`couldn't run ${NO_PYTHON}`);
  });
});

// The rest runs bridge_core, so it needs a Python with its dependencies: $CONFORMANCE_PYTHON,
// else python3. common/workers/py's tests run every vector this way.
const python = process.env.CONFORMANCE_PYTHON || 'python3';
const hasBridgeDeps = spawnSync(python, ['-c', 'import numpy, pandas, google.protobuf']).status === 0;

describe.skipIf(!hasBridgeDeps)('BridgeCoreTarget, in Python', () => {
  it('saves and computes a brick', async () => {
    const t = target();
    const save = { function_code: { code: 'def handle(x: int) -> int:\n    print(x)\n    return x * 2\n', function_id: '_private/double' } };
    const saved = await t.call(SAVE, save);
    expect(saved.ok && (saved.response as { inputs: { name: string }[] }).inputs.map((i) => i.name)).toEqual(['x']);
    const computed = await t.call(COMPUTE, { function_id: '_private/double', inputs: { items: [{ name: 'x', value: { scalar: { int: '21' } } }] } });
    expect(computed).toMatchObject({ ok: true, response: { outputs: { items: [{ name: '', value: { scalar: { int: '42' } } }] }, logs: [{ message: '21' }] } });
  });

  it("reports the bridge's own failures as INTERNAL", async () => {
    const reply = await target().call(SAVE, { function_code: { code: 'def handle(:\n', function_id: '_private/bad' } });
    expect(reply).toMatchObject({ ok: false, error: { code: 13 } });
  });

  it("passes the scalar vectors, with faasd-worker's known failures", async () => {
    const summary = await runEncoderVectors(new FunctionServiceBridge(target()), { only: ['scalars'], known: knownFailuresFile('faasd-worker') });
    expect(summary.failed).toEqual([]);
    expect(summary.nowPassing).toEqual([]);
  });
});
