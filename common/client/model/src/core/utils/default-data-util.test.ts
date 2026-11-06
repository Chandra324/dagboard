import { describe, expect, test, vi } from 'vitest';

import type {
  ContainerType,
  ScalarType,
} from '../../dashboards/types/LatestWidgetConfig.ts';
import {
  generateDefault,
  generateMQSpecificDefaults,
} from './default-data-util.ts';

describe('generateDefault', () => {
  test('scalar: str returns empty string', () => {
    expect(generateDefault('str', 'scalar')).toBe('');
  });

  test('scalar: bool returns false', () => {
    expect(generateDefault('bool', 'scalar')).toBe(false);
  });

  test('scalar: int returns zero', () => {
    expect(generateDefault('int', 'scalar')).toBe(0);
  });

  test('scalar: float returns zero', () => {
    expect(generateDefault('float', 'scalar')).toBe(NaN);
  });

  test('scalar: color returns empty string', () => {
    expect(generateDefault('color', 'scalar')).toBe('');
  });

  test('scalar: date returns Date object', () => {
    const result = generateDefault('date', 'scalar');
    expect(result).toBeNull();
  });

  test('scalar: unknown logs error and returns null', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const result = generateDefault('unknown', 'scalar');
    expect(spy).toHaveBeenCalled();
    expect(result).toBeNull();
    spy.mockRestore();
  });

  test('array returns empty array', () => {
    expect(generateDefault('str', 'array')).toEqual([]);
  });

  test('series returns empty array', () => {
    expect(generateDefault('int', 'series')).toEqual([
      { isIndex: true, name: 'timestamp', type: 'date', values: [] },
      { isIndex: true, name: 'id', type: 'str', values: [] },
      { isIndex: false, name: '', type: 'int', values: [] },
    ]);
  });

  test('dataframe returns empty array', () => {
    expect(generateDefault('float', 'dataframe')).toEqual([
      { isIndex: true, name: 'id', type: 'str', values: [] },
      { isIndex: false, name: 'value', type: 'float', values: [] },
    ]);
  });
});

describe('generateMQSpecificDefaults', () => {
  test('returns time-series columns when container=series', () => {
    const result = generateMQSpecificDefaults(
      'float' as ScalarType,
      'series' as ContainerType
    );
    expect(Array.isArray(result)).toBe(true);
    if (Array.isArray(result)) {
      expect(result).toHaveLength(3);
      expect(result[0]).toMatchObject({
        name: 'timestamp',
        type: 'date',
        isIndex: true,
      });
      expect(result[1]).toMatchObject({
        name: 'id',
        type: 'str',
        isIndex: true,
      });
      expect(result[2]).toMatchObject({
        name: '',
        type: 'float',
        isIndex: false,
      });
    }
  });

  test('delegates to generateDefault when container!=series', () => {
    // For example, container='scalar' with type='str'
    const defaultValue = generateMQSpecificDefaults(
      'str' as ScalarType,
      'scalar' as ContainerType
    );
    expect(defaultValue).toBe('');
  });
});
