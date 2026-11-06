import type { NamedDataTypeJson } from '@microquant/contracts/shared/faasd';
import type { NamedValueJson } from '@microquant/contracts/shared/wire_types';

import type { NamedVariable } from '../types/LatestWidgetConfig.ts';
import { fromWireTypesNamedValue } from './converters/wire-types-named-value-converter.ts';

/**
 * Finds the declared output of each result item by the item's name, since a brick sends its
 * outputs in the order it built them, which can differ from the order it declares them, and can
 * leave one out.
 * An item whose name no output has, such as a tuple's "0", or a single output declared under
 * another name, takes the output at its position, unless another item has that output's name.
 * @param outputs the brick's declared outputs, in the order it declares them
 * @param items the result items, in the order the brick sent them
 * @returns the declared output of the item with this name at this position, or undefined
 */
export function outputFinder<T extends { name?: string }>(
  outputs: readonly T[],
  items: readonly { name?: string }[]
): (name: string | undefined, i: number) => T | undefined {
  const byName = new Map<string, T>();
  outputs.forEach((output) => {
    if (output.name != undefined && !byName.has(output.name)) {
      byName.set(output.name, output);
    }
  });
  const itemNames = new Set(items.map(({ name }) => name));
  return (name, i) => {
    if (name != undefined && byName.has(name)) return byName.get(name);
    const positional = outputs[i];
    return positional?.name != undefined && itemNames.has(positional.name)
      ? undefined
      : positional;
  };
}

/**
 * Reads a brick run's result items, each with the data type of the declared output it belongs to.
 * @param items the result items, in the order the brick sent them
 * @param outputs the brick's declared outputs
 * @throws when an item's value doesn't convert with its output's data type
 */
export function fromRunResults(
  items: readonly NamedValueJson[],
  outputs: readonly NamedDataTypeJson[]
): NamedVariable[] {
  const outputOf = outputFinder(outputs, items);
  return items.map((item, i) =>
    fromWireTypesNamedValue(item, outputOf(item.name, i)?.dataType || {})
  );
}
