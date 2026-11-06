import { afterAll, describe, expect, it } from 'vitest';
import { FunctionServiceBridge } from '../src/encoder/bridge.ts';
import { RBridgeTarget } from '../src/encoder/r-bridge-target.ts';
import { runEncoderVectors } from '../src/encoder/run.ts';
import { DEFAULT_ENCODER_VECTORS, knownFailuresFile } from '../src/encoder/vectors.ts';

// The encoder vectors against the R bridge in webR, which npm run test:slow fetches first

const target = new RBridgeTarget();

afterAll(() => target.close());

describe('the encoder vectors against the R bridge', () => {
  it('pass, or are known failures', async () => {
    const lines: string[] = [];
    const summary = await runEncoderVectors(new FunctionServiceBridge(target), {
      known: knownFailuresFile('r', DEFAULT_ENCODER_VECTORS),
      log: (line) => lines.push(line),
    });
    expect(summary.failed, lines.join('\n')).toEqual([]);
    expect(summary.nowPassing, lines.join('\n')).toEqual([]);
  }, 120_000);
});
