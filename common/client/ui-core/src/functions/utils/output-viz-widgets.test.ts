import { describe, expect, it } from 'vitest';

import { defaultWidgetRegistry } from '../../dashboards/widgets/widgetRegistry.ts';
import {
  DEFAULT_VIZ_BY_CONTAINER,
  DEFAULT_VIZ_BY_SCALAR_TYPE,
  defaultViz,
  GENERIC_SERIES_VIZ_WIDGETS,
  SPECIFIC_COLS_DF_VIZ_WIDGETS,
  SPECIFIC_ID_SERIES_VIZ_WIDGETS,
} from './output-viz-widgets.ts';

// A default visualization's one input
const input = (subType: string) => {
  const inputs = defaultWidgetRegistry.get('visualization', subType)?.config
    .inputs;
  return inputs?.length == 1 ? inputs[0] : undefined;
};
// The container of a default visualization's one input
const inputContainer = (subType: string) => input(subType)?.container;

describe('the visualizations the brick editor names', () => {
  it('are default visualizations with one input', () => {
    for (const subType of Object.values(DEFAULT_VIZ_BY_CONTAINER)) {
      expect(inputContainer(subType), subType).toBeDefined();
    }
  });

  it('take the container they are grouped under', () => {
    for (const subType of [
      ...SPECIFIC_ID_SERIES_VIZ_WIDGETS,
      ...GENERIC_SERIES_VIZ_WIDGETS,
    ]) {
      expect(inputContainer(subType), subType).toBe('series');
    }
    for (const subType of SPECIFIC_COLS_DF_VIZ_WIDGETS) {
      expect(inputContainer(subType), subType).toBe('dataframe');
    }
  });

  it('draw a scalar of their type, as a dagboard does', () => {
    for (const [type, subType] of Object.entries(DEFAULT_VIZ_BY_SCALAR_TYPE)) {
      expect(input(subType!), subType).toMatchObject({
        container: 'scalar',
        type,
      });
    }
  });
});

describe('the visualization an output shows first', () => {
  it("is the one made for a scalar's type, and text for other scalars", () => {
    expect(defaultViz('scalar', 'bytes')).toBe('Image');
    expect(defaultViz('scalar', 'markdown')).toBe('Markdown');
    expect(defaultViz('scalar', 'html')).toBe('Rich Text');
    expect(defaultViz('scalar', 'str')).toBe('Text Output');
    expect(defaultViz('scalar', undefined)).toBe('Text Output');
  });

  it("is the container's for other containers, and none for a scalar map", () => {
    expect(defaultViz('array', 'bytes')).toBe('Text Output');
    expect(defaultViz('dataframe', 'unknown')).toBe('Table');
    expect(defaultViz('scalarmap', 'float')).toBeNull();
  });
});
