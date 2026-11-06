// The engine vectors of common/conformance: DagService requests with fake bricks,
// each with every answer dagger gave. Run by the conformance runner against the router over
// postMessage, the engine must give one of them, one node at a time and eight at a time, and one
// node at a time it must give the same one on every run.

import { loadEngineVectors, runEngineVectors, type EngineSetup } from '@microquant/conformance';
import { describe, expect, it } from 'vitest';
import { createRouter } from '../../src/router.ts';
import { MonoserverTarget } from '../target.ts';
import { FakeExecutor, vectorFunction } from './fake-executor.ts';

// Serves each vector's fake bricks, with the typing it asks for
class VectorTarget extends MonoserverTarget {
  readonly deterministic: boolean;
  private readonly parallelization: number;

  constructor(parallelization: number) {
    super(createRouter({ executor: new FakeExecutor() }));
    this.parallelization = parallelization;
    this.deterministic = parallelization === 1;
  }

  prepareEngine({ bricks, optimistic }: EngineSetup): undefined {
    const functions = Object.fromEntries(Object.entries(bricks).map(([id, brick]) => [id, vectorFunction(brick)]));
    this.router = createRouter({ executor: new FakeExecutor(functions), optimistic, parallelization: this.parallelization });
    return undefined;
  }
}

const vectors = loadEngineVectors();

describe('engine vectors', () => {
  it('are there', () => {
    expect(vectors.length).toBeGreaterThan(0);
  });

  for (const { name, about } of vectors) {
    it(`${name}: ${about}`, async () => {
      for (const [parallelization, runs] of [[1, 4], [8, 20]]) {
        const target = new VectorTarget(parallelization);
        try {
          const summary = await runEngineVectors(target, { only: [name], runs });
          expect(summary.results).toEqual([{ name, method: expect.any(String) }]);
        } finally {
          target.close();
        }
      }
    });
  }
});
