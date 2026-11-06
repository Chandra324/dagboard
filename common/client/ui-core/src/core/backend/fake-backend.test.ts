import { describe, expect, it } from 'vitest';

import { fakeBackend } from './fake-backend.ts';

describe('fakeBackend', () => {
  it('uses the methods the test supplies', async () => {
    const backend = fakeBackend({
      runtimeCatalog: { list: async () => [{ language: 'python' }] },
    });

    await expect(backend.runtimeCatalog.list('*', '*', '*')).resolves.toEqual([
      { language: 'python' },
    ]);
  });

  it('throws when a method the test did not supply is called', () => {
    const backend = fakeBackend({ dagCompute: { compute: async () => ({}) } });

    expect(() => backend.dagCompute.validate({})).toThrow(
      'dagCompute.validate is not faked'
    );
    expect(() => backend.assistant.history('t-1')).toThrow(
      'assistant.history is not faked'
    );
  });

  it('has an optional port only when the test supplies it', async () => {
    expect(fakeBackend().bundles).toBeUndefined();

    const backend = fakeBackend({
      bundles: { export: async () => new Uint8Array([1]) },
    });

    await expect(backend.bundles!.export()).resolves.toEqual(
      new Uint8Array([1])
    );
    expect(() => backend.bundles!.preview(new Uint8Array())).toThrow(
      'bundles.preview is not faked'
    );
  });
});
