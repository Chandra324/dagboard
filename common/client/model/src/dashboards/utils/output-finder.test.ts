import type { NamedDataTypeJson } from '@microquant/contracts/shared/faasd';
import type { NamedValueJson } from '@microquant/contracts/shared/wire_types';
import { describe, expect, it } from 'vitest';

import { fromRunResults, outputFinder } from './output-finder.ts';

// A TypedDict brick that declares a float, then a dict, which only its own data type can read
const OUTPUTS: NamedDataTypeJson[] = [
  { name: 'total', dataType: { scalar: 'FLOAT' } },
  {
    name: 'weights',
    dataType: { multimap: { container: 'MAP', values: 'FLOAT' } },
  },
];
const total: NamedValueJson = {
  name: 'total',
  value: { scalar: { float: 1.5 } },
};
const weights: NamedValueJson = {
  name: 'weights',
  value: {
    multimap: {
      floats: {
        items: [
          { name: 'a', value: 0.25 },
          { name: 'b', value: 0.75 },
        ],
      },
    },
  },
};

describe('fromRunResults', () => {
  it('reads the outputs in their declared order', () => {
    const values = fromRunResults([total, weights], OUTPUTS);
    expect(values.map(({ name, container }) => [name, container])).toEqual([
      ['total', 'scalar'],
      ['weights', 'scalarmap'],
    ]);
  });

  it('reads the outputs a brick returns in another order than it declares them', () => {
    const inOrder = fromRunResults([total, weights], OUTPUTS);
    expect(fromRunResults([weights, total], OUTPUTS)).toEqual([
      inOrder[1],
      inOrder[0],
    ]);
  });

  it('reads the outputs left when a brick leaves one out', () => {
    const inOrder = fromRunResults([total, weights], OUTPUTS);
    expect(fromRunResults([weights], OUTPUTS)).toEqual([inOrder[1]]);
  });

  it('reads an item no output names with the output at its position', () => {
    // a tuple's items, named by position
    const values = fromRunResults(
      [{ ...weights, name: '0' }],
      [{ name: 'out', dataType: OUTPUTS[1]!.dataType }]
    );
    expect(values[0]?.name).toBe('0');
    expect(values[0]?.container).toBe('scalarmap');
  });
});

describe('outputFinder', () => {
  it("doesn't give an unnamed item an output another item names", () => {
    const find = outputFinder(OUTPUTS, [{ name: 'x' }, { name: 'weights' }]);
    expect(find('x', 0)).toBe(OUTPUTS[0]);
    expect(find('x', 1)).toBeUndefined();
    expect(find('weights', 1)).toBe(OUTPUTS[1]);
  });
});
