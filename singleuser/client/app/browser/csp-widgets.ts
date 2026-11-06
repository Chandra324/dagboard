// The widgets that the CSP check (csp.ts) puts on its dagboard: every default widget, which
// test/csp-widgets.test.ts checks against the widget configs.

/** A slot's data type, in the gateway's JSON. */
export type DataType = Record<string, unknown>;
const scalar = (type: string): DataType => ({ scalar: type });
const SERIES: DataType = { series: { values: 'FLOAT', index: [], container: 'SERIES' } };
const DATAFRAME: DataType = { dataframe: {} };

/** Each visualization widget, with what feeds each of its inputs: a brick's output, or a fixture. */
export const VISUALIZATIONS: { subType: string; inputs: Record<string, { from: string; slot?: string; type: DataType } | { fixture: unknown; type: DataType }> }[] = [
  { subType: 'Line Chart', inputs: { '': { from: 'csp_hloc', type: SERIES } } },
  { subType: 'Bar Chart', inputs: { '': { from: 'csp_close', type: SERIES } } },
  { subType: 'Scatter Chart', inputs: { '': { from: 'csp_hloc', type: SERIES } } },
  { subType: 'Stock Chart', inputs: { '': { from: 'csp_hloc', type: SERIES } } },
  { subType: 'Fan Chart', inputs: { '': { from: 'csp_fan', type: SERIES } } },
  { subType: 'Timeseries Heatmap', inputs: { '': { from: 'csp_close', type: SERIES } } },
  { subType: 'Histogram', inputs: { '': { from: 'csp_hloc', type: SERIES } } },
  {
    subType: 'Single Histogram',
    inputs: {
      '': { from: 'csp_values', type: { series: { values: 'FLOAT', container: 'LIST', index: [] } } },
      'Tail Min %': { fixture: { scalar: { float: 5 } }, type: scalar('FLOAT') },
      'Tail Max %': { fixture: { scalar: { float: 95 } }, type: scalar('FLOAT') },
    },
  },
  { subType: '3D Surface Plot', inputs: { '': { from: 'surface', type: SERIES } } },
  { subType: 'Box Plot', inputs: { '': { from: 'distribution', type: { multimap: { values: 'FLOAT', container: 'MULTIMAP' } } } } },
  {
    subType: 'Regression Chart',
    inputs: {
      X: { from: 'ols', slot: 'x', type: SERIES },
      Y: { from: 'ols', slot: 'y', type: SERIES },
      'Estimated Y': { from: 'ols', slot: 'estimated_y', type: SERIES },
    },
  },
  { subType: 'Table', inputs: { '': { from: 'csp_table', type: DATAFRAME } } },
  { subType: 'Series Table', inputs: { '': { from: 'csp_close', type: SERIES } } },
  { subType: 'Card', inputs: { '': { from: 'csp_table', type: DATAFRAME } } },
  { subType: 'Ag Grid', inputs: { '': { from: 'csp_table', type: DATAFRAME } } },
  { subType: 'Drill Down Table', inputs: { '': { from: 'csp_hierarchy', type: DATAFRAME } } },
  { subType: 'Heatmap', inputs: { '': { from: 'csp_nodes', type: DATAFRAME } } },
  { subType: 'Pie Chart', inputs: { '': { from: 'csp_hierarchy', type: DATAFRAME } } },
  { subType: 'Sunburst Chart', inputs: { '': { from: 'csp_hierarchy', type: DATAFRAME } } },
  { subType: 'Tree Map', inputs: { '': { from: 'csp_hierarchy', type: DATAFRAME } } },
  { subType: 'Tree', inputs: { '': { from: 'csp_hierarchy', type: DATAFRAME } } },
  { subType: 'Network Graph', inputs: { Arcs: { from: 'csp_arcs', type: DATAFRAME }, Nodes: { from: 'csp_nodes', type: DATAFRAME } } },
  { subType: 'Float Output', inputs: { '': { from: 'csp_float', type: scalar('FLOAT') } } },
  { subType: 'Gauge', inputs: { '': { from: 'csp_float', type: scalar('FLOAT') } } },
  { subType: 'Int Output', inputs: { '': { from: 'csp_int', type: scalar('INT') } } },
  { subType: 'Text Output', inputs: { '': { from: 'csp_text', type: scalar('STRING') } } },
  { subType: 'Date Output', inputs: { '': { from: 'csp_date', type: scalar('DATE') } } },
  { subType: 'DateTime Output', inputs: { '': { from: 'csp_datetime', type: scalar('DATETIME') } } },
  { subType: 'Image', inputs: { '': { from: 'csp_image', type: scalar('BYTES') } } },
  { subType: 'Markdown', inputs: { '': { fixture: { scalar: { string: '# Markdown\n\nWith **bold**, a [link](#) and `code`.' } }, type: scalar('MARKDOWN') } } },
  { subType: 'Rich Text', inputs: { '': { fixture: { scalar: { string: '<h2>Rich text</h2><p>With <b>bold</b> and a <a href="#">link</a>.</p>' } }, type: scalar('HTML') } } },
];

/**
 * Each input widget, with the fixture of its selections where it has them, and the brick whose
 * one-row table gives its record where it takes one.
 */
export const SELECTIONS = { series: { index: {}, values: { strings: { items: ['AAA', 'BBB', 'CCC'] }, masked: {} } } };
export const RECORD = { from: 'csp_record', type: DATAFRAME };
export const INPUTS: { subType: string; selections?: boolean; record?: boolean }[] = [
  { subType: 'Boolean Input' },
  { subType: 'Date Picker' },
  { subType: 'Date Range' },
  { subType: 'DateTime Picker' },
  { subType: 'Float Input' },
  { subType: 'Form', record: true },
  { subType: 'Int Input' },
  { subType: 'Multi Select', selections: true },
  { subType: 'Period Input' },
  { subType: 'Single Select', selections: true },
  { subType: 'Text Input' },
];
