import { describe, expect, it } from 'vitest';
import { describeWidgets, widgetCatalog } from '../src/ai.ts';
import { formatProblems } from '../src/json-schema.ts';
import { widgetProblems } from '../src/widgets.ts';

// The catalogue is generated from the default widgets' configs, and the generator's check fails
// when it's out of date. These tests check its shape.
describe('the widget catalogue', () => {
  it('has input and visualization widgets, sorted by unique subtype', () => {
    const subtypes = widgetCatalog.map((w) => w.subType);
    expect(new Set(subtypes).size).toBe(subtypes.length);
    expect(subtypes).toEqual([...subtypes].sort());
    expect(widgetCatalog.some((w) => w.kind === 'input')).toBe(true);
    expect(widgetCatalog.some((w) => w.kind === 'visualization')).toBe(true);
  });

  it.each(widgetCatalog.map((w) => [w.subType, w] as const))('%s is complete', (_, w) => {
    expect(['input', 'visualization']).toContain(w.kind);
    for (const slot of [...w.inputs, ...w.outputs]) {
      expect(typeof slot.name).toBe('string');
      expect(slot.type).not.toBe('');
      expect(slot.container).not.toBe('');
      expect(Object.keys(slot.dataType)).toHaveLength(1);
    }
    for (const setting of w.settings) {
      expect(setting.name).not.toBe('');
      expect(setting.type).not.toBe('');
      expect(setting.container).not.toBe('');
    }
    if (w.kind === 'visualization')
      expect(w.layout).toEqual({
        col: expect.any(Number),
        row: expect.any(Number),
        w: expect.any(Number),
        h: expect.any(Number),
      });
  });

  it.each(widgetCatalog.map((w) => [w.subType, w] as const))(
    "%s is the widget of a widget.json, with its slots' data types",
    (_, w) => {
      const slots = (list: typeof w.inputs) =>
        list.map((slot) => Object.fromEntries(Object.entries(slot).filter(([k]) => k !== 'dataType')));
      const widget = { ...w, inputs: slots(w.inputs), outputs: slots(w.outputs) };
      expect(formatProblems(widgetProblems(widget))).toEqual([]);
    },
  );

  it('gives slots the data types studio writes', () => {
    const slot = (subType: string, name: string) => {
      const w = widgetCatalog.find((x) => x.subType === subType)!;
      return [...w.inputs, ...w.outputs].find((s) => s.name === name)!.dataType;
    };
    expect(slot('Line Chart', '')).toEqual({ series: { values: 'FLOAT', container: 'SERIES', index: [] } });
    expect(slot('Table', '')).toEqual({ dataframe: { arrays: [], colsIndex: [], rowsIndex: [] } });
    expect(slot('Multi Select', 'Selections')).toEqual({
      series: { values: 'STRING', container: 'LIST', index: [] },
    });
    expect(slot('Box Plot', '')).toEqual({ multimap: { values: 'FLOAT', container: 'MULTIMAP' } });
  });
});

describe('describeWidgets, the widget_catalog operation', () => {
  it('returns every widget for null', () => {
    expect(describeWidgets(null).widgets).toEqual(widgetCatalog);
  });

  it('returns the widgets asked for', () => {
    expect(describeWidgets(['Table', 'Line Chart']).widgets.map((w) => w.subType)).toEqual([
      'Line Chart',
      'Table',
    ]);
  });

  it('names the valid subtypes when one is unknown', () => {
    expect(() => describeWidgets(['line chart'])).toThrow(
      /unknown widget subtypes: "line chart"\. The widgets are: .*Line Chart/,
    );
  });
});
