export const getMockMMDagboardDagboard = () => ({
  dag: {
    nodes: {
      '1': {
        widget: {
          inputs: [
            {
              name: 'Selections',
              spec: {
                dataType: {
                  series: {
                    index: [],
                    values: 'STRING',
                    container: 'LIST',
                  },
                },
                defaultValue: null,
                fixture: {
                  series: {
                    index: {
                      dimensions: [],
                    },
                    values: {
                      strings: {
                        items: [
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
                      masked: {},
                    },
                    sparse: [],
                  },
                },
              },
            },
          ],
          outputs: [
            {
              name: '',
              spec: {
                dataType: {
                  series: {
                    index: [],
                    values: 'STRING',
                    container: 'LIST',
                  },
                },
              },
            },
          ],
        },
      },
      '6': {
        widget: {
          inputs: [
            {
              name: '',
              spec: {
                dataType: {
                  dataframe: {
                    rowsIndex: [],
                    colsIndex: [],
                    arrays: [],
                  },
                },
                defaultValue: null,
                fixture: null,
              },
            },
          ],
          outputs: [
            {
              name: 'Selected Values',
              spec: {
                dataType: {
                  dataframe: {
                    rowsIndex: [],
                    colsIndex: [],
                    arrays: [],
                  },
                },
              },
            },
            {
              name: 'Selected Coordinates',
              spec: {
                dataType: {
                  dataframe: {
                    rowsIndex: [],
                    colsIndex: [],
                    arrays: [],
                  },
                },
              },
            },
          ],
        },
      },
      '8': {
        widget: {
          inputs: [
            {
              name: '',
              spec: {
                dataType: {
                  series: {
                    index: [],
                    values: 'FLOAT',
                    container: 'SERIES',
                  },
                },
                defaultValue: null,
                fixture: null,
              },
            },
          ],
          outputs: [
            {
              name: 'Selected Range',
              spec: {
                dataType: {
                  series: {
                    index: [],
                    values: 'FLOAT',
                    container: 'SERIES',
                  },
                },
              },
            },
            {
              name: 'Selected Timestamp',
              spec: {
                dataType: {
                  scalar: 'DATETIME',
                },
              },
            },
            {
              name: 'Selection at Timestamp',
              spec: {
                dataType: {
                  series: {
                    index: [],
                    values: 'FLOAT',
                    container: 'SERIES',
                  },
                },
              },
            },
            {
              name: 'Selected Point',
              spec: {
                dataType: {
                  series: {
                    index: [],
                    values: 'FLOAT',
                    container: 'SERIES',
                  },
                },
              },
            },
          ],
        },
      },
      '10': {
        widget: {
          inputs: [
            {
              name: '',
              spec: {
                dataType: {
                  series: {
                    index: [],
                    values: 'FLOAT',
                    container: 'SERIES',
                  },
                },
                defaultValue: null,
                fixture: null,
              },
            },
          ],
          outputs: [
            {
              name: 'Selected Range',
              spec: {
                dataType: {
                  series: {
                    index: [],
                    values: 'FLOAT',
                    container: 'SERIES',
                  },
                },
              },
            },
            {
              name: 'Selected Timestamp',
              spec: {
                dataType: {
                  scalar: 'DATETIME',
                },
              },
            },
            {
              name: 'Selection at Timestamp',
              spec: {
                dataType: {
                  series: {
                    index: [],
                    values: 'FLOAT',
                    container: 'SERIES',
                  },
                },
              },
            },
            {
              name: 'Selected Point',
              spec: {
                dataType: {
                  series: {
                    index: [],
                    values: 'FLOAT',
                    container: 'SERIES',
                  },
                },
              },
            },
          ],
        },
      },
      '12': {
        widget: {
          inputs: [
            {
              name: '',
              spec: {
                dataType: {
                  series: {
                    index: [],
                    values: 'FLOAT',
                    container: 'SERIES',
                  },
                },
                defaultValue: null,
                fixture: null,
              },
            },
          ],
          outputs: [
            {
              name: 'Selected Range',
              spec: {
                dataType: {
                  series: {
                    index: [],
                    values: 'FLOAT',
                    container: 'SERIES',
                  },
                },
              },
            },
            {
              name: 'Selected Timestamp',
              spec: {
                dataType: {
                  scalar: 'DATETIME',
                },
              },
            },
            {
              name: 'Selection at Timestamp',
              spec: {
                dataType: {
                  series: {
                    index: [],
                    values: 'FLOAT',
                    container: 'SERIES',
                  },
                },
              },
            },
            {
              name: 'Selected Point',
              spec: {
                dataType: {
                  series: {
                    index: [],
                    values: 'FLOAT',
                    container: 'SERIES',
                  },
                },
              },
            },
          ],
        },
      },
      '14': {
        widget: {
          inputs: [
            {
              name: '',
              spec: {
                dataType: {
                  multimap: {
                    values: 'FLOAT',
                    container: 'MULTIMAP',
                  },
                },
                defaultValue: null,
                fixture: null,
              },
            },
          ],
          outputs: [],
        },
      },
      '18': {
        widget: {
          inputs: [],
          outputs: [
            {
              name: 'from_date',
              spec: {
                dataType: {
                  scalar: 'DATE',
                },
              },
            },
            {
              name: 'to_date',
              spec: {
                dataType: {
                  scalar: 'DATE',
                },
              },
            },
          ],
        },
      },
      '19': {
        function: {
          inputs: [
            {
              name: 'ids',
              spec: {
                dataType: {
                  series: {
                    index: [],
                    values: 'STRING',
                    container: 'LIST',
                  },
                },
                defaultValue: null,
                fixture: null,
              },
            },
            {
              name: 'start_date',
              spec: {
                dataType: {
                  scalar: 'DATE',
                },
                defaultValue: null,
                fixture: null,
              },
            },
            {
              name: 'end_date',
              spec: {
                dataType: {
                  scalar: 'DATE',
                },
                defaultValue: null,
                fixture: null,
              },
            },
          ],
          outputs: [
            {
              name: '',
              spec: {
                dataType: {
                  series: {
                    index: [],
                    values: 'UNKNOWN',
                    container: 'SERIES',
                  },
                },
              },
            },
          ],
          functionId: 'test.shared/examples/feeds.yfinance.close_ts',
          timeoutMilliseconds: 0,
          refreshMilliseconds: 0,
        },
      },
      '22': {
        function: {
          inputs: [
            {
              name: 'ts',
              spec: {
                dataType: {
                  series: {
                    index: [],
                    values: 'UNKNOWN',
                    container: 'SERIES',
                  },
                },
                defaultValue: null,
                fixture: null,
              },
            },
          ],
          outputs: [
            {
              name: '',
              spec: {
                dataType: {
                  dataframe: {
                    rowsIndex: [],
                    colsIndex: [],
                    arrays: [],
                  },
                },
              },
            },
          ],
          functionId: 'test.shared/examples/stats.zscore',
          timeoutMilliseconds: 0,
          refreshMilliseconds: 0,
        },
      },
      '23': {
        function: {
          inputs: [
            {
              name: 'ids',
              spec: {
                dataType: {
                  series: {
                    index: [],
                    values: 'STRING',
                    container: 'LIST',
                  },
                },
                defaultValue: null,
                fixture: null,
              },
            },
            {
              name: 'start_date',
              spec: {
                dataType: {
                  scalar: 'DATE',
                },
                defaultValue: null,
                fixture: null,
              },
            },
            {
              name: 'end_date',
              spec: {
                dataType: {
                  scalar: 'DATE',
                },
                defaultValue: null,
                fixture: null,
              },
            },
          ],
          outputs: [
            {
              name: '',
              spec: {
                dataType: {
                  series: {
                    index: [],
                    values: 'UNKNOWN',
                    container: 'SERIES',
                  },
                },
              },
            },
          ],
          functionId: 'test.shared/examples/feeds.yfinance.multi_hloc_ts',
          timeoutMilliseconds: 0,
          refreshMilliseconds: 0,
        },
      },
      '24': {
        function: {
          inputs: [
            {
              name: 'a',
              spec: {
                dataType: {
                  scalar: 'STRING',
                },
                defaultValue: null,
                fixture: null,
              },
            },
          ],
          outputs: [
            {
              name: '',
              spec: {
                dataType: {
                  series: {
                    index: [],
                    values: 'STRING',
                    container: 'LIST',
                  },
                },
              },
            },
          ],
          functionId: 'test.shared/brickutils/cast.single_str_to_list',
          timeoutMilliseconds: 0,
          refreshMilliseconds: 0,
        },
      },
      '25': {
        function: {
          inputs: [
            {
              name: 'returns',
              spec: {
                dataType: {
                  series: {
                    index: [],
                    values: 'UNKNOWN',
                    container: 'SERIES',
                  },
                },
                defaultValue: null,
                fixture: null,
              },
            },
            {
              name: 'rolling_period',
              spec: {
                dataType: {
                  scalar: 'INT',
                },
                defaultValue: {
                  scalar: {
                    int: '14',
                  },
                },
                fixture: {
                  scalar: {
                    int: '14',
                  },
                },
              },
            },
            {
              name: 'periods_per_year',
              spec: {
                dataType: {
                  scalar: 'INT',
                },
                defaultValue: {
                  scalar: {
                    int: '252',
                  },
                },
                fixture: {
                  scalar: {
                    int: '252',
                  },
                },
              },
            },
            {
              name: 'annualize',
              spec: {
                dataType: {
                  scalar: 'BOOL',
                },
                defaultValue: {
                  scalar: {
                    bool: true,
                  },
                },
                fixture: {
                  scalar: {
                    bool: true,
                  },
                },
              },
            },
          ],
          outputs: [
            {
              name: '',
              spec: {
                dataType: {
                  series: {
                    index: [],
                    values: 'UNKNOWN',
                    container: 'SERIES',
                  },
                },
              },
            },
          ],
          functionId: 'test.shared/examples/performance.rolling_sharpe',
          timeoutMilliseconds: 0,
          refreshMilliseconds: 0,
        },
      },
      '26': {
        function: {
          inputs: [
            {
              name: 'returns',
              spec: {
                dataType: {
                  series: {
                    index: [],
                    values: 'UNKNOWN',
                    container: 'SERIES',
                  },
                },
                defaultValue: null,
                fixture: null,
              },
            },
            {
              name: 'rolling_period',
              spec: {
                dataType: {
                  scalar: 'INT',
                },
                defaultValue: {
                  scalar: {
                    int: '14',
                  },
                },
                fixture: {
                  scalar: {
                    int: '14',
                  },
                },
              },
            },
            {
              name: 'periods_per_year',
              spec: {
                dataType: {
                  scalar: 'INT',
                },
                defaultValue: {
                  scalar: {
                    int: '252',
                  },
                },
                fixture: {
                  scalar: {
                    int: '252',
                  },
                },
              },
            },
            {
              name: 'annualize',
              spec: {
                dataType: {
                  scalar: 'BOOL',
                },
                defaultValue: {
                  scalar: {
                    bool: true,
                  },
                },
                fixture: {
                  scalar: {
                    bool: true,
                  },
                },
              },
            },
          ],
          outputs: [
            {
              name: '',
              spec: {
                dataType: {
                  series: {
                    index: [],
                    values: 'UNKNOWN',
                    container: 'SERIES',
                  },
                },
              },
            },
          ],
          functionId: 'test.shared/examples/performance.rolling_sortino',
          timeoutMilliseconds: 0,
          refreshMilliseconds: 0,
        },
      },
      '27': {
        function: {
          inputs: [
            {
              name: 'returns',
              spec: {
                dataType: {
                  series: {
                    index: [],
                    values: 'UNKNOWN',
                    container: 'SERIES',
                  },
                },
                defaultValue: null,
                fixture: null,
              },
            },
            {
              name: 'id',
              spec: {
                dataType: {
                  scalar: 'STRING',
                },
                defaultValue: {
                  scalar: {
                    string: '',
                  },
                },
                fixture: null,
              },
            },
          ],
          outputs: [
            {
              name: '',
              spec: {
                dataType: {
                  multimap: {
                    values: 'FLOAT',
                    container: 'MAP',
                  },
                },
              },
            },
          ],
          functionId: 'test.shared/examples/performance.distribution',
          timeoutMilliseconds: 0,
          refreshMilliseconds: 0,
        },
      },
      '28': {
        function: {
          inputs: [
            {
              name: 'ts',
              spec: {
                dataType: {
                  series: {
                    index: [],
                    values: 'UNKNOWN',
                    container: 'SERIES',
                  },
                },
                defaultValue: null,
                fixture: null,
              },
            },
          ],
          outputs: [
            {
              name: '',
              spec: {
                dataType: {
                  series: {
                    index: [],
                    values: 'UNKNOWN',
                    container: 'SERIES',
                  },
                },
              },
            },
          ],
          functionId: 'test.shared/examples/performance.pct_change',
          timeoutMilliseconds: 0,
          refreshMilliseconds: 0,
        },
      },
      '29': {
        function: {
          inputs: [
            {
              name: 'df',
              spec: {
                dataType: {
                  dataframe: {
                    rowsIndex: [],
                    colsIndex: [],
                    arrays: [],
                  },
                },
                defaultValue: null,
                fixture: null,
              },
            },
            {
              name: 'row_index_idx',
              spec: {
                dataType: {
                  scalar: 'INT',
                },
                defaultValue: null,
                fixture: {
                  scalar: {
                    int: '1',
                  },
                },
              },
            },
          ],
          outputs: [
            {
              name: '',
              spec: {
                dataType: {
                  scalar: 'STRING',
                },
              },
            },
          ],
          functionId: 'test.shared/brickutils/df.rows.get_row_index_value_as_str',
          timeoutMilliseconds: 0,
          refreshMilliseconds: 0,
        },
      },
    },
    arcs: [
      {
        source: {
          nodeId: 18,
          slotKey: 'from_date',
        },
        target: {
          nodeId: 19,
          slotKey: 'start_date',
        },
      },
      {
        source: {
          nodeId: 18,
          slotKey: 'to_date',
        },
        target: {
          nodeId: 19,
          slotKey: 'end_date',
        },
      },
      {
        source: {
          nodeId: 22,
          slotKey: '',
        },
        target: {
          nodeId: 6,
          slotKey: '',
        },
      },
      {
        source: {
          nodeId: 1,
          slotKey: '',
        },
        target: {
          nodeId: 23,
          slotKey: 'ids',
        },
      },
      {
        source: {
          nodeId: 18,
          slotKey: 'from_date',
        },
        target: {
          nodeId: 23,
          slotKey: 'start_date',
        },
      },
      {
        source: {
          nodeId: 18,
          slotKey: 'to_date',
        },
        target: {
          nodeId: 23,
          slotKey: 'end_date',
        },
      },
      {
        source: {
          nodeId: 23,
          slotKey: '',
        },
        target: {
          nodeId: 22,
          slotKey: 'ts',
        },
      },
      {
        source: {
          nodeId: 24,
          slotKey: '',
        },
        target: {
          nodeId: 19,
          slotKey: 'ids',
        },
      },
      {
        source: {
          nodeId: 25,
          slotKey: '',
        },
        target: {
          nodeId: 10,
          slotKey: '',
        },
      },
      {
        source: {
          nodeId: 26,
          slotKey: '',
        },
        target: {
          nodeId: 12,
          slotKey: '',
        },
      },
      {
        source: {
          nodeId: 27,
          slotKey: '',
        },
        target: {
          nodeId: 14,
          slotKey: '',
        },
      },
      {
        source: {
          nodeId: 19,
          slotKey: '',
        },
        target: {
          nodeId: 28,
          slotKey: 'ts',
        },
      },
      {
        source: {
          nodeId: 28,
          slotKey: '',
        },
        target: {
          nodeId: 26,
          slotKey: 'returns',
        },
      },
      {
        source: {
          nodeId: 28,
          slotKey: '',
        },
        target: {
          nodeId: 25,
          slotKey: 'returns',
        },
      },
      {
        source: {
          nodeId: 28,
          slotKey: '',
        },
        target: {
          nodeId: 27,
          slotKey: 'returns',
        },
      },
      {
        source: {
          nodeId: 28,
          slotKey: '',
        },
        target: {
          nodeId: 8,
          slotKey: '',
        },
      },
      {
        source: {
          nodeId: 6,
          slotKey: 'Selected Values',
        },
        target: {
          nodeId: 29,
          slotKey: 'df',
        },
      },
      {
        source: {
          nodeId: 29,
          slotKey: '',
        },
        target: {
          nodeId: 24,
          slotKey: 'a',
        },
      },
      {
        source: {
          nodeId: 29,
          slotKey: '',
        },
        target: {
          nodeId: 27,
          slotKey: 'id',
        },
      },
    ],
    outputSlotAliases: {},
  },
  subdagboardSelector: [],
  inputPanel: {
    inputWidgets: [
      {
        widget: {
          id: 1,
          widgetSubtype: 'Multi Select',
          templateId: '',
          jsonSettings: {
            'Allow Creation of New Selections': true,
            'Allow Non-Unique Selections': false,
            CSS: '',
          },
          customCss: '',
          label: 'Tickers',
        },
      },
      {
        widget: {
          id: 18,
          widgetSubtype: 'Date Range',
          templateId: '',
          jsonSettings: {
            CSS: '',
          },
          customCss: '',
          label: 'Date Range',
        },
      },
    ],
    mergeInputsWithParent: false,
  },
  tabs: [
    {
      name: 'Tab 1',
      description: '',
      inputPanel: {
        inputWidgets: [],
        mergeInputsWithParent: false,
      },
      outputPanels: [
        {
          title: '',
          description: '',
          collapsible: false,
          inputPanel: {
            inputWidgets: [],
            mergeInputsWithParent: false,
          },
          visualizationWidgets: [
            {
              widget: {
                id: 6,
                widgetSubtype: 'Table',
                templateId: '',
                jsonSettings: {
                  CSS: '',
                  'Column Formats': '',
                  'Heatmap Columns': ['Z-Score'],
                  'Hide Columns': ['Date'],
                  'Selection Mode': 'single-row',
                  'Table-Wide Heatmap Scale': false,
                },
                customCss: '',
                label: 'Z-Scores',
              },
              inputPanel: null,
              layoutByLayoutmode: {
                '1': {
                  row: 0,
                  column: 0,
                  width: 6,
                  height: 8,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '2': {
                  row: 0,
                  column: 0,
                  width: 6,
                  height: 8,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '3': {
                  row: 0,
                  column: 0,
                  width: 6,
                  height: 8,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '4': {
                  row: 0,
                  column: 0,
                  width: 6,
                  height: 8,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '5': {
                  row: 0,
                  column: 0,
                  width: 6,
                  height: 8,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '6': {
                  row: 0,
                  column: 0,
                  width: 6,
                  height: 8,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
              },
            },
            {
              widget: {
                id: 8,
                widgetSubtype: 'Line Chart',
                templateId: '',
                jsonSettings: {
                  CSS: '',
                  ChartType: 'line',
                  Config: '{"yAxis":{"title":{"text":""}}}',
                  'Id Regex': '^(?<symbol>[^.]*)(\\.(?<field>.*))?$',
                  'Legend Format': '',
                },
                customCss: '',
                label: 'Daily Returns',
              },
              inputPanel: null,
              layoutByLayoutmode: {
                '1': {
                  row: 8,
                  column: 0,
                  width: 5,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '2': {
                  row: 8,
                  column: 0,
                  width: 5,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '3': {
                  row: 8,
                  column: 0,
                  width: 5,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '4': {
                  row: 0,
                  column: 6,
                  width: 5,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '5': {
                  row: 4,
                  column: 11,
                  width: 5,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '6': {
                  row: 4,
                  column: 11,
                  width: 5,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
              },
            },
            {
              widget: {
                id: 10,
                widgetSubtype: 'Line Chart',
                templateId: '',
                jsonSettings: {
                  CSS: '',
                  ChartType: 'line',
                  Config: '{"yAxis":{"title":{"text":""}}}',
                  'Id Regex': '^(?<symbol>[^.]*)(\\.(?<field>.*))?$',
                  'Legend Format': '',
                },
                customCss: '',
                label: 'Rolling Sharpe',
              },
              inputPanel: null,
              layoutByLayoutmode: {
                '1': {
                  row: 12,
                  column: 0,
                  width: 5,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '2': {
                  row: 12,
                  column: 0,
                  width: 5,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '3': {
                  row: 12,
                  column: 0,
                  width: 5,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '4': {
                  row: 4,
                  column: 6,
                  width: 5,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '5': {
                  row: 0,
                  column: 6,
                  width: 5,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '6': {
                  row: 0,
                  column: 6,
                  width: 5,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
              },
            },
            {
              widget: {
                id: 12,
                widgetSubtype: 'Line Chart',
                templateId: '',
                jsonSettings: {
                  CSS: '',
                  ChartType: 'line',
                  Config: '{"yAxis":{"title":{"text":""}}}',
                  'Id Regex': '^(?<symbol>[^.]*)(\\.(?<field>.*))?$',
                  'Legend Format': '',
                },
                customCss: '',
                label: 'Rolling Sortino',
              },
              inputPanel: null,
              layoutByLayoutmode: {
                '1': {
                  row: 16,
                  column: 0,
                  width: 5,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '2': {
                  row: 16,
                  column: 0,
                  width: 5,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '3': {
                  row: 16,
                  column: 0,
                  width: 5,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '4': {
                  row: 8,
                  column: 0,
                  width: 5,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '5': {
                  row: 4,
                  column: 6,
                  width: 5,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '6': {
                  row: 4,
                  column: 6,
                  width: 5,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
              },
            },
            {
              widget: {
                id: 14,
                widgetSubtype: 'Box Plot',
                templateId: '',
                jsonSettings: {
                  CSS: '',
                  Config: '{}',
                },
                customCss: '',
                label: 'Return Quantiles',
              },
              inputPanel: null,
              layoutByLayoutmode: {
                '1': {
                  row: 20,
                  column: 0,
                  width: 5,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '2': {
                  row: 20,
                  column: 0,
                  width: 5,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '3': {
                  row: 20,
                  column: 0,
                  width: 5,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '4': {
                  row: 8,
                  column: 5,
                  width: 5,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '5': {
                  row: 0,
                  column: 11,
                  width: 5,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '6': {
                  row: 0,
                  column: 11,
                  width: 5,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
              },
            },
          ],
        },
      ],
    },
  ],
  modals: [],
  settings: {
    layoutModes: {
      xsmall: null,
      small: null,
      medium: null,
      large: null,
      xlarge: null,
      report: {
        settings: null,
        orientation: 'LANDSCAPE',
        size: 'A4',
        margins: {
          top: 0,
          bottom: 0,
          left: 0,
          right: 0,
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
      customLayouts: [],
    },
    customCss: '',
    refreshOnInputChange: true,
    automaticRefreshTimeout: 0,
    hideRefreshButton: false,
  },
  defaultValues: {
    '1': {
      items: [
        {
          name: '',
          value: {
            series: {
              index: {
                dimensions: [],
              },
              values: {
                strings: {
                  items: [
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
                masked: {},
              },
              sparse: [],
            },
          },
        },
      ],
    },
    '6': {
      items: [
        {
          name: 'Selected Values',
          value: {
            dataframe: {
              rowsIndex: {
                dimensions: [
                  {
                    name: 'Date',
                    values: {
                      timestamps: {
                        items: ['2024-09-30T08:00:00Z'],
                      },
                      masked: {},
                    },
                    size: 1,
                  },
                  {
                    name: 'Ticker',
                    values: {
                      strings: {
                        items: ['MSFT'],
                      },
                      masked: {},
                    },
                    size: 1,
                  },
                ],
              },
              colsIndex: {
                dimensions: [
                  {
                    name: '',
                    values: {
                      strings: {
                        items: ['Close', 'Daily Change', 'Z-Score'],
                      },
                      masked: {},
                    },
                    size: 3,
                  },
                ],
              },
              arrays: [
                {
                  floats: {
                    items: [430.3],
                  },
                  masked: {},
                },
                {
                  floats: {
                    items: [2.0899963],
                  },
                  masked: {},
                },
                {
                  floats: {
                    items: [0.4699362],
                  },
                  masked: {},
                },
              ],
              sparse: [],
            },
          },
        },
        {
          name: 'Selected Coordinates',
          value: {
            dataframe: {
              rowsIndex: {
                dimensions: [],
              },
              colsIndex: {
                dimensions: [
                  {
                    name: '',
                    values: {
                      strings: {
                        items: ['Start Row', 'Start Col', 'End Row', 'End Col'],
                      },
                      masked: {},
                    },
                    size: 4,
                  },
                ],
              },
              arrays: [
                {
                  ints: {
                    items: ['2'],
                  },
                  masked: {},
                },
                {
                  ints: {
                    items: ['0'],
                  },
                  masked: {},
                },
                {
                  ints: {
                    items: ['2'],
                  },
                  masked: {},
                },
                {
                  ints: {
                    items: ['4'],
                  },
                  masked: {},
                },
              ],
              sparse: [],
            },
          },
        },
      ],
    },
    '18': {
      items: [
        {
          name: 'from_date',
          value: {
            scalar: {
              timestamp: '2022-09-30T04:00:00Z',
            },
          },
        },
        {
          name: 'to_date',
          value: {
            scalar: {
              timestamp: '2024-09-30T04:00:00Z',
            },
          },
        },
      ],
    },
  },
});
