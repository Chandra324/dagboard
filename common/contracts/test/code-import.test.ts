import { describe, expect, it } from 'vitest';
import { KEYED_METHODS } from '../src/assistant.ts';
import { CODE_EXTENSIONS, CONVERT_CODE, TABLE_EXTENSIONS } from '../src/code-import.ts';
import { importCode } from '../src/ai.ts';

describe('the CodeImport method', () => {
  it('is single-user only, and carries the key', () => {
    expect(CONVERT_CODE).toBe('singleuser.CodeImport/Convert');
    expect(KEYED_METHODS).toContain(CONVERT_CODE);
  });

  it("takes the files the import_code feature's specialists take, a CSV file alone among them", () => {
    expect([...CODE_EXTENSIONS, ...TABLE_EXTENSIONS].sort()).toEqual(importCode.specialists.flatMap((s) => s.extensions).sort());
  });
});
