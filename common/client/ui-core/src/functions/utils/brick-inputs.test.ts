import type { NamedVariable } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import { describe, expect, it } from 'vitest';

import { keepInputValues, withFixtureValues } from './brick-inputs.ts';

const input = (
  name: string,
  extra: Record<string, unknown> = {},
  { type = 'int', container = 'scalar' } = {}
) => ({ name, type, container, ...extra }) as NamedVariable;

describe('keepInputValues', () => {
  it('returns the current inputs themselves when the code has the same ones', () => {
    const current = [input('a', { fixtureValue: 1 }), input('b')];
    expect(keepInputValues([input('a'), input('b')], current)).toBe(current);
  });

  it("keeps an input's value while its name, type and container stay", () => {
    const current = [input('a', { fixtureValue: 1 }), input('b')];
    const kept = keepInputValues([input('b'), input('a')], current);
    expect(kept).toEqual([input('b'), input('a', { fixtureValue: 1 })]);
  });

  it('starts an added, renamed or retyped input from its default', () => {
    const current = [input('a', { fixtureValue: 1 })];
    const retyped = input('a', {}, { type: 'float' });
    expect(keepInputValues([retyped, input('c')], current)).toEqual([
      retyped,
      input('c'),
    ]);
  });

  it('takes a new default, and keeps the value', () => {
    const current = [input('a', { fixtureValue: 1, defaultValue: 2 })];
    expect(keepInputValues([input('a', { defaultValue: 3 })], current)).toEqual(
      [input('a', { fixtureValue: 1, defaultValue: 3 })]
    );
  });
});

describe('withFixtureValues', () => {
  it('fills the inputs from the fixture inputs of the same name, container and type', () => {
    const loaded = [
      input('a', { value: 5 }),
      input('b', { value: 6 }, { type: 'float' }),
    ];
    expect(withFixtureValues([input('a'), input('b')], loaded)).toEqual([
      input('a', { fixtureValue: 5 }),
      input('b'),
    ]);
  });

  it('fills a series or a table of unknown type from one of any type', () => {
    const series = { type: 'unknown', container: 'series' };
    const loaded = [input('s', { value: [1] }, { ...series, type: 'float' })];
    expect(withFixtureValues([input('s', {}, series)], loaded)).toEqual([
      input('s', { fixtureValue: [1] }, series),
    ]);
  });

  it('leaves an input of another container as it is', () => {
    const loaded = [input('a', { value: [1] }, { container: 'array' })];
    expect(withFixtureValues([input('a')], loaded)).toEqual([input('a')]);
  });
});
