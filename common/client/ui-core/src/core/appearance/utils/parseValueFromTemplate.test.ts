import { scaleShadow } from '@microquant/ui-kit/core/utils/common-theme-helpers-util.ts';
import {
  darkColorPalette,
  normalColorPalette,
} from '@microquant/widgets/shared/utils/colors-util.ts';
import { describe, expect, it, vi } from 'vitest';

import { parseValueFromTemplate } from './parseValueFromTemplate.ts';

const parse = (template: string, $val?: unknown) =>
  parseValueFromTemplate(template, { $val });

// The appearance files' templates are each checked against what expr-eval gave, in the app's
// appearance-templates test and studio's studio-appearance-templates test.
describe('parseValueFromTemplate', () => {
  it('returns the value itself for $val', () => {
    const value = { a: 1 };
    expect(parse('$val', value)).toBe(value);
  });

  it('reads numbers and quoted strings', () => {
    expect(parse('1.35')).toBe(1.35);
    expect(parse('.5')).toBe(0.5);
    expect(parse('2e3')).toBe(2000);
    expect(parse("'md'")).toBe('md');
    expect(parse('"md"')).toBe('md');
    expect(parse("'it\\'s \\\\ \\u0041'")).toBe("it's \\ A");
  });

  it('computes with numbers as expr-eval does', () => {
    expect(parse('$val * 0.125 * 3', 2)).toBe(0.75);
    expect(parse('$val + 1 * 2', 1)).toBe(3);
    expect(parse('($val + 1) * 2', 1)).toBe(4);
    expect(parse('$val - 1 - 1', 5)).toBe(3);
    expect(parse('$val / 4 % 2', 12)).toBe(1);
    expect(parse('-$val * 2', 3)).toBe(-6);
    // + adds numbers, even from strings, and || joins
    expect(parse('$val + 1', '1')).toBe(2);
    expect(parse("'a' || $val || 'c'", 'b')).toBe('abc');
    expect(parse("'n' || $val", 1)).toBe('n1');
    expect(parse('[1] || $val', [2, 3])).toEqual([1, 2, 3]);
  });

  it('calls the template functions', () => {
    expect(parse('rem($val * 0.75)', 1)).toBe('0.75rem');
    expect(parse('px($val)', 4)).toBe('4px');
    expect(parse("join($val, ', ')", ['a', 'b'])).toBe('a, b');
    expect(parse('first($val)', ['a', 'b'])).toBe('a');
    expect(parse('last($val)', ['a', 'b'])).toBe('b');
    expect(parse('mat([0, 0.5, 1], $val)', ['a', 'b', 'c'])).toEqual([
      [0, 'a'],
      [0.5, 'b'],
      [1, 'c'],
    ]);
    expect(parse('normalColorPalette($val)', '#1F7A7F')).toEqual(
      normalColorPalette('#1F7A7F')
    );
    expect(parse('darkColorPalette($val)', '#161E22')).toEqual(
      darkColorPalette('#161E22')
    );
    const shadow = '0 0.0625rem 0.1875rem rgba(0, 0, 0, 0.05)';
    expect(parse(`scaleShadow($val, '${shadow}')`, 2)).toBe(
      scaleShadow(2, shadow)
    );
  });

  it('warns and gives nothing for mat of unequal lengths', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(parse('mat([0, 1], $val)', ['a'])).toBeUndefined();
    expect(warn).toHaveBeenCalledWith('mat: invalid inputs');
    warn.mockRestore();
  });

  it.each([
    // Functions and values other than the template's own
    'constructor',
    'toString()',
    'hasOwnProperty($val)',
    '__proto__',
    'eval("1")',
    'Function("return 1")()',
    'alert(1)',
    // Member access, indexing and assignment
    '$val.constructor',
    '$val["constructor"]',
    '[].constructor',
    '$val = 1',
    // Malformed input
    'rem($val',
    '1 +',
    "'open",
    '1 2',
    '$val ? 1 : 2',
  ])('refuses %s', (template) => {
    expect(() => parse(template, 'x')).toThrow(/^Template /);
  });

  it("reads only the given values' own properties", () => {
    const values = Object.create({ inherited: 1 }) as Record<string, unknown>;
    values.own = 2;
    expect(parseValueFromTemplate('own * 2', values)).toBe(4);
    expect(() => parseValueFromTemplate('inherited', values)).toThrow(
      /unknown value inherited/
    );
  });
});
