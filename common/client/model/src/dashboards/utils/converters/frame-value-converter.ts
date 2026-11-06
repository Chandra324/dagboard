import type { ValueJson } from '@microquant/contracts/shared/wire_types';

import {
  fromWireTypesValue,
  toWireTypesValue,
} from '../../../core/utils/converters/wire-types-value-converter.ts';
import type {
  NamedVariable,
  ScalarType,
} from '../../types/LatestWidgetConfig.ts';
import { toDataType } from './data-type-converter.ts';

// An outside widget's values. In its sandboxed frame it gets its slots' values in the
// wire format's JSON, as the gateway writes them, and its settings as the JSON a dagboard saves, and
// it sends its outputs back in the wire format, which these convert by each output's type.

/** Each slot's value in the wire format, by name. A value the wire format can't hold goes as none. */
export function toFrameValues(
  slots: readonly NamedVariable[],
  values: Record<string, unknown>
): Record<string, ValueJson> {
  return Object.fromEntries(
    slots.map((slot) => {
      try {
        return [
          slot.name,
          toWireTypesValue({
            ...slot,
            value: values[slot.name],
          } as NamedVariable),
        ];
      } catch {
        return [slot.name, { none: {} }];
      }
    })
  );
}

/** The settings by name, as JSON, as a dagboard's jsonSettings keeps them: a Date as its ISO string. */
export function toFrameSettings(
  settings: Record<string, unknown>
): Record<string, unknown> {
  return JSON.parse(JSON.stringify(settings ?? {})) as Record<string, unknown>;
}

// The types whose values are alike in the wire format, which writes a colour, a selection or JSON
// text as a string, and a date as a timestamp
const KINDS: Partial<Record<ScalarType, string>> = {
  str: 'text',
  color: 'text',
  css: 'text',
  json: 'text',
  select: 'text',
  markdown: 'text',
  html: 'text',
  autocomplete: 'text',
  segmentedControl: 'text',
  checkboxGroup: 'text',
  groupedSelect: 'text',
  int: 'int',
  intSlider: 'int',
  float: 'float',
  floatSlider: 'float',
  bool: 'bool',
  checkbox: 'bool',
  date: 'date',
  datetime: 'date',
  bytes: 'bytes',
};

/** Whether a value read from the wire format fits a slot: none fits any, and an int fits a float. */
function fits(slot: NamedVariable, read: Omit<NamedVariable, 'name'>): boolean {
  if (read.container === 'scalar' && read.type === 'unknown') {
    return true;
  }
  if (read.container !== slot.container) {
    return false;
  }
  // A dataframe's columns carry their own types
  if (read.type === 'unknown') {
    return true;
  }
  const want = KINDS[slot.type];
  const got = KINDS[read.type];
  return (
    want !== undefined && (want === got || (want === 'float' && got === 'int'))
  );
}

/**
 * The outputs an outside widget sent, by name, as values of its outputs' types. It throws on a name
 * the widget doesn't declare, and on a value that isn't of its output's type, since the widget's code
 * isn't trusted.
 */
export function fromFrameOutputs(
  slots: readonly NamedVariable[],
  outputs: Record<string, ValueJson>
): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(outputs).map(([name, value]) => {
      const slot = slots.find((output) => output.name === name);
      if (slot === undefined) {
        throw new Error(
          `The widget has no output named ${JSON.stringify(name)}`
        );
      }
      let read: Omit<NamedVariable, 'name'>;
      try {
        read = fromWireTypesValue(value, toDataType(slot));
      } catch (err) {
        throw new Error(
          `The widget's output ${JSON.stringify(name)} isn't a value of the wire format: ${err instanceof Error ? err.message : String(err)}`,
          { cause: err }
        );
      }
      if (!fits(slot, read)) {
        throw new Error(
          `The widget's output ${JSON.stringify(name)} must be a ${slot.type} ${slot.container}, not a ${read.type} ${read.container}`
        );
      }
      return [name, read.value];
    })
  );
}
