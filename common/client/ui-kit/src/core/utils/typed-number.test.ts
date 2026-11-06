import { chooseLocale, ENGLISH } from '@microquant/model/core/i18n/locale';
import { afterEach, describe, expect, it } from 'vitest';

import {
  isNumberTyping,
  numberText,
  stepNumber,
  typedNumber,
} from './typed-number.ts';

describe('typedNumber', () => {
  it('reads a number, typed or passed as one', () => {
    expect(typedNumber(3)).toBe(3);
    expect(typedNumber('-5')).toBe(-5);
    expect(typedNumber('1.')).toBe(1);
    expect(typedNumber('0.50')).toBe(0.5);
  });

  it('says the input is empty', () => {
    expect(typedNumber('')).toBe('');
  });

  it("doesn't read a partial number, nor NaN", () => {
    for (const text of ['-', '.', '-.'])
      expect(typedNumber(text)).toBeUndefined();
    expect(typedNumber(NaN)).toBeUndefined();
  });
});

describe('typedNumber with an exponent', () => {
  it('reads a number in scientific notation', () => {
    expect(typedNumber('1e-5')).toBe(0.00001);
    expect(typedNumber('-2.5E+3')).toBe(-2500);
    expect(typedNumber('.5e1')).toBe(5);
  });

  it("doesn't read an exponent on the way, nor text that isn't a number", () => {
    for (const text of ['1e', '1e-', 'e5', '0x10', 'Infinity', '1.5abc', '1e999'])
      expect(typedNumber(text), text).toBeUndefined();
  });
});

describe('isNumberTyping', () => {
  it('lets in a number, or the start of one', () => {
    for (const text of ['', '-', '.', '1.', '1e', '1e-', '-1.5E+3'])
      expect(isNumberTyping(text), text).toBe(true);
  });

  it('keeps out what cannot become a number', () => {
    for (const text of ['x', 'e', '.e', '1x', '1..', '1e5e', '--1', '1,5'])
      expect(isNumberTyping(text), text).toBe(false);
  });
});

describe('stepNumber', () => {
  it('steps without float noise', () => {
    expect(stepNumber(0.2, 0.1)).toBe(0.3);
    expect(stepNumber('1.', -0.1)).toBe(0.9);
    expect(stepNumber(1e-13, 0.1)).toBe(0.1000000000001);
  });

  it('starts at 0 without a number', () => {
    expect(stepNumber('', 0.1)).toBe(0);
    expect(stepNumber('-', 0.1)).toBe(0);
  });
});


describe('with formats whose decimal separator is a comma', () => {
  afterEach(() => chooseLocale(ENGLISH));

  it('reads a comma as the decimal point, and a point still as one', async () => {
    await chooseLocale({ ...ENGLISH, formats: 'de-DE' });
    expect(typedNumber('1,5')).toBe(1.5);
    expect(typedNumber('-,5')).toBe(-0.5);
    expect(typedNumber('1.5')).toBe(1.5);
    for (const text of ['1,', ',', '-,', '1,5e-'])
      expect(isNumberTyping(text), text).toBe(true);
    expect(isNumberTyping('1,,')).toBe(false);
    expect(stepNumber('1,5', 0.1)).toBe(1.6);
  });

  it('shows a number with a comma, and text as it is', async () => {
    await chooseLocale({ ...ENGLISH, formats: 'de-DE' });
    expect(numberText(1.5)).toBe('1,5');
    expect(numberText(1.23e-10)).toBe('1,23e-10');
    expect(numberText('1.')).toBe('1.');
  });

  it('in English formats, shows a point and keeps a comma out', () => {
    expect(numberText(1.5)).toBe('1.5');
    expect(typedNumber('1,5')).toBeUndefined();
  });
});
