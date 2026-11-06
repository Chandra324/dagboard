import type { NamedVariable } from '@microquant/model/dashboards/types/LatestWidgetConfig';

/**
 * The code's inputs, as the brick page shows them once the code changes. Each input keeps the value
 * it had while its name, type and container stay, and one added, renamed or retyped starts from its
 * default. Returns `current` itself when nothing changed, so the page doesn't render again.
 */
export function keepInputValues(
  inputs: NamedVariable[],
  current: NamedVariable[]
): NamedVariable[] {
  let changed = inputs.length !== current.length;
  const kept = inputs.map((input, i) => {
    const existing = current.find(
      (value) =>
        value.name == input.name &&
        value.type == input.type &&
        value.container == input.container
    );
    if (!existing) {
      changed = true;
      return input;
    }
    if (
      existing === current[i] &&
      existing.defaultValue == input.defaultValue
    ) {
      return existing;
    }
    changed = true;
    return { ...input, fixtureValue: existing.fixtureValue } as NamedVariable;
  });
  return changed ? kept : current;
}

/**
 * The code's inputs, with the values of a saved fixture's inputs of the same name and container.
 * Their types must match too, except where the code's input is a series or a table of unknown
 * type, which takes any.
 */
export function withFixtureValues(
  inputs: NamedVariable[],
  loaded: NamedVariable[]
): NamedVariable[] {
  return inputs.map((input) => {
    const match = loaded.find(
      (value) =>
        value.name === input.name &&
        value.container === input.container &&
        (value.type === input.type ||
          ((input.container === 'series' || input.container === 'dataframe') &&
            input.type === 'unknown'))
    );
    return match
      ? ({ ...input, fixtureValue: match.value } as NamedVariable)
      : input;
  });
}
