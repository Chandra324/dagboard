import type { ContainerType } from '@microquant/model/dashboards/types/LatestWidgetConfig';

// The visualizations that the brick editor names when it shows a brick's output. Each is a default visualization with
// one input, which output-viz-widgets.test.ts checks.

/** The visualization an output of each container shows first. A scalar map has none. */
export const DEFAULT_VIZ_BY_CONTAINER: Partial<Record<ContainerType, string>> =
  {
    scalar: 'Text Output',
    array: 'Text Output',
    series: 'Series Table',
    dataframe: 'Table',
    multimap: 'Box Plot',
  };

/**
 * The visualization a scalar output of a type shows first, when one is made for that type, as a
 * dagboard shows it: an image, formatted Markdown or rich text. Other scalars show as text.
 */
export const DEFAULT_VIZ_BY_SCALAR_TYPE: Partial<Record<string, string>> = {
  bytes: 'Image',
  markdown: 'Markdown',
  html: 'Rich Text',
};

/** The visualization an output of this container and type shows first, if any */
export function defaultViz(
  container: ContainerType,
  type: string | undefined
): string | null {
  return (
    (container === 'scalar' && type !== undefined
      ? DEFAULT_VIZ_BY_SCALAR_TYPE[type]
      : undefined) ??
    DEFAULT_VIZ_BY_CONTAINER[container] ??
    null
  );
}

export const SPECIFIC_ID_SERIES_VIZ_WIDGETS: string[] = [
  'Fan Chart', // Requires id to be in a certain format
  'Stock Chart', // Requires id to be in a certain format
  'Timeseries Heatmap', // Requires id to be in a certain format
];
export const GENERIC_SERIES_VIZ_WIDGETS: string[] = ['3D Surface Plot'];

export const SPECIFIC_COLS_DF_VIZ_WIDGETS: string[] = [
  'Pie Chart', // Requires value column
  'Sunburst Chart', // Requires value column
  'Tree',
  'Tree Map',
];
