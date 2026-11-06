import type { DashboardWrapper } from '../../../../../types/DashboardWrapper.ts';

export const getMockMMDashboardWrapper = (id: string): DashboardWrapper => ({
  dashboard: {
    id,
    description: '',
    icon: 'typcn:chart-line',
    tags: [],
    inputWidgetIds: [1, 18],
    tabIds: ['12684fe2-78b7-43d5-9652-619c5cfa4691'],
    org: 'test',
    bucket: 'mq',
    settings: {
      refreshOnInputChange: true,
      automaticRefreshTimeout: 0,
      subdagboardSelector: [],
      hideRefreshButton: false,
      report: {
        orientation: 'Landscape',
        paperSize: 'A4',
        margins: {
          top: 0,
          right: 0,
          bottom: 0,
          left: 0,
        },
        header: {
          left: '',
          center: '',
          right: '',
        },
        footer: {
          left: '',
          center: '',
          right: '',
        },
      },
    },
  },
  tabsById: {
    '12684fe2-78b7-43d5-9652-619c5cfa4691': {
      name: 'Tab 1',
      outputPanelIds: ['f84adef4-d67e-404d-ad17-284325aa7c19'],
      inputWidgetIds: [],
    },
  },
  outputPanelsById: {
    'f84adef4-d67e-404d-ad17-284325aa7c19': {
      vizWidgetIds: [6, 8, 10, 12, 14],
      inputWidgetIds: [],
      title: '',
      collapsible: false,
    },
  },
  nodesById: {
    '1': {
      type: 'inpWidget',
      inputs: [
        {
          name: 'Selections',
          type: 'str',
          container: 'array',
          fixtureValue: [
            'SPXL',
            'SSO',
            'SDS',
            'SH',
            'SPY',
            'IVV',
            'SPLG',
            'VOO',
          ],
        },
      ],
      outputs: [
        {
          name: '',
          type: 'str',
          container: 'array',
        },
      ],
      settings: [
        {
          name: 'Allow Creation of New Selections',
          type: 'bool',
          container: 'scalar',
          value: true,
        },
        {
          name: 'Allow Non-Unique Selections',
          type: 'bool',
          container: 'scalar',
          value: false,
        },
        {
          name: 'CSS',
          type: 'css',
          container: 'scalar',
          info: {
            description: 'The CSS overrides to apply to the widget.',
          },
          value: '',
        },
      ],
      label: 'Tickers',
      subType: 'Multi Select',
      location: {
        level: 'dashboard',
      },
    },
    '6': {
      type: 'vizWidget',
      inputs: [
        {
          name: '',
          type: 'unknown',
          container: 'dataframe',
        },
      ],
      outputs: [
        {
          name: 'Selected Values',
          type: 'unknown',
          container: 'dataframe',
        },
        {
          name: 'Selected Coordinates',
          type: 'unknown',
          container: 'dataframe',
        },
      ],
      settings: [
        {
          name: 'Column Formats',
          type: 'str',
          container: 'scalarmap',
          value: [],
          info: {
            description:
              'Key - Value mapping of column names to formats. Formats can be "sparkline" or "sparkbar" to display a serialized number array "[1, 2, 3]" as a graph, or a Numeral.js format string.',
            citations: [
              {
                sourceName: 'Numeral.js Format',
                sourceUrl: 'http://numeraljs.com/#format',
              },
            ],
          },
        },
        {
          name: 'Selection Mode',
          type: 'select',
          container: 'scalar',
          value: 'single-row',
          options: [
            {
              label: 'Cell',
              value: 'cell',
            },
            {
              label: 'Range',
              value: 'range',
            },
            {
              label: 'Single Row',
              value: 'single-row',
            },
            {
              label: 'Multiple Rows',
              value: 'multiple-rows',
            },
            {
              label: 'Single Column',
              value: 'single-col',
            },
            {
              label: 'Multiple Columns',
              value: 'multiple-cols',
            },
          ],
          info: {
            description: 'Controls how users can select data in the table.',
          },
        },
        {
          name: 'Hide Columns',
          type: 'select',
          container: 'array',
          value: ['Date'],
          options: [],
          info: {
            description: 'Columns to hide from the table.',
          },
        },
        {
          name: 'Heatmap Columns',
          type: 'select',
          container: 'array',
          value: ['Z-Score'],
          options: [],
          info: {
            description:
              "List the columns to apply a heatmap to. Entries may be a column name or zero-based column index (heatmap uses that column's own values), or in the form TARGET:SOURCE (target and source may each be a name or index). Use * to select all non-index numeric columns. If a column appears more than once, the last entry wins.",
          },
        },
        {
          name: 'Table-Wide Heatmap Scale',
          type: 'bool',
          container: 'scalar',
          value: false,
          info: {
            description:
              'When ON, all heatmap-enabled columns use one common min/max (global across the entire table). When OFF, each column is scaled independently.',
          },
        },
        {
          name: 'CSS',
          type: 'css',
          container: 'scalar',
          value: '',
          info: {
            description: 'The CSS overrides to apply to the widget.',
          },
        },
      ],
      label: 'Z-Scores',
      subType: 'Table',
      layouts: {
        xs: {
          col: 0,
          row: 0,
          h: 8,
          w: 6,
          minH: 0,
          minW: 0,
        },
        sm: {
          col: 0,
          row: 0,
          h: 8,
          w: 6,
          minH: 0,
          minW: 0,
        },
        md: {
          col: 0,
          row: 0,
          h: 8,
          w: 6,
          minH: 0,
          minW: 0,
        },
        lg: {
          col: 0,
          row: 0,
          h: 8,
          w: 6,
          minH: 0,
          minW: 0,
        },
        xl: {
          col: 0,
          row: 0,
          h: 8,
          w: 6,
          minH: 0,
          minW: 0,
        },
        report: {
          col: 0,
          row: 0,
          h: 8,
          w: 6,
          minH: 0,
          minW: 0,
        },
      },
    },
    '8': {
      type: 'vizWidget',
      inputs: [
        {
          name: '',
          type: 'float',
          container: 'series',
        },
      ],
      outputs: [
        {
          name: 'Selected Range',
          type: 'float',
          container: 'series',
        },
        {
          name: 'Selected Timestamp',
          type: 'datetime',
          container: 'scalar',
        },
        {
          name: 'Selection at Timestamp',
          type: 'float',
          container: 'series',
        },
        {
          name: 'Selected Point',
          type: 'float',
          container: 'series',
        },
      ],
      settings: [
        {
          name: 'Config',
          type: 'json',
          container: 'scalar',
          value: '{"yAxis":{"title":{"text":""}}}',
          info: {
            description: 'The Highcharts configuration for the chart.',
            citations: [
              {
                sourceName: 'Highcharts API',
                sourceUrl: 'https://api.highcharts.com/highcharts/',
                sourceIcon: 'logos:highcharts',
              },
              {
                sourceName: 'Highcharts Design and Style',
                sourceUrl:
                  'https://www.highcharts.com/docs/chart-design-and-style/design-and-style',
                sourceIcon: 'logos:highcharts',
              },
              {
                sourceName: 'Highcharts Line Chart',
                sourceUrl:
                  'https://www.highcharts.com/demo/highcharts/line-chart',
                sourceIcon: 'logos:highcharts',
              },
            ],
          },
        },
        {
          name: 'CSS',
          type: 'css',
          container: 'scalar',
          value: '',
          info: {
            description:
              'The CSS overrides to apply to the chart. It is recommended to use the `Settings` > `Config` for styling when possible.',
            citations: [
              {
                sourceName: 'Highcharts Style by CSS',
                sourceUrl:
                  'https://www.highcharts.com/docs/chart-design-and-style/style-by-css',
                sourceIcon: 'logos:highcharts',
              },
            ],
          },
        },
        {
          name: 'ChartType',
          type: 'select',
          container: 'scalar',
          value: 'line',
          options: [
            {
              value: 'line',
              label: 'line',
            },
            {
              value: 'area',
              label: 'area',
            },
          ],
          info: {
            description: 'The type of chart to display.',
          },
        },
        {
          name: 'Id Regex',
          type: 'str',
          container: 'scalar',
          value: '^(?<symbol>[^.]*)(\\.(?<field>.*))?$',
          info: {
            description:
              'The regex to map the ids within the series into groups which can be used in other settings.',
          },
        },
        {
          name: 'Legend Format',
          type: 'str',
          container: 'scalar',
          value: '',
          info: {
            description:
              'The format string for the legend. Defaults to "{symbol}{.field}"',
          },
        },
      ],
      label: 'Daily Returns',
      subType: 'Line Chart',
      layouts: {
        xs: {
          col: 0,
          row: 8,
          h: 4,
          w: 5,
          minH: 0,
          minW: 0,
        },
        sm: {
          col: 0,
          row: 8,
          h: 4,
          w: 5,
          minH: 0,
          minW: 0,
        },
        md: {
          col: 0,
          row: 8,
          h: 4,
          w: 5,
          minH: 0,
          minW: 0,
        },
        lg: {
          col: 6,
          row: 0,
          h: 4,
          w: 5,
          minH: 0,
          minW: 0,
        },
        xl: {
          col: 11,
          row: 4,
          h: 4,
          w: 5,
          minH: 0,
          minW: 0,
        },
        report: {
          col: 11,
          row: 4,
          h: 4,
          w: 5,
          minH: 0,
          minW: 0,
        },
      },
    },
    '10': {
      type: 'vizWidget',
      inputs: [
        {
          name: '',
          type: 'float',
          container: 'series',
        },
      ],
      outputs: [
        {
          name: 'Selected Range',
          type: 'float',
          container: 'series',
        },
        {
          name: 'Selected Timestamp',
          type: 'datetime',
          container: 'scalar',
        },
        {
          name: 'Selection at Timestamp',
          type: 'float',
          container: 'series',
        },
        {
          name: 'Selected Point',
          type: 'float',
          container: 'series',
        },
      ],
      settings: [
        {
          name: 'Config',
          type: 'json',
          container: 'scalar',
          value: '{"yAxis":{"title":{"text":""}}}',
          info: {
            description: 'The Highcharts configuration for the chart.',
            citations: [
              {
                sourceName: 'Highcharts API',
                sourceUrl: 'https://api.highcharts.com/highcharts/',
                sourceIcon: 'logos:highcharts',
              },
              {
                sourceName: 'Highcharts Design and Style',
                sourceUrl:
                  'https://www.highcharts.com/docs/chart-design-and-style/design-and-style',
                sourceIcon: 'logos:highcharts',
              },
              {
                sourceName: 'Highcharts Line Chart',
                sourceUrl:
                  'https://www.highcharts.com/demo/highcharts/line-chart',
                sourceIcon: 'logos:highcharts',
              },
            ],
          },
        },
        {
          name: 'CSS',
          type: 'css',
          container: 'scalar',
          value: '',
          info: {
            description:
              'The CSS overrides to apply to the chart. It is recommended to use the `Settings` > `Config` for styling when possible.',
            citations: [
              {
                sourceName: 'Highcharts Style by CSS',
                sourceUrl:
                  'https://www.highcharts.com/docs/chart-design-and-style/style-by-css',
                sourceIcon: 'logos:highcharts',
              },
            ],
          },
        },
        {
          name: 'ChartType',
          type: 'select',
          container: 'scalar',
          value: 'line',
          options: [
            {
              value: 'line',
              label: 'line',
            },
            {
              value: 'area',
              label: 'area',
            },
          ],
          info: {
            description: 'The type of chart to display.',
          },
        },
        {
          name: 'Id Regex',
          type: 'str',
          container: 'scalar',
          value: '^(?<symbol>[^.]*)(\\.(?<field>.*))?$',
          info: {
            description:
              'The regex to map the ids within the series into groups which can be used in other settings.',
          },
        },
        {
          name: 'Legend Format',
          type: 'str',
          container: 'scalar',
          value: '',
          info: {
            description:
              'The format string for the legend. Defaults to "{symbol}{.field}"',
          },
        },
      ],
      label: 'Rolling Sharpe',
      subType: 'Line Chart',
      layouts: {
        xs: {
          col: 0,
          row: 12,
          h: 4,
          w: 5,
          minH: 0,
          minW: 0,
        },
        sm: {
          col: 0,
          row: 12,
          h: 4,
          w: 5,
          minH: 0,
          minW: 0,
        },
        md: {
          col: 0,
          row: 12,
          h: 4,
          w: 5,
          minH: 0,
          minW: 0,
        },
        lg: {
          col: 6,
          row: 4,
          h: 4,
          w: 5,
          minH: 0,
          minW: 0,
        },
        xl: {
          col: 6,
          row: 0,
          h: 4,
          w: 5,
          minH: 0,
          minW: 0,
        },
        report: {
          col: 6,
          row: 0,
          h: 4,
          w: 5,
          minH: 0,
          minW: 0,
        },
      },
    },
    '12': {
      type: 'vizWidget',
      inputs: [
        {
          name: '',
          type: 'float',
          container: 'series',
        },
      ],
      outputs: [
        {
          name: 'Selected Range',
          type: 'float',
          container: 'series',
        },
        {
          name: 'Selected Timestamp',
          type: 'datetime',
          container: 'scalar',
        },
        {
          name: 'Selection at Timestamp',
          type: 'float',
          container: 'series',
        },
        {
          name: 'Selected Point',
          type: 'float',
          container: 'series',
        },
      ],
      settings: [
        {
          name: 'Config',
          type: 'json',
          container: 'scalar',
          value: '{"yAxis":{"title":{"text":""}}}',
          info: {
            description: 'The Highcharts configuration for the chart.',
            citations: [
              {
                sourceName: 'Highcharts API',
                sourceUrl: 'https://api.highcharts.com/highcharts/',
                sourceIcon: 'logos:highcharts',
              },
              {
                sourceName: 'Highcharts Design and Style',
                sourceUrl:
                  'https://www.highcharts.com/docs/chart-design-and-style/design-and-style',
                sourceIcon: 'logos:highcharts',
              },
              {
                sourceName: 'Highcharts Line Chart',
                sourceUrl:
                  'https://www.highcharts.com/demo/highcharts/line-chart',
                sourceIcon: 'logos:highcharts',
              },
            ],
          },
        },
        {
          name: 'CSS',
          type: 'css',
          container: 'scalar',
          value: '',
          info: {
            description:
              'The CSS overrides to apply to the chart. It is recommended to use the `Settings` > `Config` for styling when possible.',
            citations: [
              {
                sourceName: 'Highcharts Style by CSS',
                sourceUrl:
                  'https://www.highcharts.com/docs/chart-design-and-style/style-by-css',
                sourceIcon: 'logos:highcharts',
              },
            ],
          },
        },
        {
          name: 'ChartType',
          type: 'select',
          container: 'scalar',
          value: 'line',
          options: [
            {
              value: 'line',
              label: 'line',
            },
            {
              value: 'area',
              label: 'area',
            },
          ],
          info: {
            description: 'The type of chart to display.',
          },
        },
        {
          name: 'Id Regex',
          type: 'str',
          container: 'scalar',
          value: '^(?<symbol>[^.]*)(\\.(?<field>.*))?$',
          info: {
            description:
              'The regex to map the ids within the series into groups which can be used in other settings.',
          },
        },
        {
          name: 'Legend Format',
          type: 'str',
          container: 'scalar',
          value: '',
          info: {
            description:
              'The format string for the legend. Defaults to "{symbol}{.field}"',
          },
        },
      ],
      label: 'Rolling Sortino',
      subType: 'Line Chart',
      layouts: {
        xs: {
          col: 0,
          row: 16,
          h: 4,
          w: 5,
          minH: 0,
          minW: 0,
        },
        sm: {
          col: 0,
          row: 16,
          h: 4,
          w: 5,
          minH: 0,
          minW: 0,
        },
        md: {
          col: 0,
          row: 16,
          h: 4,
          w: 5,
          minH: 0,
          minW: 0,
        },
        lg: {
          col: 0,
          row: 8,
          h: 4,
          w: 5,
          minH: 0,
          minW: 0,
        },
        xl: {
          col: 6,
          row: 4,
          h: 4,
          w: 5,
          minH: 0,
          minW: 0,
        },
        report: {
          col: 6,
          row: 4,
          h: 4,
          w: 5,
          minH: 0,
          minW: 0,
        },
      },
    },
    '14': {
      type: 'vizWidget',
      inputs: [
        {
          name: '',
          type: 'float',
          container: 'multimap',
        },
      ],
      outputs: [],
      settings: [
        {
          name: 'Config',
          type: 'json',
          container: 'scalar',
          value: '{}',
          info: {
            description: 'The Highcharts configuration for the chart.',
            citations: [
              {
                sourceName: 'Highcharts API',
                sourceUrl: 'https://api.highcharts.com/highcharts/',
                sourceIcon: 'logos:highcharts',
              },
              {
                sourceName: 'Highcharts Design and Style',
                sourceUrl:
                  'https://www.highcharts.com/docs/chart-design-and-style/design-and-style',
                sourceIcon: 'logos:highcharts',
              },
              {
                sourceName: 'Highcharts Box Plot',
                sourceUrl:
                  'https://www.highcharts.com/demo/highcharts/box-plot',
                sourceIcon: 'logos:highcharts',
              },
            ],
          },
        },
        {
          name: 'CSS',
          type: 'css',
          container: 'scalar',
          value: '',
          info: {
            description:
              'The CSS overrides to apply to the chart. It is recommended to use the `Settings` > `Config` for styling when possible.',
            citations: [
              {
                sourceName: 'Highcharts Style by CSS',
                sourceUrl:
                  'https://www.highcharts.com/docs/chart-design-and-style/style-by-css',
                sourceIcon: 'logos:highcharts',
              },
            ],
          },
        },
      ],
      label: 'Return Quantiles',
      subType: 'Box Plot',
      layouts: {
        xs: {
          col: 0,
          row: 20,
          h: 4,
          w: 5,
          minH: 0,
          minW: 0,
        },
        sm: {
          col: 0,
          row: 20,
          h: 4,
          w: 5,
          minH: 0,
          minW: 0,
        },
        md: {
          col: 0,
          row: 20,
          h: 4,
          w: 5,
          minH: 0,
          minW: 0,
        },
        lg: {
          col: 5,
          row: 8,
          h: 4,
          w: 5,
          minH: 0,
          minW: 0,
        },
        xl: {
          col: 11,
          row: 0,
          h: 4,
          w: 5,
          minH: 0,
          minW: 0,
        },
        report: {
          col: 11,
          row: 0,
          h: 4,
          w: 5,
          minH: 0,
          minW: 0,
        },
      },
    },
    '18': {
      type: 'inpWidget',
      inputs: [],
      outputs: [
        {
          name: 'from_date',
          type: 'date',
          container: 'scalar',
        },
        {
          name: 'to_date',
          type: 'date',
          container: 'scalar',
        },
      ],
      settings: [
        {
          name: 'CSS',
          type: 'css',
          container: 'scalar',
          info: {
            description: 'The CSS overrides to apply to the widget.',
          },
          value: '',
        },
      ],
      label: 'Date Range',
      subType: 'Date Range',
      location: {
        level: 'dashboard',
      },
    },
    '19': {
      type: 'function',
      inputs: [
        {
          type: 'str',
          container: 'array',
          name: 'ids',
        },
        {
          type: 'date',
          container: 'scalar',
          name: 'start_date',
        },
        {
          type: 'date',
          container: 'scalar',
          name: 'end_date',
        },
      ],
      outputs: [
        {
          name: '',
          type: 'unknown',
          container: 'series',
        },
      ],
      settings: [
        {
          name: 'refreshMilliseconds',
          container: 'scalar',
          type: 'int',
          value: 0,
        },
        {
          name: 'timeoutMilliseconds',
          container: 'scalar',
          type: 'int',
          value: 0,
        },
      ],
      functionId: 'test.shared/examples/feeds.yfinance.close_ts',
    },
    '22': {
      type: 'function',
      inputs: [
        {
          type: 'unknown',
          container: 'series',
          name: 'ts',
        },
      ],
      outputs: [
        {
          name: '',
          type: 'unknown',
          container: 'dataframe',
        },
      ],
      settings: [
        {
          name: 'refreshMilliseconds',
          container: 'scalar',
          type: 'int',
          value: 0,
        },
        {
          name: 'timeoutMilliseconds',
          container: 'scalar',
          type: 'int',
          value: 0,
        },
      ],
      functionId: 'test.shared/examples/stats.zscore',
    },
    '23': {
      type: 'function',
      inputs: [
        {
          type: 'str',
          container: 'array',
          name: 'ids',
        },
        {
          type: 'date',
          container: 'scalar',
          name: 'start_date',
        },
        {
          type: 'date',
          container: 'scalar',
          name: 'end_date',
        },
      ],
      outputs: [
        {
          name: '',
          type: 'unknown',
          container: 'series',
        },
      ],
      settings: [
        {
          name: 'refreshMilliseconds',
          container: 'scalar',
          type: 'int',
          value: 0,
        },
        {
          name: 'timeoutMilliseconds',
          container: 'scalar',
          type: 'int',
          value: 0,
        },
      ],
      functionId: 'test.shared/examples/feeds.yfinance.multi_hloc_ts',
    },
    '24': {
      type: 'function',
      inputs: [
        {
          type: 'str',
          container: 'scalar',
          name: 'a',
        },
      ],
      outputs: [
        {
          name: '',
          type: 'str',
          container: 'array',
        },
      ],
      settings: [
        {
          name: 'refreshMilliseconds',
          container: 'scalar',
          type: 'int',
          value: 0,
        },
        {
          name: 'timeoutMilliseconds',
          container: 'scalar',
          type: 'int',
          value: 0,
        },
      ],
      functionId: 'test.shared/brickutils/cast.single_str_to_list',
    },
    '25': {
      type: 'function',
      inputs: [
        {
          type: 'unknown',
          container: 'series',
          name: 'returns',
        },
        {
          type: 'int',
          container: 'scalar',
          name: 'rolling_period',
          defaultValue: 14,
          fixtureValue: 14,
        },
        {
          type: 'int',
          container: 'scalar',
          name: 'periods_per_year',
          defaultValue: 252,
          fixtureValue: 252,
        },
        {
          type: 'bool',
          container: 'scalar',
          name: 'annualize',
          defaultValue: true,
          fixtureValue: true,
        },
      ],
      outputs: [
        {
          name: '',
          type: 'unknown',
          container: 'series',
        },
      ],
      settings: [
        {
          name: 'refreshMilliseconds',
          container: 'scalar',
          type: 'int',
          value: 0,
        },
        {
          name: 'timeoutMilliseconds',
          container: 'scalar',
          type: 'int',
          value: 0,
        },
      ],
      functionId: 'test.shared/examples/performance.rolling_sharpe',
    },
    '26': {
      type: 'function',
      inputs: [
        {
          type: 'unknown',
          container: 'series',
          name: 'returns',
        },
        {
          type: 'int',
          container: 'scalar',
          name: 'rolling_period',
          defaultValue: 14,
          fixtureValue: 14,
        },
        {
          type: 'int',
          container: 'scalar',
          name: 'periods_per_year',
          defaultValue: 252,
          fixtureValue: 252,
        },
        {
          type: 'bool',
          container: 'scalar',
          name: 'annualize',
          defaultValue: true,
          fixtureValue: true,
        },
      ],
      outputs: [
        {
          name: '',
          type: 'unknown',
          container: 'series',
        },
      ],
      settings: [
        {
          name: 'refreshMilliseconds',
          container: 'scalar',
          type: 'int',
          value: 0,
        },
        {
          name: 'timeoutMilliseconds',
          container: 'scalar',
          type: 'int',
          value: 0,
        },
      ],
      functionId: 'test.shared/examples/performance.rolling_sortino',
    },
    '27': {
      type: 'function',
      inputs: [
        {
          type: 'unknown',
          container: 'series',
          name: 'returns',
        },
        {
          type: 'str',
          container: 'scalar',
          name: 'id',
          defaultValue: '',
        },
      ],
      outputs: [
        {
          name: '',
          type: 'float',
          container: 'scalarmap',
        },
      ],
      settings: [
        {
          name: 'refreshMilliseconds',
          container: 'scalar',
          type: 'int',
          value: 0,
        },
        {
          name: 'timeoutMilliseconds',
          container: 'scalar',
          type: 'int',
          value: 0,
        },
      ],
      functionId: 'test.shared/examples/performance.distribution',
    },
    '28': {
      type: 'function',
      inputs: [
        {
          type: 'unknown',
          container: 'series',
          name: 'ts',
        },
      ],
      outputs: [
        {
          name: '',
          type: 'unknown',
          container: 'series',
        },
      ],
      settings: [
        {
          name: 'refreshMilliseconds',
          container: 'scalar',
          type: 'int',
          value: 0,
        },
        {
          name: 'timeoutMilliseconds',
          container: 'scalar',
          type: 'int',
          value: 0,
        },
      ],
      functionId: 'test.shared/examples/performance.pct_change',
    },
    '29': {
      type: 'function',
      inputs: [
        {
          type: 'unknown',
          container: 'dataframe',
          name: 'df',
        },
        {
          type: 'int',
          container: 'scalar',
          name: 'row_index_idx',
          fixtureValue: 1,
        },
      ],
      outputs: [
        {
          name: '',
          type: 'str',
          container: 'scalar',
        },
      ],
      settings: [
        {
          name: 'refreshMilliseconds',
          container: 'scalar',
          type: 'int',
          value: 0,
        },
        {
          name: 'timeoutMilliseconds',
          container: 'scalar',
          type: 'int',
          value: 0,
        },
      ],
      functionId: 'test.shared/brickutils/df.rows.get_row_index_value_as_str',
    },
  },
  edges: [
    {
      sourceNodeId: 18,
      sourceVariableName: 'from_date',
      targetNodeId: 19,
      targetVariableName: 'start_date',
    },
    {
      sourceNodeId: 18,
      sourceVariableName: 'to_date',
      targetNodeId: 19,
      targetVariableName: 'end_date',
    },
    {
      sourceNodeId: 22,
      sourceVariableName: '',
      targetNodeId: 6,
      targetVariableName: '',
    },
    {
      sourceNodeId: 1,
      sourceVariableName: '',
      targetNodeId: 23,
      targetVariableName: 'ids',
    },
    {
      sourceNodeId: 18,
      sourceVariableName: 'from_date',
      targetNodeId: 23,
      targetVariableName: 'start_date',
    },
    {
      sourceNodeId: 18,
      sourceVariableName: 'to_date',
      targetNodeId: 23,
      targetVariableName: 'end_date',
    },
    {
      sourceNodeId: 23,
      sourceVariableName: '',
      targetNodeId: 22,
      targetVariableName: 'ts',
    },
    {
      sourceNodeId: 24,
      sourceVariableName: '',
      targetNodeId: 19,
      targetVariableName: 'ids',
    },
    {
      sourceNodeId: 25,
      sourceVariableName: '',
      targetNodeId: 10,
      targetVariableName: '',
    },
    {
      sourceNodeId: 26,
      sourceVariableName: '',
      targetNodeId: 12,
      targetVariableName: '',
    },
    {
      sourceNodeId: 27,
      sourceVariableName: '',
      targetNodeId: 14,
      targetVariableName: '',
    },
    {
      sourceNodeId: 19,
      sourceVariableName: '',
      targetNodeId: 28,
      targetVariableName: 'ts',
    },
    {
      sourceNodeId: 28,
      sourceVariableName: '',
      targetNodeId: 26,
      targetVariableName: 'returns',
    },
    {
      sourceNodeId: 28,
      sourceVariableName: '',
      targetNodeId: 25,
      targetVariableName: 'returns',
    },
    {
      sourceNodeId: 28,
      sourceVariableName: '',
      targetNodeId: 27,
      targetVariableName: 'returns',
    },
    {
      sourceNodeId: 28,
      sourceVariableName: '',
      targetNodeId: 8,
      targetVariableName: '',
    },
    {
      sourceNodeId: 6,
      sourceVariableName: 'Selected Values',
      targetNodeId: 29,
      targetVariableName: 'df',
    },
    {
      sourceNodeId: 29,
      sourceVariableName: '',
      targetNodeId: 24,
      targetVariableName: 'a',
    },
    {
      sourceNodeId: 29,
      sourceVariableName: '',
      targetNodeId: 27,
      targetVariableName: 'id',
    },
  ],
  nodeAliases: {},
  widgetValuesById: {
    '1': [
      {
        name: '',
        container: 'array',
        type: 'str',
        value: [
          'SPXL',
          'SSO',
          'SDS',
          'SH',
          'SPY',
          'IVV',
          'SPLG',
          'VOO',
          'AAPL',
          'MSFT',
        ],
      },
    ],
    '6': [
      {
        name: 'Selected Values',
        container: 'dataframe',
        type: 'unknown',
        value: [
          {
            name: 'Date',
            type: 'date',
            isIndex: true,
            values: [new Date('2024-09-30T08:00:00.000Z')],
          },
          {
            name: 'Ticker',
            type: 'str',
            isIndex: true,
            values: ['MSFT'],
          },
          {
            name: 'Close',
            type: 'float',
            values: [430.3],
          },
          {
            name: 'Daily Change',
            type: 'float',
            values: [2.0899963],
          },
          {
            name: 'Z-Score',
            type: 'float',
            values: [0.4699362],
          },
        ],
      },
      {
        name: 'Selected Coordinates',
        container: 'dataframe',
        type: 'unknown',
        value: [
          {
            name: 'Start Row',
            type: 'int',
            values: [2],
          },
          {
            name: 'Start Col',
            type: 'int',
            values: [0],
          },
          {
            name: 'End Row',
            type: 'int',
            values: [2],
          },
          {
            name: 'End Col',
            type: 'int',
            values: [4],
          },
        ],
      },
    ],
    '18': [
      {
        name: 'from_date',
        container: 'scalar',
        type: 'date',
        value: new Date('2022-09-30T04:00:00.000Z'),
      },
      {
        name: 'to_date',
        container: 'scalar',
        type: 'date',
        value: new Date('2024-09-30T04:00:00.000Z'),
      },
    ],
  },
});
