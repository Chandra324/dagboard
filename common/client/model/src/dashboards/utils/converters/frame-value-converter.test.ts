import { describe, expect, it } from 'vitest';

import type {
  NamedVariable,
  TableType,
} from '../../types/LatestWidgetConfig.ts';
import {
  fromFrameOutputs,
  toFrameSettings,
  toFrameValues,
} from './frame-value-converter.ts';

const SLOTS: NamedVariable[] = [
  { name: '', type: 'str', container: 'scalar' },
  { name: 'Count', type: 'int', container: 'scalar' },
  { name: 'Weight', type: 'float', container: 'scalar' },
  { name: 'Day', type: 'date', container: 'scalar' },
  { name: 'Prices', type: 'float', container: 'series' },
  { name: 'Picked', type: 'str', container: 'array' },
];

const PRICES: TableType = [
  { name: 'symbol', type: 'str', isIndex: true, values: ['A', 'B'] },
  { name: '', type: 'float', values: [1.5, 2] },
];

describe("an outside widget's values", () => {
  it('go to its frame in the wire format, by slot', () => {
    expect(
      toFrameValues(SLOTS, {
        '': 'AAPL',
        Count: 3,
        Weight: NaN,
        Day: new Date(Date.UTC(2025, 0, 2)),
        Prices: PRICES,
        Picked: ['x', null],
      })
    ).toEqual({
      '': { scalar: { string: 'AAPL' } },
      Count: { scalar: { int: '3' } },
      Weight: { scalar: { float: 'NaN' } },
      Day: { scalar: { timestamp: '2025-01-02T00:00:00Z' } },
      Prices: {
        series: expect.objectContaining({
          values: expect.objectContaining({ floats: { items: [1.5, 2] } }),
        }),
      },
      Picked: {
        series: expect.objectContaining({
          values: expect.objectContaining({ strings: { items: ['x', ''] } }),
        }),
      },
    });
  });

  it("go as none when a slot has no value, or one the wire format can't hold", () => {
    expect(
      toFrameValues(
        [
          { name: '', type: 'str', container: 'scalar' },
          { name: 'Odd', type: 'unknown', container: 'array' },
        ],
        { Odd: [1] }
      )
    ).toEqual({ '': { none: {} }, Odd: { none: {} } });
  });

  it('give their settings as the JSON a dagboard saves', () => {
    expect(
      toFrameSettings({
        CSS: '',
        When: new Date(Date.UTC(2025, 0, 2)),
        Unset: undefined,
      })
    ).toEqual({ CSS: '', When: '2025-01-02T00:00:00.000Z' });
  });

  it('come back from the wire format as values of their outputs', () => {
    const back = fromFrameOutputs(
      SLOTS,
      toFrameValues(SLOTS, {
        '': 'MSFT',
        Count: 4,
        Weight: 2,
        Day: new Date(Date.UTC(2025, 0, 2)),
        Prices: PRICES,
        Picked: ['y'],
      })
    );
    expect(back).toEqual({
      '': 'MSFT',
      Count: 4,
      Weight: 2,
      Day: new Date(Date.UTC(2025, 0, 2)),
      Prices: PRICES,
      Picked: ['y'],
    });
    // An int is a float's value too, and none any output's
    expect(
      fromFrameOutputs(SLOTS, {
        Weight: { scalar: { int: '2' } },
        '': { none: {} },
      })
    ).toEqual({ Weight: 2, '': null });
  });

  it("are refused when they name no output, or aren't of its type", () => {
    expect(() =>
      fromFrameOutputs(SLOTS, { Other: { scalar: { string: 'x' } } })
    ).toThrow('The widget has no output named "Other"');
    expect(() =>
      fromFrameOutputs(SLOTS, { '': { scalar: { float: 1 } } })
    ).toThrow(
      `The widget's output "" must be a str scalar, not a float scalar`
    );
    expect(() =>
      fromFrameOutputs(SLOTS, { Count: { scalar: { float: 1.5 } } })
    ).toThrow(`The widget's output "Count" must be a int scalar`);
    expect(() =>
      fromFrameOutputs(SLOTS, { Picked: { scalar: { string: 'x' } } })
    ).toThrow(
      `The widget's output "Picked" must be a str array, not a str scalar`
    );
    expect(() =>
      fromFrameOutputs(SLOTS, { '': { scalar: {} } as never })
    ).toThrow(/^The widget's output ""/);
  });
});
