import { describe, expect, it } from 'vitest';
import { STORAGE_NAME_BYTES, STORAGE_ROUTES, storageNameProblem } from '../src/account-storage.ts';

describe("subscribers' storage", () => {
  it('takes the names a folder of the workspace may hold', () => {
    for (const name of ['bricks', 'My workspace', 'Données.json', '.dgb', 'a'.repeat(STORAGE_NAME_BYTES)]) {
      expect(storageNameProblem(name)).toBeUndefined();
    }
  });

  it('refuses names a path would read another way, control characters and long names', () => {
    for (const name of ['', '.', '..', 'a/b', 'a\\b', 'tab\there', 'nul\u0000', 'é'.repeat(128), 3, undefined]) {
      expect(storageNameProblem(name)).toBeTypeOf('string');
    }
  });

  it('serves its routes under /v1/storage/', () => {
    expect(Object.values(STORAGE_ROUTES).every((path) => path.startsWith('/v1/storage/'))).toBe(true);
  });
});
