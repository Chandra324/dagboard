// Scalar values in the wire format's JSON, which a widget's slots carry: what a widget
// reads from its inputs and outputs, and posts back with update(). Tables, maps and bytes keep the
// wire format's own shape, as the gateway writes it.
import type { WireValue } from './protocol.ts';

/** Values to post, by type. */
export const wire = {
  str: (value: string): WireValue => ({ scalar: { string: value } }),
  /** A whole number, which the wire format writes as a string. */
  int: (value: number): WireValue => ({ scalar: { int: String(Math.trunc(value)) } }),
  float: (value: number): WireValue => ({
    scalar: { float: Number.isNaN(value) ? 'NaN' : value === Infinity ? 'Infinity' : value === -Infinity ? '-Infinity' : value },
  }),
  bool: (value: boolean): WireValue => ({ scalar: { bool: value } }),
  /** A date and time, which the wire format writes as RFC 3339 in UTC. */
  datetime: (value: Date): WireValue => ({ scalar: { timestamp: value.toISOString() } }),
  /** No value. */
  none: (): WireValue => ({ none: {} }),
};

/**
 * A scalar value as JavaScript: a string, a number (an int's too), a boolean, a Date for a timestamp,
 * or null for none or a value that isn't a scalar of these types.
 */
export function scalarOf(value: WireValue | undefined): string | number | boolean | Date | null {
  const scalar = value?.scalar;
  if (scalar === undefined) {
    return null;
  }
  if (scalar.string !== undefined) {
    return scalar.string;
  }
  if (scalar.bool !== undefined) {
    return scalar.bool;
  }
  if (scalar.int !== undefined) {
    return Number(scalar.int);
  }
  if (scalar.float !== undefined) {
    return Number(scalar.float);
  }
  if (scalar.timestamp !== undefined) {
    return new Date(scalar.timestamp);
  }
  return null;
}
