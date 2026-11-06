import { describe, expect, it } from 'vitest';

import type { TableType } from '../../../../dashboards/types/LatestWidgetConfig.ts';
import { validateTableHasUniqueIndex } from './validateTableHasUniqueIndex.ts';

const table = (index: string[]): TableType => [
  { name: 'id', type: 'str', isIndex: true, values: index },
  { name: 'x', type: 'float', isIndex: false, values: index.map((_, i) => i) },
];

describe('validateTableHasUniqueIndex', () => {
  it('accepts a unique index', () => {
    expect(validateTableHasUniqueIndex(table(['a', 'b']))).toBeUndefined();
  });

  it('names every repeated row when there are few', () => {
    expect(validateTableHasUniqueIndex(table(['a', 'a']))).toBe(
      'Duplicate index values found in rows: 1, 2.'
    );
    const rows = Array.from({ length: 11 }, (_, i) => `r${i}`);
    expect(validateTableHasUniqueIndex(table([...rows, 'r10']))).toBe(
      'Duplicate index values found in rows: 11, 12.'
    );
  });

  it('names the first few whole rows, in order, when there are more', () => {
    const index = Array.from({ length: 460 }, (_, i) => `r${i}`);
    index[455] = 'r122';
    index[300] = 'x';
    index[200] = 'x';
    index[100] = 'x';
    expect(validateTableHasUniqueIndex(table(index))).toBe(
      'Duplicate index values found in rows: 101, 123, 201... (5 total duplicates).'
    );
  });
});
