import type { AnyColumnType } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import { describe, expect, it } from 'vitest';

import { surfaceGrid } from './surface-grid.ts';

// A series indexed by (x, y), in the order of the points given, with x of `xType`
function series(
  points: [unknown, unknown, number | null][],
  xType = 'int'
): AnyColumnType[] {
  return [
    { name: 'x', type: xType, isIndex: true, values: points.map((p) => p[0]) },
    { name: 'y', type: 'int', isIndex: true, values: points.map((p) => p[1]) },
    { name: 'height', type: 'float', values: points.map((p) => p[2]) },
  ] as AnyColumnType[];
}

// Every point of a 5 × 3 grid, x-major, with a value that names its x and y
const grid5x3: [number, number, number][] = [];
for (let x = 0; x < 5; x++) {
  for (let y = 0; y < 3; y++) grid5x3.push([x, y, 10 * x + y]);
}

describe('surfaceGrid', () => {
  it('places every value of a 5 × 3 grid at its own x and y, a row per y', () => {
    const { x, y, z, zName } = surfaceGrid(series(grid5x3), 'x', 'y');

    expect(x).toEqual([0, 1, 2, 3, 4]);
    expect(y).toEqual([0, 1, 2]);
    expect(z).toHaveLength(3);
    for (let yi = 0; yi < 3; yi++) {
      expect(z[yi]).toHaveLength(5);
      for (let xi = 0; xi < 5; xi++) expect(z[yi]![xi]).toBe(10 * xi + yi);
    }
    expect(zName).toBe('height');
  });

  it('places values by their x and y when the index runs y-major or unsorted', () => {
    const yMajor = [...grid5x3].sort((a, b) => a[1] - b[1] || a[0] - b[0]);
    const shuffled = [...grid5x3].sort(
      (a, b) => ((a[2] * 7) % 11) - ((b[2] * 7) % 11)
    );
    const expected = surfaceGrid(series(grid5x3), 'x', 'y');

    expect(surfaceGrid(series(yMajor), 'x', 'y')).toEqual(expected);
    expect(surfaceGrid(series(shuffled), 'x', 'y')).toEqual(expected);
  });

  it('leaves a gap where the series has no point', () => {
    const { z } = surfaceGrid(
      series([
        [0, 'a', 1],
        [1, 'a', 2],
        [1, 'b', 4],
      ]),
      'x',
      'y'
    );

    expect(z).toEqual([
      [1, 2],
      [null, 4],
    ]);
  });

  it('keeps each date once and in order', () => {
    const day = (d: number) => new Date(Date.UTC(2024, 0, d));
    const { x, z } = surfaceGrid(
      series(
        [
          [day(2), 0, 2],
          [day(1), 0, 1],
          [day(2), 0, 2],
        ],
        'date'
      ),
      'x',
      'y'
    );

    expect(x).toEqual(['2024-01-01', '2024-01-02']);
    expect(z).toEqual([[1, 2]]);
  });

  it('says which column is missing', () => {
    expect(() => surfaceGrid(series(grid5x3), 'x', 'nope')).toThrow(
      expect.objectContaining({
        renderMsg: 'Y axis column "nope" not found in the series.',
      })
    );
  });
});
