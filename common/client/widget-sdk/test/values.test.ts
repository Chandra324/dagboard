import { describe, expect, it } from 'vitest';
import { scalarOf, wire } from '../src/values.ts';

describe('values in the wire format', () => {
  it('are written as the gateway writes them', () => {
    expect(wire.str('AAPL')).toEqual({ scalar: { string: 'AAPL' } });
    expect(wire.int(42.9)).toEqual({ scalar: { int: '42' } });
    expect(wire.float(0.5)).toEqual({ scalar: { float: 0.5 } });
    expect(wire.float(NaN)).toEqual({ scalar: { float: 'NaN' } });
    expect(wire.float(-Infinity)).toEqual({ scalar: { float: '-Infinity' } });
    expect(wire.bool(false)).toEqual({ scalar: { bool: false } });
    expect(wire.datetime(new Date(Date.UTC(2025, 0, 2, 3, 4, 5)))).toEqual({ scalar: { timestamp: '2025-01-02T03:04:05.000Z' } });
    expect(wire.none()).toEqual({ none: {} });
  });

  it('are read back as JavaScript', () => {
    expect(scalarOf(wire.str(''))).toBe('');
    expect(scalarOf(wire.int(7))).toBe(7);
    expect(scalarOf(wire.float(NaN))).toBeNaN();
    expect(scalarOf(wire.bool(true))).toBe(true);
    expect(scalarOf(wire.datetime(new Date(0)))).toEqual(new Date(0));
    expect(scalarOf(wire.none())).toBeNull();
    expect(scalarOf(undefined)).toBeNull();
    expect(scalarOf({ series: {} })).toBeNull();
  });
});
