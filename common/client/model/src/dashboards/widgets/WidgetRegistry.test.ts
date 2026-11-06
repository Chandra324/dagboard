import { describe, expect, test } from 'vitest';

import type { WidgetConfig } from '../types/LatestWidgetConfig.ts';
import { createWidgetRegistry } from './WidgetRegistry.ts';

const input = (subType: string): WidgetConfig => ({
  kind: 'input',
  subType,
  icon: 'tabler:typography',
  inputs: [],
  outputs: [{ name: '', type: 'str', container: 'scalar', defaultValue: '' }],
  settings: [],
});

const visualization = (subType: string): WidgetConfig => ({
  kind: 'visualization',
  subType,
  icon: 'tabler:chart-sankey',
  inputs: [],
  outputs: [],
  settings: [],
  layout: { col: 0, row: 0, w: 4, h: 2 },
});

describe('a widget registry', () => {
  const textOutput = visualization('Text Output');
  const textInput = input('Text Input');
  const registry = createWidgetRegistry(
    [
      textOutput,
      textInput,
      visualization('Sankey Chart'),
      input('Date Picker'),
    ].map((config) => ({ config }))
  );

  test('finds a widget by its kind and type', () => {
    expect(registry.get('input', 'Text Input')!.config).toBe(textInput);
    expect(registry.get('visualization', 'Text Output')!.config).toBe(
      textOutput
    );
    expect(registry.get('visualization', 'Text Input')).toBeUndefined();
    expect(registry.get('input', 'Sankey Chart')).toBeUndefined();
  });

  test('lists the widgets of a kind by type', () => {
    const types = (kind: 'input' | 'visualization') =>
      registry.list(kind).map(({ config }) => config.subType);
    expect(types('input')).toEqual(['Date Picker', 'Text Input']);
    expect(types('visualization')).toEqual(['Sankey Chart', 'Text Output']);
  });

  test('keeps what an app adds to each widget', () => {
    const load = () => Promise.resolve('component');
    const withLoad = createWidgetRegistry([{ config: textInput, load }]);
    expect(withLoad.get('input', 'Text Input')!.load).toBe(load);
  });

  test('refuses two widgets of a kind with the same type', () => {
    expect(() =>
      createWidgetRegistry([
        { config: visualization('Sankey') },
        { config: visualization('Sankey') },
      ])
    ).toThrow('Two widgets were found with the same type Sankey');
    expect(
      createWidgetRegistry([
        { config: visualization('Sankey') },
        { config: input('Sankey') },
      ]).list('input')
    ).toHaveLength(1);
  });
});
