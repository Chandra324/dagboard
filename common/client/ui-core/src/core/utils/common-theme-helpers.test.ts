import {
  assembleShadowString,
  extractShadowValues,
  scaleShadow,
} from '@microquant/ui-kit/core/utils/common-theme-helpers-util.ts';
import { describe, expect, test } from 'vitest';
import { z } from 'zod';

const rgbaSchema = z.object({
  r: z.number().nonnegative(),
  g: z.number().nonnegative(),
  b: z.number().nonnegative(),
  a: z.number().min(0).max(1),
  original: z.string(),
  rest: z.string().optional(),
});

const shadowValueSchema = z.array(rgbaSchema);

describe('extractShadowValues', () => {
  test('returns valid RGBA object', () => {
    const shadowString = '0 0.0625rem 0.1875rem rgba(0, 0, 0, 0.2)';
    const result = extractShadowValues(shadowString);
    const parseResult = shadowValueSchema.safeParse(result);
    expect(parseResult.success).toBe(true);
  });
});

describe('assembleShadowString', () => {
  test('returns valid CSS box-shadow string', () => {
    const parsedValues = [
      { r: 0, g: 0, b: 0, a: 0.2, original: 'rgba(0, 0, 0, 0.2)', rest: '' },
    ];
    const result = assembleShadowString(parsedValues, 1);
    expect(result).toMatch(/rgba\(\d+, \d+, \d+, [\d.]+\)/);
  });
});

describe('scaleShadow', () => {
  const shadowString = '0 0.0625rem 0.1875rem rgba(0, 0, 0, 0.2)';

  test('scaleValue of 1 returns the same string', () => {
    const result = scaleShadow(1, shadowString);
    expect(result).toBe(shadowString);
  });

  test('scaleValue less than 1 reduces alpha values', () => {
    const result = scaleShadow(0.5, shadowString)!;
    const alphaValue = parseFloat(
      result.match(/rgba\(\d+, \d+, \d+, ([\d.]+)\)/)![1]!
    );
    expect(alphaValue).toBeLessThan(0.2);
  });

  test('scaleValue greater than 1 increases alpha values', () => {
    const result = scaleShadow(1.5, shadowString)!;
    const alphaValue = parseFloat(
      result.match(/rgba\(\d+, \d+, \d+, ([\d.]+)\)/)![1]!
    );
    expect(alphaValue).toBeGreaterThan(0.2);
  });
});
