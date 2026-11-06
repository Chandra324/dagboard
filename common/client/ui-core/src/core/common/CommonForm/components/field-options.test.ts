import { describe, expect, it } from 'vitest';

import {
  multiSelectOptions,
  numberMultiSelectOptions,
  preventsDeselect,
  selectOptions,
} from './field-options.ts';

const usd = { value: 'USD', label: 'Dollar' };
const eur = { value: 'EUR', label: 'Euro' };

describe("a select's options", () => {
  it("are the field's own when they list its value", () => {
    expect(selectOptions([usd, eur], 'EUR')).toEqual([usd, eur]);
  });

  it('add a value they no longer list, at the end, labelled with itself', () => {
    expect(selectOptions([usd], 'GBP')).toEqual([
      usd,
      { value: 'GBP', label: 'GBP' },
    ]);
  });

  it('add nothing for an empty value', () => {
    expect(selectOptions([usd], '')).toEqual([usd]);
    expect(selectOptions([usd], null)).toEqual([usd]);
    expect(selectOptions(undefined, undefined)).toEqual([]);
  });

  it('list each value once, keeping the first of its options', () => {
    expect(selectOptions([usd, { value: 'USD', label: 'US dollar' }], 'USD')).toEqual([usd]);
  });
});

describe("a multi-select's options", () => {
  it("are the field's own, then each value they don't list", () => {
    expect(multiSelectOptions([usd], ['USD', 'GBP', 'GBP'])).toEqual([
      usd,
      { value: 'GBP', label: 'GBP' },
    ]);
  });

  it('are its values alone without options of its own', () => {
    expect(multiSelectOptions(undefined, ['a'])).toEqual([{ value: 'a', label: 'a' }]);
  });
});

describe("a number multi-select's options", () => {
  it("are the field's numbers, then each value they don't list", () => {
    expect(
      numberMultiSelectOptions([1, 2] as unknown as string[], [2, 3, 3])
    ).toEqual([1, 2, 3]);
  });

  it('are its values alone without options of its own', () => {
    expect(numberMultiSelectOptions(undefined, [0.5])).toEqual([0.5]);
  });
});

describe('whether a select may be cleared', () => {
  it("follows the field's own allowDeselect", () => {
    expect(preventsDeselect({ allowDeselect: true })).toBe(false);
    expect(preventsDeselect({ allowDeselect: false, defaultValue: 'USD' })).toBe(true);
  });

  it('without one, may be cleared only when the field has a default value', () => {
    expect(preventsDeselect({ defaultValue: 'USD' })).toBe(false);
    expect(preventsDeselect({})).toBe(true);
  });
});
