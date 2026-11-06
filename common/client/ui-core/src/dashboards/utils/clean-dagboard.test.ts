import { cleanDagboard } from '@microquant/api-core';
import type { DagboardJson } from '@microquant/contracts/shared/dagboard';

import '@microquant/contracts/shared/type_system';

import { describe, expect, test } from 'vitest';

// TODO: can be further enhanced to remove old settings (like "(On Selection) Series") from both the nodes on the dag AND the defaultValues on the dagboard
const dagboard_test1_input: DagboardJson = {
  dag: {
    nodes: {
      '2': {
        function: {
          inputs: [],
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
          functionId: 'abraxas.genie.available_assets',
          timeoutMilliseconds: 0,
          refreshMilliseconds: 0,
        },
      },
      '4': {
        function: {
          inputs: [
            {
              name: 'task',
              spec: {
                dataType: {
                  scalar: 'STRING',
                },
                defaultValue: undefined,
                fixture: {
                  scalar: {
                    string: 'classification',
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
          functionId: 'abraxas.genie.list_thresholds',
          timeoutMilliseconds: 0,
          refreshMilliseconds: 0,
        },
      },
      '6': {
        function: {
          inputs: [
            {
              name: 'task',
              spec: {
                dataType: {
                  scalar: 'STRING',
                },
                defaultValue: undefined,
                fixture: {
                  scalar: {
                    string: 'classification',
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
          functionId: 'abraxas.genie.list_models_names',
          timeoutMilliseconds: 0,
          refreshMilliseconds: 0,
        },
      },
      '10': {
        widget: {
          inputs: [],
          outputs: [
            {
              name: '',
              spec: {
                dataType: {
                  scalar: 'DATE',
                },
              },
            },
          ],
        },
      },
      '11': {
        function: {
          inputs: [
            {
              name: 'value',
              spec: {
                dataType: {
                  scalar: 'DATE',
                },
                defaultValue: undefined,
                fixture: undefined,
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
          functionId: 'abraxas.genie.datetime_to_str',
          timeoutMilliseconds: 0,
          refreshMilliseconds: 0,
        },
      },
      '26': {
        function: {
          inputs: [
            {
              name: 'input_date',
              spec: {
                dataType: {
                  scalar: 'DATE',
                },
                defaultValue: undefined,
                fixture: undefined,
              },
            },
            {
              name: 'shift_days',
              spec: {
                dataType: {
                  scalar: 'INT',
                },
                defaultValue: undefined,
                fixture: undefined,
              },
            },
          ],
          outputs: [
            {
              name: '',
              spec: {
                dataType: {
                  scalar: 'DATE',
                },
              },
            },
          ],
          functionId: 'abraxas.genie.shift_date',
          timeoutMilliseconds: 0,
          refreshMilliseconds: 0,
        },
      },
      '27': {
        function: {
          inputs: [
            {
              name: 'value',
              spec: {
                dataType: {
                  scalar: 'DATE',
                },
                defaultValue: undefined,
                fixture: undefined,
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
          functionId: 'abraxas.genie.datetime_to_str',
          timeoutMilliseconds: 0,
          refreshMilliseconds: 0,
        },
      },
      '45': {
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
                defaultValue: undefined,
                fixture: undefined,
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
      '46': {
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
                defaultValue: undefined,
                fixture: undefined,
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
      '47': {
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
                defaultValue: undefined,
                fixture: undefined,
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
      '48': {
        function: {
          inputs: [
            {
              name: 'task',
              spec: {
                dataType: {
                  scalar: 'STRING',
                },
                defaultValue: undefined,
                fixture: {
                  scalar: {
                    string: 'classification',
                  },
                },
              },
            },
            {
              name: 'assets',
              spec: {
                dataType: {
                  series: {
                    index: [],
                    values: 'STRING',
                    container: 'LIST',
                  },
                },
                defaultValue: undefined,
                fixture: undefined,
              },
            },
            {
              name: 'names',
              spec: {
                dataType: {
                  series: {
                    index: [],
                    values: 'STRING',
                    container: 'LIST',
                  },
                },
                defaultValue: undefined,
                fixture: undefined,
              },
            },
            {
              name: 'thresholds',
              spec: {
                dataType: {
                  series: {
                    index: [],
                    values: 'STRING',
                    container: 'LIST',
                  },
                },
                defaultValue: undefined,
                fixture: undefined,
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
          functionId: 'abraxas.genie.get_model_names',
          timeoutMilliseconds: 0,
          refreshMilliseconds: 0,
        },
      },
      '49': {
        function: {
          inputs: [
            {
              name: 'model_names',
              spec: {
                dataType: {
                  series: {
                    index: [],
                    values: 'STRING',
                    container: 'LIST',
                  },
                },
                defaultValue: undefined,
                fixture: undefined,
              },
            },
            {
              name: 'since',
              spec: {
                dataType: {
                  scalar: 'STRING',
                },
                defaultValue: undefined,
                fixture: undefined,
              },
            },
            {
              name: 'until',
              spec: {
                dataType: {
                  scalar: 'STRING',
                },
                defaultValue: undefined,
                fixture: undefined,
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
          functionId:
            'abraxas.genie.classification.predictions_with_groundtruth',
          timeoutMilliseconds: 0,
          refreshMilliseconds: 0,
        },
      },
      '58': {
        function: {
          inputs: [
            {
              name: 'strings',
              spec: {
                dataType: {
                  series: {
                    index: [],
                    values: 'STRING',
                    container: 'LIST',
                  },
                },
                defaultValue: undefined,
                fixture: undefined,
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
          functionId: 'abraxas.genie.concat_string',
          timeoutMilliseconds: 0,
          refreshMilliseconds: 0,
        },
      },
      '60': {
        function: {
          inputs: [
            {
              name: 'task',
              spec: {
                dataType: {
                  scalar: 'STRING',
                },
                defaultValue: undefined,
                fixture: {
                  scalar: {
                    string: 'classification',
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
          functionId: 'abraxas.genie.metrics.list_metrics',
          timeoutMilliseconds: 0,
          refreshMilliseconds: 0,
        },
      },
      '61': {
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
                defaultValue: undefined,
                fixture: undefined,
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
        },
      },
      '62': {
        function: {
          inputs: [
            {
              name: 'metric_name',
              spec: {
                dataType: {
                  scalar: 'STRING',
                },
                defaultValue: undefined,
                fixture: undefined,
              },
            },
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
                defaultValue: undefined,
                fixture: undefined,
              },
            },
            {
              name: 'window',
              spec: {
                dataType: {
                  scalar: 'INT',
                },
                defaultValue: {
                  scalar: {
                    int: '30',
                  },
                },
                fixture: undefined,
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
          functionId: 'abraxas.genie.metrics.rolling.metric',
          timeoutMilliseconds: 0,
          refreshMilliseconds: 0,
        },
      },
      '63': {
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
                defaultValue: undefined,
                fixture: undefined,
              },
            },
          ],
          outputs: [
            {
              name: '(On Selection) Series',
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
              name: '(On click) Timestamp',
              spec: {
                dataType: {
                  scalar: 'DATETIME',
                },
              },
            },
            {
              name: '(On click) Series',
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
      '64': {
        function: {
          inputs: [
            {
              name: 'metric_name',
              spec: {
                dataType: {
                  scalar: 'STRING',
                },
                defaultValue: undefined,
                fixture: undefined,
              },
            },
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
                defaultValue: undefined,
                fixture: undefined,
              },
            },
            {
              name: 'window',
              spec: {
                dataType: {
                  scalar: 'INT',
                },
                defaultValue: {
                  scalar: {
                    int: '30',
                  },
                },
                fixture: undefined,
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
          functionId: 'abraxas.genie.metrics.expanding.metric',
          timeoutMilliseconds: 0,
          refreshMilliseconds: 0,
        },
      },
      '65': {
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
                defaultValue: undefined,
                fixture: undefined,
              },
            },
          ],
          outputs: [
            {
              name: '(On Selection) Series',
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
              name: '(On click) Timestamp',
              spec: {
                dataType: {
                  scalar: 'DATETIME',
                },
              },
            },
            {
              name: '(On click) Series',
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
      '66': {
        widget: {
          inputs: [],
          outputs: [
            {
              name: '',
              spec: {
                dataType: {
                  scalar: 'INT',
                },
              },
            },
          ],
        },
      },
      '67': {
        widget: {
          inputs: [],
          outputs: [
            {
              name: '',
              spec: {
                dataType: {
                  scalar: 'INT',
                },
              },
            },
          ],
        },
      },
      '68': {
        function: {
          inputs: [
            {
              name: 'metrics',
              spec: {
                dataType: {
                  series: {
                    index: [],
                    values: 'STRING',
                    container: 'LIST',
                  },
                },
                defaultValue: undefined,
                fixture: undefined,
              },
            },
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
                defaultValue: undefined,
                fixture: undefined,
              },
            },
            {
              name: 'main_metric',
              spec: {
                dataType: {
                  scalar: 'STRING',
                },
                defaultValue: {
                  none: {},
                },
                fixture: undefined,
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
          functionId: 'abraxas.genie.metrics.metric_table',
          timeoutMilliseconds: 0,
          refreshMilliseconds: 0,
        },
      },
      '69': {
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
                defaultValue: undefined,
                fixture: undefined,
              },
            },
          ],
          outputs: [
            {
              name: '(On click) Dataframe',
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
              name: '(On click) Scalar',
              spec: {
                dataType: {
                  scalar: 'STRING',
                },
              },
            },
            {
              name: '(On click) Cell Location',
              spec: {
                dataType: {
                  series: {
                    index: [],
                    values: 'INT',
                    container: 'LIST',
                  },
                },
              },
            },
          ],
        },
      },
      '70': {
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
                defaultValue: undefined,
                fixture: undefined,
              },
            },
            {
              name: 'normalize',
              spec: {
                dataType: {
                  scalar: 'STRING',
                },
                defaultValue: {
                  none: {},
                },
                fixture: {
                  none: {},
                },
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
          functionId: 'abraxas.genie.metrics.confusion_matrix',
          timeoutMilliseconds: 0,
          refreshMilliseconds: 0,
        },
      },
      '71': {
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
                defaultValue: undefined,
                fixture: undefined,
              },
            },
          ],
          outputs: [],
        },
      },
      '72': {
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
                defaultValue: undefined,
                fixture: undefined,
              },
            },
          ],
          outputs: [
            {
              name: '(On click) Dataframe',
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
              name: '(On click) Scalar',
              spec: {
                dataType: {
                  scalar: 'STRING',
                },
              },
            },
            {
              name: '(On click) Cell Location',
              spec: {
                dataType: {
                  series: {
                    index: [],
                    values: 'INT',
                    container: 'LIST',
                  },
                },
              },
            },
          ],
        },
      },
      '73': {
        function: {
          inputs: [
            {
              name: 'task',
              spec: {
                dataType: {
                  scalar: 'STRING',
                },
                defaultValue: undefined,
                fixture: {
                  scalar: {
                    string: 'regression',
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
          functionId: 'abraxas.genie.metrics.list_metrics',
          timeoutMilliseconds: 0,
          refreshMilliseconds: 0,
        },
      },
      '74': {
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
                defaultValue: undefined,
                fixture: undefined,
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
        },
      },
      '75': {
        function: {
          inputs: [
            {
              name: 'task',
              spec: {
                dataType: {
                  scalar: 'STRING',
                },
                defaultValue: undefined,
                fixture: {
                  scalar: {
                    string: 'regression',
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
          functionId: 'abraxas.genie.list_models_names',
          timeoutMilliseconds: 0,
          refreshMilliseconds: 0,
        },
      },
      '76': {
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
                defaultValue: undefined,
                fixture: undefined,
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
      '77': {
        function: {
          inputs: [
            {
              name: 'task',
              spec: {
                dataType: {
                  scalar: 'STRING',
                },
                defaultValue: undefined,
                fixture: {
                  scalar: {
                    string: 'regression',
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
          functionId: 'abraxas.genie.list_thresholds',
          timeoutMilliseconds: 0,
          refreshMilliseconds: 0,
        },
      },
      '78': {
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
                defaultValue: undefined,
                fixture: undefined,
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
      '79': {
        function: {
          inputs: [
            {
              name: 'model_names',
              spec: {
                dataType: {
                  series: {
                    index: [],
                    values: 'STRING',
                    container: 'LIST',
                  },
                },
                defaultValue: undefined,
                fixture: undefined,
              },
            },
            {
              name: 'since',
              spec: {
                dataType: {
                  scalar: 'STRING',
                },
                defaultValue: undefined,
                fixture: undefined,
              },
            },
            {
              name: 'until',
              spec: {
                dataType: {
                  scalar: 'STRING',
                },
                defaultValue: undefined,
                fixture: undefined,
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
          functionId:
            'abraxas.genie.classification.predictions_with_groundtruth',
          timeoutMilliseconds: 0,
          refreshMilliseconds: 0,
        },
      },
      '80': {
        function: {
          inputs: [
            {
              name: 'metrics',
              spec: {
                dataType: {
                  series: {
                    index: [],
                    values: 'STRING',
                    container: 'LIST',
                  },
                },
                defaultValue: undefined,
                fixture: undefined,
              },
            },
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
                defaultValue: undefined,
                fixture: undefined,
              },
            },
            {
              name: 'main_metric',
              spec: {
                dataType: {
                  scalar: 'STRING',
                },
                defaultValue: {
                  none: {},
                },
                fixture: undefined,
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
          functionId: 'abraxas.genie.metrics.metric_table',
          timeoutMilliseconds: 0,
          refreshMilliseconds: 0,
        },
      },
      '81': {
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
                defaultValue: undefined,
                fixture: undefined,
              },
            },
          ],
          outputs: [
            {
              name: '(On click) Dataframe',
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
              name: '(On click) Scalar',
              spec: {
                dataType: {
                  scalar: 'STRING',
                },
              },
            },
            {
              name: '(On click) Cell Location',
              spec: {
                dataType: {
                  series: {
                    index: [],
                    values: 'INT',
                    container: 'LIST',
                  },
                },
              },
            },
          ],
        },
      },
      '83': {
        function: {
          inputs: [
            {
              name: 'task',
              spec: {
                dataType: {
                  scalar: 'STRING',
                },
                defaultValue: undefined,
                fixture: {
                  scalar: {
                    string: 'regression',
                  },
                },
              },
            },
            {
              name: 'assets',
              spec: {
                dataType: {
                  series: {
                    index: [],
                    values: 'STRING',
                    container: 'LIST',
                  },
                },
                defaultValue: undefined,
                fixture: undefined,
              },
            },
            {
              name: 'names',
              spec: {
                dataType: {
                  series: {
                    index: [],
                    values: 'STRING',
                    container: 'LIST',
                  },
                },
                defaultValue: undefined,
                fixture: undefined,
              },
            },
            {
              name: 'thresholds',
              spec: {
                dataType: {
                  series: {
                    index: [],
                    values: 'STRING',
                    container: 'LIST',
                  },
                },
                defaultValue: undefined,
                fixture: undefined,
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
          functionId: 'abraxas.genie.get_model_names',
          timeoutMilliseconds: 0,
          refreshMilliseconds: 0,
        },
      },
      '84': {
        function: {
          inputs: [
            {
              name: 'strings',
              spec: {
                dataType: {
                  series: {
                    index: [],
                    values: 'STRING',
                    container: 'LIST',
                  },
                },
                defaultValue: undefined,
                fixture: undefined,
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
          functionId: 'abraxas.genie.concat_string',
          timeoutMilliseconds: 0,
          refreshMilliseconds: 0,
        },
      },
      '85': {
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
                defaultValue: undefined,
                fixture: undefined,
              },
            },
          ],
          outputs: [
            {
              name: '(On Selection) Series',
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
              name: '(On click) Timestamp',
              spec: {
                dataType: {
                  scalar: 'DATETIME',
                },
              },
            },
            {
              name: '(On click) Series',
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
      '86': {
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
                defaultValue: undefined,
                fixture: undefined,
              },
            },
          ],
          outputs: [
            {
              name: '(On Selection) Series',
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
              name: '(On click) Timestamp',
              spec: {
                dataType: {
                  scalar: 'DATETIME',
                },
              },
            },
            {
              name: '(On click) Series',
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
      '87': {
        function: {
          inputs: [
            {
              name: 'metric_name',
              spec: {
                dataType: {
                  scalar: 'STRING',
                },
                defaultValue: undefined,
                fixture: undefined,
              },
            },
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
                defaultValue: undefined,
                fixture: undefined,
              },
            },
            {
              name: 'window',
              spec: {
                dataType: {
                  scalar: 'INT',
                },
                defaultValue: {
                  scalar: {
                    int: '30',
                  },
                },
                fixture: undefined,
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
          functionId: 'abraxas.genie.metrics.rolling.metric',
          timeoutMilliseconds: 0,
          refreshMilliseconds: 0,
        },
      },
      '88': {
        function: {
          inputs: [
            {
              name: 'metric_name',
              spec: {
                dataType: {
                  scalar: 'STRING',
                },
                defaultValue: undefined,
                fixture: undefined,
              },
            },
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
                defaultValue: undefined,
                fixture: undefined,
              },
            },
            {
              name: 'window',
              spec: {
                dataType: {
                  scalar: 'INT',
                },
                defaultValue: {
                  scalar: {
                    int: '30',
                  },
                },
                fixture: undefined,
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
          functionId: 'abraxas.genie.metrics.expanding.metric',
          timeoutMilliseconds: 0,
          refreshMilliseconds: 0,
        },
      },
    },
    arcs: [
      {
        source: {
          nodeId: 10,
          slotKey: '',
        },
        target: {
          nodeId: 11,
          slotKey: 'value',
        },
      },
      {
        source: {
          nodeId: 10,
          slotKey: '',
        },
        target: {
          nodeId: 26,
          slotKey: 'input_date',
        },
      },
      {
        source: {
          nodeId: 26,
          slotKey: '',
        },
        target: {
          nodeId: 27,
          slotKey: 'value',
        },
      },
      {
        source: {
          nodeId: 6,
          slotKey: '',
        },
        target: {
          nodeId: 45,
          slotKey: 'Selections',
        },
      },
      {
        source: {
          nodeId: 4,
          slotKey: '',
        },
        target: {
          nodeId: 46,
          slotKey: 'Selections',
        },
      },
      {
        source: {
          nodeId: 2,
          slotKey: '',
        },
        target: {
          nodeId: 47,
          slotKey: 'Selections',
        },
      },
      {
        source: {
          nodeId: 47,
          slotKey: '',
        },
        target: {
          nodeId: 48,
          slotKey: 'assets',
        },
      },
      {
        source: {
          nodeId: 45,
          slotKey: '',
        },
        target: {
          nodeId: 48,
          slotKey: 'names',
        },
      },
      {
        source: {
          nodeId: 46,
          slotKey: '',
        },
        target: {
          nodeId: 48,
          slotKey: 'thresholds',
        },
      },
      {
        source: {
          nodeId: 48,
          slotKey: '',
        },
        target: {
          nodeId: 49,
          slotKey: 'model_names',
        },
      },
      {
        source: {
          nodeId: 27,
          slotKey: '',
        },
        target: {
          nodeId: 49,
          slotKey: 'since',
        },
      },
      {
        source: {
          nodeId: 11,
          slotKey: '',
        },
        target: {
          nodeId: 49,
          slotKey: 'until',
        },
      },
      {
        source: {
          nodeId: 48,
          slotKey: '',
        },
        target: {
          nodeId: 58,
          slotKey: 'strings',
        },
      },
      {
        source: {
          nodeId: 60,
          slotKey: '',
        },
        target: {
          nodeId: 61,
          slotKey: 'Selections',
        },
      },
      {
        source: {
          nodeId: 61,
          slotKey: '',
        },
        target: {
          nodeId: 62,
          slotKey: 'metric_name',
        },
      },
      {
        source: {
          nodeId: 49,
          slotKey: '',
        },
        target: {
          nodeId: 62,
          slotKey: 'df',
        },
      },
      {
        source: {
          nodeId: 62,
          slotKey: '',
        },
        target: {
          nodeId: 63,
          slotKey: '',
        },
      },
      {
        source: {
          nodeId: 61,
          slotKey: '',
        },
        target: {
          nodeId: 64,
          slotKey: 'metric_name',
        },
      },
      {
        source: {
          nodeId: 49,
          slotKey: '',
        },
        target: {
          nodeId: 64,
          slotKey: 'df',
        },
      },
      {
        source: {
          nodeId: 64,
          slotKey: '',
        },
        target: {
          nodeId: 65,
          slotKey: '',
        },
      },
      {
        source: {
          nodeId: 66,
          slotKey: '',
        },
        target: {
          nodeId: 64,
          slotKey: 'window',
        },
      },
      {
        source: {
          nodeId: 66,
          slotKey: '',
        },
        target: {
          nodeId: 62,
          slotKey: 'window',
        },
      },
      {
        source: {
          nodeId: 67,
          slotKey: '',
        },
        target: {
          nodeId: 26,
          slotKey: 'shift_days',
        },
      },
      {
        source: {
          nodeId: 60,
          slotKey: '',
        },
        target: {
          nodeId: 68,
          slotKey: 'metrics',
        },
      },
      {
        source: {
          nodeId: 49,
          slotKey: '',
        },
        target: {
          nodeId: 68,
          slotKey: 'df',
        },
      },
      {
        source: {
          nodeId: 68,
          slotKey: '',
        },
        target: {
          nodeId: 69,
          slotKey: '',
        },
      },
      {
        source: {
          nodeId: 49,
          slotKey: '',
        },
        target: {
          nodeId: 70,
          slotKey: 'df',
        },
      },
      {
        source: {
          nodeId: 70,
          slotKey: '',
        },
        target: {
          nodeId: 71,
          slotKey: '',
        },
      },
      {
        source: {
          nodeId: 70,
          slotKey: '',
        },
        target: {
          nodeId: 72,
          slotKey: '',
        },
      },
      {
        source: {
          nodeId: 61,
          slotKey: '',
        },
        target: {
          nodeId: 68,
          slotKey: 'main_metric',
        },
      },
      {
        source: {
          nodeId: 73,
          slotKey: '',
        },
        target: {
          nodeId: 74,
          slotKey: 'Selections',
        },
      },
      {
        source: {
          nodeId: 75,
          slotKey: '',
        },
        target: {
          nodeId: 76,
          slotKey: 'Selections',
        },
      },
      {
        source: {
          nodeId: 77,
          slotKey: '',
        },
        target: {
          nodeId: 78,
          slotKey: 'Selections',
        },
      },
      {
        source: {
          nodeId: 27,
          slotKey: '',
        },
        target: {
          nodeId: 79,
          slotKey: 'since',
        },
      },
      {
        source: {
          nodeId: 11,
          slotKey: '',
        },
        target: {
          nodeId: 79,
          slotKey: 'until',
        },
      },
      {
        source: {
          nodeId: 73,
          slotKey: '',
        },
        target: {
          nodeId: 80,
          slotKey: 'metrics',
        },
      },
      {
        source: {
          nodeId: 79,
          slotKey: '',
        },
        target: {
          nodeId: 80,
          slotKey: 'df',
        },
      },
      {
        source: {
          nodeId: 74,
          slotKey: '',
        },
        target: {
          nodeId: 80,
          slotKey: 'main_metric',
        },
      },
      {
        source: {
          nodeId: 80,
          slotKey: '',
        },
        target: {
          nodeId: 81,
          slotKey: '',
        },
      },
      {
        source: {
          nodeId: 47,
          slotKey: '',
        },
        target: {
          nodeId: 83,
          slotKey: 'assets',
        },
      },
      {
        source: {
          nodeId: 76,
          slotKey: '',
        },
        target: {
          nodeId: 83,
          slotKey: 'names',
        },
      },
      {
        source: {
          nodeId: 78,
          slotKey: '',
        },
        target: {
          nodeId: 83,
          slotKey: 'thresholds',
        },
      },
      {
        source: {
          nodeId: 83,
          slotKey: '',
        },
        target: {
          nodeId: 79,
          slotKey: 'model_names',
        },
      },
      {
        source: {
          nodeId: 83,
          slotKey: '',
        },
        target: {
          nodeId: 84,
          slotKey: 'strings',
        },
      },
      {
        source: {
          nodeId: 74,
          slotKey: '',
        },
        target: {
          nodeId: 87,
          slotKey: 'metric_name',
        },
      },
      {
        source: {
          nodeId: 79,
          slotKey: '',
        },
        target: {
          nodeId: 87,
          slotKey: 'df',
        },
      },
      {
        source: {
          nodeId: 66,
          slotKey: '',
        },
        target: {
          nodeId: 87,
          slotKey: 'window',
        },
      },
      {
        source: {
          nodeId: 87,
          slotKey: '',
        },
        target: {
          nodeId: 85,
          slotKey: '',
        },
      },
      {
        source: {
          nodeId: 74,
          slotKey: '',
        },
        target: {
          nodeId: 88,
          slotKey: 'metric_name',
        },
      },
      {
        source: {
          nodeId: 79,
          slotKey: '',
        },
        target: {
          nodeId: 88,
          slotKey: 'df',
        },
      },
      {
        source: {
          nodeId: 66,
          slotKey: '',
        },
        target: {
          nodeId: 88,
          slotKey: 'window',
        },
      },
      {
        source: {
          nodeId: 88,
          slotKey: '',
        },
        target: {
          nodeId: 86,
          slotKey: '',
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
          id: 10,
          widgetSubtype: 'Date Picker',
          templateId: '',
          jsonSettings: {
            'Use Current Date': false,
          },
          customCss: '',
          label: 'Version',
        },
      },
      {
        widget: {
          id: 47,
          widgetSubtype: 'Multi Select',
          templateId: '',
          jsonSettings: {
            'Allow Creation of New Selections': true,
          },
          customCss: '',
          label: 'Asset',
        },
      },
      {
        widget: {
          id: 66,
          widgetSubtype: 'Int Input',
          templateId: '',
          jsonSettings: {},
          customCss: '',
          label: 'Window',
        },
      },
      {
        widget: {
          id: 67,
          widgetSubtype: 'Int Input',
          templateId: '',
          jsonSettings: {},
          customCss: '',
          label: 'Lookback Days',
        },
      },
    ],
    mergeInputsWithParent: false,
  },
  tabs: [
    {
      name: 'Market Directionality',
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
            inputWidgets: [
              {
                widget: {
                  id: 45,
                  widgetSubtype: 'Multi Select',
                  templateId: '',
                  jsonSettings: {
                    'Allow Creation of New Selections': true,
                  },
                  customCss: '',
                  label: 'Model',
                },
              },
              {
                widget: {
                  id: 46,
                  widgetSubtype: 'Multi Select',
                  templateId: '',
                  jsonSettings: {
                    'Allow Creation of New Selections': true,
                  },
                  customCss: '',
                  label: 'Threshold',
                },
              },
              {
                widget: {
                  id: 61,
                  widgetSubtype: 'Single Select',
                  templateId: '',
                  jsonSettings: {
                    'Allow Creation of New Selections': true,
                  },
                  customCss: '',
                  label: 'Metric',
                },
              },
            ],
            mergeInputsWithParent: false,
          },
          visualizationWidgets: [
            {
              widget: {
                id: 63,
                widgetSubtype: 'Line Chart',
                templateId: '',
                jsonSettings: {
                  ChartType: 'line',
                  Config: '{"yAxis":{"title":{"text":null}}}',
                  'Legend Format': '',
                },
                customCss: '',
                label: 'Rolling Metric',
              },
              inputPanel: undefined,
              layoutByLayoutmode: {
                '1': {
                  row: 8,
                  column: 0,
                  width: 4,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '2': {
                  row: 4,
                  column: 0,
                  width: 4,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '3': {
                  row: 1,
                  column: 4,
                  width: 4,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '4': {
                  row: 0,
                  column: 8,
                  width: 4,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '5': {
                  row: 4,
                  column: 0,
                  width: 8,
                  height: 5,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
              },
            },
            {
              widget: {
                id: 65,
                widgetSubtype: 'Line Chart',
                templateId: '',
                jsonSettings: {
                  ChartType: 'line',
                  Config: '{"yAxis":{"title":{"text":null}}}',
                  'Legend Format': '',
                },
                customCss: '',
                label: 'Expanding Metric',
              },
              inputPanel: undefined,
              layoutByLayoutmode: {
                '1': {
                  row: 0,
                  column: 0,
                  width: 4,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '2': {
                  row: 0,
                  column: 0,
                  width: 4,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '3': {
                  row: 0,
                  column: 0,
                  width: 4,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '4': {
                  row: 0,
                  column: 0,
                  width: 4,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '5': {
                  row: 4,
                  column: 8,
                  width: 8,
                  height: 5,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
              },
            },
            {
              widget: {
                id: 69,
                widgetSubtype: 'Table',
                templateId: '',
                jsonSettings: {
                  'Column Formats': '{}',
                  'Heatmap Columns': [],
                  'Hide Columns': [],
                  'Highlight Selected Cell': true,
                },
                customCss: '',
                label: 'Performance Metrics',
              },
              inputPanel: undefined,
              layoutByLayoutmode: {
                '1': {
                  row: 4,
                  column: 0,
                  width: 3,
                  height: 2,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '2': {
                  row: 8,
                  column: 0,
                  width: 3,
                  height: 2,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '3': {
                  row: 4,
                  column: 0,
                  width: 3,
                  height: 2,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '4': {
                  row: 0,
                  column: 4,
                  width: 3,
                  height: 2,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '5': {
                  row: 0,
                  column: 0,
                  width: 16,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
              },
            },
            {
              widget: {
                id: 71,
                widgetSubtype: 'Heatmap',
                templateId: '',
                jsonSettings: {
                  Config: '',
                },
                customCss: '',
                label: 'Confusion Matrix',
              },
              inputPanel: undefined,
              layoutByLayoutmode: {
                '1': {
                  row: 12,
                  column: 0,
                  width: 4,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '2': {
                  row: 10,
                  column: 0,
                  width: 4,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '3': {
                  row: 5,
                  column: 3,
                  width: 4,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '4': {
                  row: 2,
                  column: 4,
                  width: 4,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '5': {
                  row: 9,
                  column: 0,
                  width: 8,
                  height: 7,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
              },
            },
            {
              widget: {
                id: 72,
                widgetSubtype: 'Table',
                templateId: '',
                jsonSettings: {
                  'Column Formats': '{}',
                  'Heatmap Columns': [],
                  'Hide Columns': [],
                  'Highlight Selected Cell': true,
                },
                customCss: '',
                label: 'Confusion Table',
              },
              inputPanel: undefined,
              layoutByLayoutmode: {
                '1': {
                  row: 6,
                  column: 0,
                  width: 3,
                  height: 2,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '2': {
                  row: 8,
                  column: 3,
                  width: 3,
                  height: 2,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '3': {
                  row: 6,
                  column: 0,
                  width: 3,
                  height: 2,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '4': {
                  row: 4,
                  column: 0,
                  width: 3,
                  height: 2,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '5': {
                  row: 9,
                  column: 8,
                  width: 8,
                  height: 7,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
              },
            },
          ],
        },
        {
          title: '',
          description: '',
          collapsible: true,
          inputPanel: {
            inputWidgets: [],
            mergeInputsWithParent: false,
          },
          visualizationWidgets: [],
        },
      ],
    },
    {
      name: 'Tail Events',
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
            inputWidgets: [
              {
                widget: {
                  id: 76,
                  widgetSubtype: 'Multi Select',
                  templateId: '',
                  jsonSettings: {
                    'Allow Creation of New Selections': true,
                  },
                  customCss: '',
                  label: 'Model',
                },
              },
              {
                widget: {
                  id: 78,
                  widgetSubtype: 'Multi Select',
                  templateId: '',
                  jsonSettings: {
                    'Allow Creation of New Selections': true,
                  },
                  customCss: '',
                  label: 'Threshold',
                },
              },
              {
                widget: {
                  id: 74,
                  widgetSubtype: 'Single Select',
                  templateId: '',
                  jsonSettings: {
                    'Allow Creation of New Selections': true,
                  },
                  customCss: '',
                  label: 'Metric',
                },
              },
            ],
            mergeInputsWithParent: false,
          },
          visualizationWidgets: [
            {
              widget: {
                id: 81,
                widgetSubtype: 'Table',
                templateId: '',
                jsonSettings: {
                  'Column Formats': '{}',
                  'Heatmap Columns': [],
                  'Hide Columns': [],
                  'Highlight Selected Cell': true,
                },
                customCss: '',
                label: 'Performance Metrics',
              },
              inputPanel: undefined,
              layoutByLayoutmode: {
                '1': {
                  row: 0,
                  column: 0,
                  width: 3,
                  height: 2,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '2': {
                  row: 0,
                  column: 0,
                  width: 3,
                  height: 2,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '3': {
                  row: 0,
                  column: 0,
                  width: 3,
                  height: 2,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '4': {
                  row: 0,
                  column: 0,
                  width: 3,
                  height: 2,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '5': {
                  row: 0,
                  column: 0,
                  width: 16,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
              },
            },
            {
              widget: {
                id: 85,
                widgetSubtype: 'Line Chart',
                templateId: '',
                jsonSettings: {
                  ChartType: 'line',
                  Config: '{"yAxis":{"title":{"text":null}}}',
                  'Legend Format': '',
                },
                customCss: '',
                label: 'Rolling Metric',
              },
              inputPanel: undefined,
              layoutByLayoutmode: {
                '1': {
                  row: 2,
                  column: 0,
                  width: 4,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '2': {
                  row: 2,
                  column: 0,
                  width: 4,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '3': {
                  row: 0,
                  column: 3,
                  width: 4,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '4': {
                  row: 0,
                  column: 3,
                  width: 4,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '5': {
                  row: 4,
                  column: 0,
                  width: 8,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
              },
            },
            {
              widget: {
                id: 86,
                widgetSubtype: 'Line Chart',
                templateId: '',
                jsonSettings: {
                  ChartType: 'line',
                  Config: '{"yAxis":{"title":{"text":null}}}',
                  'Legend Format': '',
                },
                customCss: '',
                label: 'Expanding Metric',
              },
              inputPanel: undefined,
              layoutByLayoutmode: {
                '1': {
                  row: 6,
                  column: 0,
                  width: 4,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '2': {
                  row: 6,
                  column: 0,
                  width: 4,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '3': {
                  row: 4,
                  column: 0,
                  width: 4,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '4': {
                  row: 0,
                  column: 7,
                  width: 4,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '5': {
                  row: 4,
                  column: 8,
                  width: 8,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
              },
            },
          ],
        },
        {
          title: '',
          description: '',
          collapsible: true,
          inputPanel: {
            inputWidgets: [],
            mergeInputsWithParent: false,
          },
          visualizationWidgets: [],
        },
      ],
    },
  ],
  modals: [],
  settings: {
    layoutModes: undefined,
    customCss: '',
    refreshOnInputChange: true,
    automaticRefreshTimeout: 0,
    hideRefreshButton: false,
  },
  defaultValues: {
    '3': {
      items: [
        {
          name: '',
          value: {
            scalar: {
              string: 'BTC',
            },
          },
        },
      ],
    },
    '5': {
      items: [
        {
          name: '',
          value: {
            scalar: {
              string: '0.05',
            },
          },
        },
      ],
    },
    '7': {
      items: [
        {
          name: '',
          value: {
            scalar: {
              string: 'XGBClassifier',
            },
          },
        },
      ],
    },
    '8': {
      items: [
        {
          name: '',
          value: {
            scalar: {
              string: 'classification',
            },
          },
        },
      ],
    },
    '10': {
      items: [
        {
          name: '',
          value: {
            scalar: {
              timestamp: '2024-05-28T16:40:22.367Z',
            },
          },
        },
      ],
    },
    '45': {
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
                  items: ['XGBoost+SVC+LGBM', 'SVC'],
                },
                masked: {},
              },
              sparse: [],
            },
          },
        },
      ],
    },
    '46': {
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
                  items: ['0.00'],
                },
                masked: {},
              },
              sparse: [],
            },
          },
        },
      ],
    },
    '47': {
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
                  items: ['BTC'],
                },
                masked: {},
              },
              sparse: [],
            },
          },
        },
      ],
    },
    '61': {
      items: [
        {
          name: '',
          value: {
            scalar: {
              string: 'ACCURACY',
            },
          },
        },
      ],
    },
    '66': {
      items: [
        {
          name: '',
          value: {
            scalar: {
              int: '30',
            },
          },
        },
      ],
    },
    '67': {
      items: [
        {
          name: '',
          value: {
            scalar: {
              int: '-120',
            },
          },
        },
      ],
    },
    '69': {
      items: [
        {
          name: '(On click) Dataframe',
          value: {
            dataframe: {
              rowsIndex: {
                dimensions: [
                  {
                    name: 'symbols',
                    values: {
                      strings: {
                        items: ['Abraxas-XGBoost+SVC+LGBM-BTC-30d-0.00'],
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
                        items: ['ACCURACY'],
                      },
                      masked: {},
                    },
                    size: 1,
                  },
                ],
              },
              arrays: [
                {
                  floats: {
                    items: [0.6442308],
                  },
                  masked: {},
                },
              ],
              sparse: [],
            },
          },
        },
        {
          name: '(On click) Scalar',
          value: {
            scalar: {
              float: 0.6442308,
            },
          },
        },
        {
          name: '(On click) Cell Location',
          value: {
            series: {
              index: {
                dimensions: [],
              },
              values: {
                ints: {
                  items: ['1', '0'],
                },
                masked: {},
              },
              sparse: [],
            },
          },
        },
      ],
    },
    '72': {
      items: [
        {
          name: '(On click) Dataframe',
          value: {
            dataframe: {
              rowsIndex: {
                dimensions: [
                  {
                    name: '',
                    values: {
                      strings: {
                        items: ['Actual'],
                      },
                      masked: {},
                    },
                    size: 1,
                  },
                  {
                    name: '',
                    values: {
                      strings: {
                        items: ['UP', 'DOWN'],
                      },
                      masked: {},
                    },
                    size: 2,
                  },
                ],
              },
              colsIndex: {
                dimensions: [
                  {
                    name: '',
                    values: {
                      strings: {
                        items: ['Predicted_UP', 'Predicted_DOWN'],
                      },
                      masked: {},
                    },
                    size: 2,
                  },
                ],
              },
              arrays: [
                {
                  floats: {
                    items: [0.5673077, 0.125],
                  },
                  masked: {},
                },
                {
                  floats: {
                    items: [0.26923078, 0.03846154],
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
    '74': {
      items: [
        {
          name: '',
          value: {
            scalar: {
              string: 'MAE',
            },
          },
        },
      ],
    },
    '76': {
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
                  items: ['AutoARIMA'],
                },
                masked: {},
              },
              sparse: [],
            },
          },
        },
      ],
    },
    '78': {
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
                  items: ['0.10', '0.15'],
                },
                masked: {},
              },
              sparse: [],
            },
          },
        },
      ],
    },
  },
};

const dagboard_test1_expected_output: DagboardJson = {
  dag: {
    nodes: {
      '2': {
        function: {
          inputs: [],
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
          functionId: 'abraxas.genie.available_assets',
          timeoutMilliseconds: 0,
          refreshMilliseconds: 0,
        },
      },
      '4': {
        function: {
          inputs: [
            {
              name: 'task',
              spec: {
                dataType: {
                  scalar: 'STRING',
                },
                defaultValue: undefined,
                fixture: {
                  scalar: {
                    string: 'classification',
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
          functionId: 'abraxas.genie.list_thresholds',
          timeoutMilliseconds: 0,
          refreshMilliseconds: 0,
        },
      },
      '6': {
        function: {
          inputs: [
            {
              name: 'task',
              spec: {
                dataType: {
                  scalar: 'STRING',
                },
                defaultValue: undefined,
                fixture: {
                  scalar: {
                    string: 'classification',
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
          functionId: 'abraxas.genie.list_models_names',
          timeoutMilliseconds: 0,
          refreshMilliseconds: 0,
        },
      },
      '10': {
        widget: {
          inputs: [],
          outputs: [
            {
              name: '',
              spec: {
                dataType: {
                  scalar: 'DATE',
                },
              },
            },
          ],
        },
      },
      '11': {
        function: {
          inputs: [
            {
              name: 'value',
              spec: {
                dataType: {
                  scalar: 'DATE',
                },
                defaultValue: undefined,
                fixture: undefined,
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
          functionId: 'abraxas.genie.datetime_to_str',
          timeoutMilliseconds: 0,
          refreshMilliseconds: 0,
        },
      },
      '26': {
        function: {
          inputs: [
            {
              name: 'input_date',
              spec: {
                dataType: {
                  scalar: 'DATE',
                },
                defaultValue: undefined,
                fixture: undefined,
              },
            },
            {
              name: 'shift_days',
              spec: {
                dataType: {
                  scalar: 'INT',
                },
                defaultValue: undefined,
                fixture: undefined,
              },
            },
          ],
          outputs: [
            {
              name: '',
              spec: {
                dataType: {
                  scalar: 'DATE',
                },
              },
            },
          ],
          functionId: 'abraxas.genie.shift_date',
          timeoutMilliseconds: 0,
          refreshMilliseconds: 0,
        },
      },
      '27': {
        function: {
          inputs: [
            {
              name: 'value',
              spec: {
                dataType: {
                  scalar: 'DATE',
                },
                defaultValue: undefined,
                fixture: undefined,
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
          functionId: 'abraxas.genie.datetime_to_str',
          timeoutMilliseconds: 0,
          refreshMilliseconds: 0,
        },
      },
      '45': {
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
                defaultValue: undefined,
                fixture: undefined,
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
      '46': {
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
                defaultValue: undefined,
                fixture: undefined,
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
      '47': {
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
                defaultValue: undefined,
                fixture: undefined,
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
      '48': {
        function: {
          inputs: [
            {
              name: 'task',
              spec: {
                dataType: {
                  scalar: 'STRING',
                },
                defaultValue: undefined,
                fixture: {
                  scalar: {
                    string: 'classification',
                  },
                },
              },
            },
            {
              name: 'assets',
              spec: {
                dataType: {
                  series: {
                    index: [],
                    values: 'STRING',
                    container: 'LIST',
                  },
                },
                defaultValue: undefined,
                fixture: undefined,
              },
            },
            {
              name: 'names',
              spec: {
                dataType: {
                  series: {
                    index: [],
                    values: 'STRING',
                    container: 'LIST',
                  },
                },
                defaultValue: undefined,
                fixture: undefined,
              },
            },
            {
              name: 'thresholds',
              spec: {
                dataType: {
                  series: {
                    index: [],
                    values: 'STRING',
                    container: 'LIST',
                  },
                },
                defaultValue: undefined,
                fixture: undefined,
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
          functionId: 'abraxas.genie.get_model_names',
          timeoutMilliseconds: 0,
          refreshMilliseconds: 0,
        },
      },
      '49': {
        function: {
          inputs: [
            {
              name: 'model_names',
              spec: {
                dataType: {
                  series: {
                    index: [],
                    values: 'STRING',
                    container: 'LIST',
                  },
                },
                defaultValue: undefined,
                fixture: undefined,
              },
            },
            {
              name: 'since',
              spec: {
                dataType: {
                  scalar: 'STRING',
                },
                defaultValue: undefined,
                fixture: undefined,
              },
            },
            {
              name: 'until',
              spec: {
                dataType: {
                  scalar: 'STRING',
                },
                defaultValue: undefined,
                fixture: undefined,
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
          functionId:
            'abraxas.genie.classification.predictions_with_groundtruth',
          timeoutMilliseconds: 0,
          refreshMilliseconds: 0,
        },
      },
      '58': {
        function: {
          inputs: [
            {
              name: 'strings',
              spec: {
                dataType: {
                  series: {
                    index: [],
                    values: 'STRING',
                    container: 'LIST',
                  },
                },
                defaultValue: undefined,
                fixture: undefined,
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
          functionId: 'abraxas.genie.concat_string',
          timeoutMilliseconds: 0,
          refreshMilliseconds: 0,
        },
      },
      '60': {
        function: {
          inputs: [
            {
              name: 'task',
              spec: {
                dataType: {
                  scalar: 'STRING',
                },
                defaultValue: undefined,
                fixture: {
                  scalar: {
                    string: 'classification',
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
          functionId: 'abraxas.genie.metrics.list_metrics',
          timeoutMilliseconds: 0,
          refreshMilliseconds: 0,
        },
      },
      '61': {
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
                defaultValue: undefined,
                fixture: undefined,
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
        },
      },
      '62': {
        function: {
          inputs: [
            {
              name: 'metric_name',
              spec: {
                dataType: {
                  scalar: 'STRING',
                },
                defaultValue: undefined,
                fixture: undefined,
              },
            },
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
                defaultValue: undefined,
                fixture: undefined,
              },
            },
            {
              name: 'window',
              spec: {
                dataType: {
                  scalar: 'INT',
                },
                defaultValue: {
                  scalar: {
                    int: '30',
                  },
                },
                fixture: undefined,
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
          functionId: 'abraxas.genie.metrics.rolling.metric',
          timeoutMilliseconds: 0,
          refreshMilliseconds: 0,
        },
      },
      '63': {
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
                defaultValue: undefined,
                fixture: undefined,
              },
            },
          ],
          outputs: [
            {
              name: '(On Selection) Series',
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
              name: '(On click) Timestamp',
              spec: {
                dataType: {
                  scalar: 'DATETIME',
                },
              },
            },
            {
              name: '(On click) Series',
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
      '64': {
        function: {
          inputs: [
            {
              name: 'metric_name',
              spec: {
                dataType: {
                  scalar: 'STRING',
                },
                defaultValue: undefined,
                fixture: undefined,
              },
            },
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
                defaultValue: undefined,
                fixture: undefined,
              },
            },
            {
              name: 'window',
              spec: {
                dataType: {
                  scalar: 'INT',
                },
                defaultValue: {
                  scalar: {
                    int: '30',
                  },
                },
                fixture: undefined,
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
          functionId: 'abraxas.genie.metrics.expanding.metric',
          timeoutMilliseconds: 0,
          refreshMilliseconds: 0,
        },
      },
      '65': {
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
                defaultValue: undefined,
                fixture: undefined,
              },
            },
          ],
          outputs: [
            {
              name: '(On Selection) Series',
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
              name: '(On click) Timestamp',
              spec: {
                dataType: {
                  scalar: 'DATETIME',
                },
              },
            },
            {
              name: '(On click) Series',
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
      '66': {
        widget: {
          inputs: [],
          outputs: [
            {
              name: '',
              spec: {
                dataType: {
                  scalar: 'INT',
                },
              },
            },
          ],
        },
      },
      '67': {
        widget: {
          inputs: [],
          outputs: [
            {
              name: '',
              spec: {
                dataType: {
                  scalar: 'INT',
                },
              },
            },
          ],
        },
      },
      '68': {
        function: {
          inputs: [
            {
              name: 'metrics',
              spec: {
                dataType: {
                  series: {
                    index: [],
                    values: 'STRING',
                    container: 'LIST',
                  },
                },
                defaultValue: undefined,
                fixture: undefined,
              },
            },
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
                defaultValue: undefined,
                fixture: undefined,
              },
            },
            {
              name: 'main_metric',
              spec: {
                dataType: {
                  scalar: 'STRING',
                },
                defaultValue: {
                  none: {},
                },
                fixture: undefined,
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
          functionId: 'abraxas.genie.metrics.metric_table',
          timeoutMilliseconds: 0,
          refreshMilliseconds: 0,
        },
      },
      '69': {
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
                defaultValue: undefined,
                fixture: undefined,
              },
            },
          ],
          outputs: [
            {
              name: '(On click) Dataframe',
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
              name: '(On click) Scalar',
              spec: {
                dataType: {
                  scalar: 'STRING',
                },
              },
            },
            {
              name: '(On click) Cell Location',
              spec: {
                dataType: {
                  series: {
                    index: [],
                    values: 'INT',
                    container: 'LIST',
                  },
                },
              },
            },
          ],
        },
      },
      '70': {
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
                defaultValue: undefined,
                fixture: undefined,
              },
            },
            {
              name: 'normalize',
              spec: {
                dataType: {
                  scalar: 'STRING',
                },
                defaultValue: {
                  none: {},
                },
                fixture: {
                  none: {},
                },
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
          functionId: 'abraxas.genie.metrics.confusion_matrix',
          timeoutMilliseconds: 0,
          refreshMilliseconds: 0,
        },
      },
      '71': {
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
                defaultValue: undefined,
                fixture: undefined,
              },
            },
          ],
          outputs: [],
        },
      },
      '72': {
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
                defaultValue: undefined,
                fixture: undefined,
              },
            },
          ],
          outputs: [
            {
              name: '(On click) Dataframe',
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
              name: '(On click) Scalar',
              spec: {
                dataType: {
                  scalar: 'STRING',
                },
              },
            },
            {
              name: '(On click) Cell Location',
              spec: {
                dataType: {
                  series: {
                    index: [],
                    values: 'INT',
                    container: 'LIST',
                  },
                },
              },
            },
          ],
        },
      },
      '73': {
        function: {
          inputs: [
            {
              name: 'task',
              spec: {
                dataType: {
                  scalar: 'STRING',
                },
                defaultValue: undefined,
                fixture: {
                  scalar: {
                    string: 'regression',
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
          functionId: 'abraxas.genie.metrics.list_metrics',
          timeoutMilliseconds: 0,
          refreshMilliseconds: 0,
        },
      },
      '74': {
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
                defaultValue: undefined,
                fixture: undefined,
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
        },
      },
      '75': {
        function: {
          inputs: [
            {
              name: 'task',
              spec: {
                dataType: {
                  scalar: 'STRING',
                },
                defaultValue: undefined,
                fixture: {
                  scalar: {
                    string: 'regression',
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
          functionId: 'abraxas.genie.list_models_names',
          timeoutMilliseconds: 0,
          refreshMilliseconds: 0,
        },
      },
      '76': {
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
                defaultValue: undefined,
                fixture: undefined,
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
      '77': {
        function: {
          inputs: [
            {
              name: 'task',
              spec: {
                dataType: {
                  scalar: 'STRING',
                },
                defaultValue: undefined,
                fixture: {
                  scalar: {
                    string: 'regression',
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
          functionId: 'abraxas.genie.list_thresholds',
          timeoutMilliseconds: 0,
          refreshMilliseconds: 0,
        },
      },
      '78': {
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
                defaultValue: undefined,
                fixture: undefined,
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
      '79': {
        function: {
          inputs: [
            {
              name: 'model_names',
              spec: {
                dataType: {
                  series: {
                    index: [],
                    values: 'STRING',
                    container: 'LIST',
                  },
                },
                defaultValue: undefined,
                fixture: undefined,
              },
            },
            {
              name: 'since',
              spec: {
                dataType: {
                  scalar: 'STRING',
                },
                defaultValue: undefined,
                fixture: undefined,
              },
            },
            {
              name: 'until',
              spec: {
                dataType: {
                  scalar: 'STRING',
                },
                defaultValue: undefined,
                fixture: undefined,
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
          functionId:
            'abraxas.genie.classification.predictions_with_groundtruth',
          timeoutMilliseconds: 0,
          refreshMilliseconds: 0,
        },
      },
      '80': {
        function: {
          inputs: [
            {
              name: 'metrics',
              spec: {
                dataType: {
                  series: {
                    index: [],
                    values: 'STRING',
                    container: 'LIST',
                  },
                },
                defaultValue: undefined,
                fixture: undefined,
              },
            },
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
                defaultValue: undefined,
                fixture: undefined,
              },
            },
            {
              name: 'main_metric',
              spec: {
                dataType: {
                  scalar: 'STRING',
                },
                defaultValue: {
                  none: {},
                },
                fixture: undefined,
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
          functionId: 'abraxas.genie.metrics.metric_table',
          timeoutMilliseconds: 0,
          refreshMilliseconds: 0,
        },
      },
      '81': {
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
                defaultValue: undefined,
                fixture: undefined,
              },
            },
          ],
          outputs: [
            {
              name: '(On click) Dataframe',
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
              name: '(On click) Scalar',
              spec: {
                dataType: {
                  scalar: 'STRING',
                },
              },
            },
            {
              name: '(On click) Cell Location',
              spec: {
                dataType: {
                  series: {
                    index: [],
                    values: 'INT',
                    container: 'LIST',
                  },
                },
              },
            },
          ],
        },
      },
      '83': {
        function: {
          inputs: [
            {
              name: 'task',
              spec: {
                dataType: {
                  scalar: 'STRING',
                },
                defaultValue: undefined,
                fixture: {
                  scalar: {
                    string: 'regression',
                  },
                },
              },
            },
            {
              name: 'assets',
              spec: {
                dataType: {
                  series: {
                    index: [],
                    values: 'STRING',
                    container: 'LIST',
                  },
                },
                defaultValue: undefined,
                fixture: undefined,
              },
            },
            {
              name: 'names',
              spec: {
                dataType: {
                  series: {
                    index: [],
                    values: 'STRING',
                    container: 'LIST',
                  },
                },
                defaultValue: undefined,
                fixture: undefined,
              },
            },
            {
              name: 'thresholds',
              spec: {
                dataType: {
                  series: {
                    index: [],
                    values: 'STRING',
                    container: 'LIST',
                  },
                },
                defaultValue: undefined,
                fixture: undefined,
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
          functionId: 'abraxas.genie.get_model_names',
          timeoutMilliseconds: 0,
          refreshMilliseconds: 0,
        },
      },
      '84': {
        function: {
          inputs: [
            {
              name: 'strings',
              spec: {
                dataType: {
                  series: {
                    index: [],
                    values: 'STRING',
                    container: 'LIST',
                  },
                },
                defaultValue: undefined,
                fixture: undefined,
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
          functionId: 'abraxas.genie.concat_string',
          timeoutMilliseconds: 0,
          refreshMilliseconds: 0,
        },
      },
      '85': {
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
                defaultValue: undefined,
                fixture: undefined,
              },
            },
          ],
          outputs: [
            {
              name: '(On Selection) Series',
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
              name: '(On click) Timestamp',
              spec: {
                dataType: {
                  scalar: 'DATETIME',
                },
              },
            },
            {
              name: '(On click) Series',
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
      '86': {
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
                defaultValue: undefined,
                fixture: undefined,
              },
            },
          ],
          outputs: [
            {
              name: '(On Selection) Series',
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
              name: '(On click) Timestamp',
              spec: {
                dataType: {
                  scalar: 'DATETIME',
                },
              },
            },
            {
              name: '(On click) Series',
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
      '87': {
        function: {
          inputs: [
            {
              name: 'metric_name',
              spec: {
                dataType: {
                  scalar: 'STRING',
                },
                defaultValue: undefined,
                fixture: undefined,
              },
            },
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
                defaultValue: undefined,
                fixture: undefined,
              },
            },
            {
              name: 'window',
              spec: {
                dataType: {
                  scalar: 'INT',
                },
                defaultValue: {
                  scalar: {
                    int: '30',
                  },
                },
                fixture: undefined,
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
          functionId: 'abraxas.genie.metrics.rolling.metric',
          timeoutMilliseconds: 0,
          refreshMilliseconds: 0,
        },
      },
      '88': {
        function: {
          inputs: [
            {
              name: 'metric_name',
              spec: {
                dataType: {
                  scalar: 'STRING',
                },
                defaultValue: undefined,
                fixture: undefined,
              },
            },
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
                defaultValue: undefined,
                fixture: undefined,
              },
            },
            {
              name: 'window',
              spec: {
                dataType: {
                  scalar: 'INT',
                },
                defaultValue: {
                  scalar: {
                    int: '30',
                  },
                },
                fixture: undefined,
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
          functionId: 'abraxas.genie.metrics.expanding.metric',
          timeoutMilliseconds: 0,
          refreshMilliseconds: 0,
        },
      },
    },
    arcs: [
      {
        source: {
          nodeId: 10,
          slotKey: '',
        },
        target: {
          nodeId: 11,
          slotKey: 'value',
        },
      },
      {
        source: {
          nodeId: 10,
          slotKey: '',
        },
        target: {
          nodeId: 26,
          slotKey: 'input_date',
        },
      },
      {
        source: {
          nodeId: 26,
          slotKey: '',
        },
        target: {
          nodeId: 27,
          slotKey: 'value',
        },
      },
      {
        source: {
          nodeId: 6,
          slotKey: '',
        },
        target: {
          nodeId: 45,
          slotKey: 'Selections',
        },
      },
      {
        source: {
          nodeId: 4,
          slotKey: '',
        },
        target: {
          nodeId: 46,
          slotKey: 'Selections',
        },
      },
      {
        source: {
          nodeId: 2,
          slotKey: '',
        },
        target: {
          nodeId: 47,
          slotKey: 'Selections',
        },
      },
      {
        source: {
          nodeId: 47,
          slotKey: '',
        },
        target: {
          nodeId: 48,
          slotKey: 'assets',
        },
      },
      {
        source: {
          nodeId: 45,
          slotKey: '',
        },
        target: {
          nodeId: 48,
          slotKey: 'names',
        },
      },
      {
        source: {
          nodeId: 46,
          slotKey: '',
        },
        target: {
          nodeId: 48,
          slotKey: 'thresholds',
        },
      },
      {
        source: {
          nodeId: 48,
          slotKey: '',
        },
        target: {
          nodeId: 49,
          slotKey: 'model_names',
        },
      },
      {
        source: {
          nodeId: 27,
          slotKey: '',
        },
        target: {
          nodeId: 49,
          slotKey: 'since',
        },
      },
      {
        source: {
          nodeId: 11,
          slotKey: '',
        },
        target: {
          nodeId: 49,
          slotKey: 'until',
        },
      },
      {
        source: {
          nodeId: 48,
          slotKey: '',
        },
        target: {
          nodeId: 58,
          slotKey: 'strings',
        },
      },
      {
        source: {
          nodeId: 60,
          slotKey: '',
        },
        target: {
          nodeId: 61,
          slotKey: 'Selections',
        },
      },
      {
        source: {
          nodeId: 61,
          slotKey: '',
        },
        target: {
          nodeId: 62,
          slotKey: 'metric_name',
        },
      },
      {
        source: {
          nodeId: 49,
          slotKey: '',
        },
        target: {
          nodeId: 62,
          slotKey: 'df',
        },
      },
      {
        source: {
          nodeId: 62,
          slotKey: '',
        },
        target: {
          nodeId: 63,
          slotKey: '',
        },
      },
      {
        source: {
          nodeId: 61,
          slotKey: '',
        },
        target: {
          nodeId: 64,
          slotKey: 'metric_name',
        },
      },
      {
        source: {
          nodeId: 49,
          slotKey: '',
        },
        target: {
          nodeId: 64,
          slotKey: 'df',
        },
      },
      {
        source: {
          nodeId: 64,
          slotKey: '',
        },
        target: {
          nodeId: 65,
          slotKey: '',
        },
      },
      {
        source: {
          nodeId: 66,
          slotKey: '',
        },
        target: {
          nodeId: 64,
          slotKey: 'window',
        },
      },
      {
        source: {
          nodeId: 66,
          slotKey: '',
        },
        target: {
          nodeId: 62,
          slotKey: 'window',
        },
      },
      {
        source: {
          nodeId: 67,
          slotKey: '',
        },
        target: {
          nodeId: 26,
          slotKey: 'shift_days',
        },
      },
      {
        source: {
          nodeId: 60,
          slotKey: '',
        },
        target: {
          nodeId: 68,
          slotKey: 'metrics',
        },
      },
      {
        source: {
          nodeId: 49,
          slotKey: '',
        },
        target: {
          nodeId: 68,
          slotKey: 'df',
        },
      },
      {
        source: {
          nodeId: 68,
          slotKey: '',
        },
        target: {
          nodeId: 69,
          slotKey: '',
        },
      },
      {
        source: {
          nodeId: 49,
          slotKey: '',
        },
        target: {
          nodeId: 70,
          slotKey: 'df',
        },
      },
      {
        source: {
          nodeId: 70,
          slotKey: '',
        },
        target: {
          nodeId: 71,
          slotKey: '',
        },
      },
      {
        source: {
          nodeId: 70,
          slotKey: '',
        },
        target: {
          nodeId: 72,
          slotKey: '',
        },
      },
      {
        source: {
          nodeId: 61,
          slotKey: '',
        },
        target: {
          nodeId: 68,
          slotKey: 'main_metric',
        },
      },
      {
        source: {
          nodeId: 73,
          slotKey: '',
        },
        target: {
          nodeId: 74,
          slotKey: 'Selections',
        },
      },
      {
        source: {
          nodeId: 75,
          slotKey: '',
        },
        target: {
          nodeId: 76,
          slotKey: 'Selections',
        },
      },
      {
        source: {
          nodeId: 77,
          slotKey: '',
        },
        target: {
          nodeId: 78,
          slotKey: 'Selections',
        },
      },
      {
        source: {
          nodeId: 27,
          slotKey: '',
        },
        target: {
          nodeId: 79,
          slotKey: 'since',
        },
      },
      {
        source: {
          nodeId: 11,
          slotKey: '',
        },
        target: {
          nodeId: 79,
          slotKey: 'until',
        },
      },
      {
        source: {
          nodeId: 73,
          slotKey: '',
        },
        target: {
          nodeId: 80,
          slotKey: 'metrics',
        },
      },
      {
        source: {
          nodeId: 79,
          slotKey: '',
        },
        target: {
          nodeId: 80,
          slotKey: 'df',
        },
      },
      {
        source: {
          nodeId: 74,
          slotKey: '',
        },
        target: {
          nodeId: 80,
          slotKey: 'main_metric',
        },
      },
      {
        source: {
          nodeId: 80,
          slotKey: '',
        },
        target: {
          nodeId: 81,
          slotKey: '',
        },
      },
      {
        source: {
          nodeId: 47,
          slotKey: '',
        },
        target: {
          nodeId: 83,
          slotKey: 'assets',
        },
      },
      {
        source: {
          nodeId: 76,
          slotKey: '',
        },
        target: {
          nodeId: 83,
          slotKey: 'names',
        },
      },
      {
        source: {
          nodeId: 78,
          slotKey: '',
        },
        target: {
          nodeId: 83,
          slotKey: 'thresholds',
        },
      },
      {
        source: {
          nodeId: 83,
          slotKey: '',
        },
        target: {
          nodeId: 79,
          slotKey: 'model_names',
        },
      },
      {
        source: {
          nodeId: 83,
          slotKey: '',
        },
        target: {
          nodeId: 84,
          slotKey: 'strings',
        },
      },
      {
        source: {
          nodeId: 74,
          slotKey: '',
        },
        target: {
          nodeId: 87,
          slotKey: 'metric_name',
        },
      },
      {
        source: {
          nodeId: 79,
          slotKey: '',
        },
        target: {
          nodeId: 87,
          slotKey: 'df',
        },
      },
      {
        source: {
          nodeId: 66,
          slotKey: '',
        },
        target: {
          nodeId: 87,
          slotKey: 'window',
        },
      },
      {
        source: {
          nodeId: 87,
          slotKey: '',
        },
        target: {
          nodeId: 85,
          slotKey: '',
        },
      },
      {
        source: {
          nodeId: 74,
          slotKey: '',
        },
        target: {
          nodeId: 88,
          slotKey: 'metric_name',
        },
      },
      {
        source: {
          nodeId: 79,
          slotKey: '',
        },
        target: {
          nodeId: 88,
          slotKey: 'df',
        },
      },
      {
        source: {
          nodeId: 66,
          slotKey: '',
        },
        target: {
          nodeId: 88,
          slotKey: 'window',
        },
      },
      {
        source: {
          nodeId: 88,
          slotKey: '',
        },
        target: {
          nodeId: 86,
          slotKey: '',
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
          id: 10,
          widgetSubtype: 'Date Picker',
          templateId: '',
          jsonSettings: {
            'Use Current Date': false,
          },
          customCss: '',
          label: 'Version',
        },
      },
      {
        widget: {
          id: 47,
          widgetSubtype: 'Multi Select',
          templateId: '',
          jsonSettings: {
            'Allow Creation of New Selections': true,
          },
          customCss: '',
          label: 'Asset',
        },
      },
      {
        widget: {
          id: 66,
          widgetSubtype: 'Int Input',
          templateId: '',
          jsonSettings: {},
          customCss: '',
          label: 'Window',
        },
      },
      {
        widget: {
          id: 67,
          widgetSubtype: 'Int Input',
          templateId: '',
          jsonSettings: {},
          customCss: '',
          label: 'Lookback Days',
        },
      },
    ],
    mergeInputsWithParent: false,
  },
  tabs: [
    {
      name: 'Market Directionality',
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
            inputWidgets: [
              {
                widget: {
                  id: 45,
                  widgetSubtype: 'Multi Select',
                  templateId: '',
                  jsonSettings: {
                    'Allow Creation of New Selections': true,
                  },
                  customCss: '',
                  label: 'Model',
                },
              },
              {
                widget: {
                  id: 46,
                  widgetSubtype: 'Multi Select',
                  templateId: '',
                  jsonSettings: {
                    'Allow Creation of New Selections': true,
                  },
                  customCss: '',
                  label: 'Threshold',
                },
              },
              {
                widget: {
                  id: 61,
                  widgetSubtype: 'Single Select',
                  templateId: '',
                  jsonSettings: {
                    'Allow Creation of New Selections': true,
                  },
                  customCss: '',
                  label: 'Metric',
                },
              },
            ],
            mergeInputsWithParent: false,
          },
          visualizationWidgets: [
            {
              widget: {
                id: 63,
                widgetSubtype: 'Line Chart',
                templateId: '',
                jsonSettings: {
                  ChartType: 'line',
                  Config: '{"yAxis":{"title":{"text":null}}}',
                  'Legend Format': '',
                },
                customCss: '',
                label: 'Rolling Metric',
              },
              inputPanel: undefined,
              layoutByLayoutmode: {
                '1': {
                  row: 8,
                  column: 0,
                  width: 4,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '2': {
                  row: 4,
                  column: 0,
                  width: 4,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '3': {
                  row: 1,
                  column: 4,
                  width: 4,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '4': {
                  row: 0,
                  column: 8,
                  width: 4,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '5': {
                  row: 4,
                  column: 0,
                  width: 8,
                  height: 5,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
              },
            },
            {
              widget: {
                id: 65,
                widgetSubtype: 'Line Chart',
                templateId: '',
                jsonSettings: {
                  ChartType: 'line',
                  Config: '{"yAxis":{"title":{"text":null}}}',
                  'Legend Format': '',
                },
                customCss: '',
                label: 'Expanding Metric',
              },
              inputPanel: undefined,
              layoutByLayoutmode: {
                '1': {
                  row: 0,
                  column: 0,
                  width: 4,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '2': {
                  row: 0,
                  column: 0,
                  width: 4,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '3': {
                  row: 0,
                  column: 0,
                  width: 4,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '4': {
                  row: 0,
                  column: 0,
                  width: 4,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '5': {
                  row: 4,
                  column: 8,
                  width: 8,
                  height: 5,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
              },
            },
            {
              widget: {
                id: 69,
                widgetSubtype: 'Table',
                templateId: '',
                jsonSettings: {
                  'Column Formats': '{}',
                  'Heatmap Columns': [],
                  'Hide Columns': [],
                  'Highlight Selected Cell': true,
                },
                customCss: '',
                label: 'Performance Metrics',
              },
              inputPanel: undefined,
              layoutByLayoutmode: {
                '1': {
                  row: 4,
                  column: 0,
                  width: 3,
                  height: 2,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '2': {
                  row: 8,
                  column: 0,
                  width: 3,
                  height: 2,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '3': {
                  row: 4,
                  column: 0,
                  width: 3,
                  height: 2,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '4': {
                  row: 0,
                  column: 4,
                  width: 3,
                  height: 2,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '5': {
                  row: 0,
                  column: 0,
                  width: 16,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
              },
            },
            {
              widget: {
                id: 71,
                widgetSubtype: 'Heatmap',
                templateId: '',
                jsonSettings: {
                  Config: '',
                },
                customCss: '',
                label: 'Confusion Matrix',
              },
              inputPanel: undefined,
              layoutByLayoutmode: {
                '1': {
                  row: 12,
                  column: 0,
                  width: 4,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '2': {
                  row: 10,
                  column: 0,
                  width: 4,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '3': {
                  row: 5,
                  column: 3,
                  width: 4,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '4': {
                  row: 2,
                  column: 4,
                  width: 4,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '5': {
                  row: 9,
                  column: 0,
                  width: 8,
                  height: 7,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
              },
            },
            {
              widget: {
                id: 72,
                widgetSubtype: 'Table',
                templateId: '',
                jsonSettings: {
                  'Column Formats': '{}',
                  'Heatmap Columns': [],
                  'Hide Columns': [],
                  'Highlight Selected Cell': true,
                },
                customCss: '',
                label: 'Confusion Table',
              },
              inputPanel: undefined,
              layoutByLayoutmode: {
                '1': {
                  row: 6,
                  column: 0,
                  width: 3,
                  height: 2,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '2': {
                  row: 8,
                  column: 3,
                  width: 3,
                  height: 2,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '3': {
                  row: 6,
                  column: 0,
                  width: 3,
                  height: 2,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '4': {
                  row: 4,
                  column: 0,
                  width: 3,
                  height: 2,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '5': {
                  row: 9,
                  column: 8,
                  width: 8,
                  height: 7,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
              },
            },
          ],
        },
        {
          title: '',
          description: '',
          collapsible: true,
          inputPanel: {
            inputWidgets: [],
            mergeInputsWithParent: false,
          },
          visualizationWidgets: [],
        },
      ],
    },
    {
      name: 'Tail Events',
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
            inputWidgets: [
              {
                widget: {
                  id: 76,
                  widgetSubtype: 'Multi Select',
                  templateId: '',
                  jsonSettings: {
                    'Allow Creation of New Selections': true,
                  },
                  customCss: '',
                  label: 'Model',
                },
              },
              {
                widget: {
                  id: 78,
                  widgetSubtype: 'Multi Select',
                  templateId: '',
                  jsonSettings: {
                    'Allow Creation of New Selections': true,
                  },
                  customCss: '',
                  label: 'Threshold',
                },
              },
              {
                widget: {
                  id: 74,
                  widgetSubtype: 'Single Select',
                  templateId: '',
                  jsonSettings: {
                    'Allow Creation of New Selections': true,
                  },
                  customCss: '',
                  label: 'Metric',
                },
              },
            ],
            mergeInputsWithParent: false,
          },
          visualizationWidgets: [
            {
              widget: {
                id: 81,
                widgetSubtype: 'Table',
                templateId: '',
                jsonSettings: {
                  'Column Formats': '{}',
                  'Heatmap Columns': [],
                  'Hide Columns': [],
                  'Highlight Selected Cell': true,
                },
                customCss: '',
                label: 'Performance Metrics',
              },
              inputPanel: undefined,
              layoutByLayoutmode: {
                '1': {
                  row: 0,
                  column: 0,
                  width: 3,
                  height: 2,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '2': {
                  row: 0,
                  column: 0,
                  width: 3,
                  height: 2,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '3': {
                  row: 0,
                  column: 0,
                  width: 3,
                  height: 2,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '4': {
                  row: 0,
                  column: 0,
                  width: 3,
                  height: 2,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '5': {
                  row: 0,
                  column: 0,
                  width: 16,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
              },
            },
            {
              widget: {
                id: 85,
                widgetSubtype: 'Line Chart',
                templateId: '',
                jsonSettings: {
                  ChartType: 'line',
                  Config: '{"yAxis":{"title":{"text":null}}}',
                  'Legend Format': '',
                },
                customCss: '',
                label: 'Rolling Metric',
              },
              inputPanel: undefined,
              layoutByLayoutmode: {
                '1': {
                  row: 2,
                  column: 0,
                  width: 4,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '2': {
                  row: 2,
                  column: 0,
                  width: 4,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '3': {
                  row: 0,
                  column: 3,
                  width: 4,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '4': {
                  row: 0,
                  column: 3,
                  width: 4,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '5': {
                  row: 4,
                  column: 0,
                  width: 8,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
              },
            },
            {
              widget: {
                id: 86,
                widgetSubtype: 'Line Chart',
                templateId: '',
                jsonSettings: {
                  ChartType: 'line',
                  Config: '{"yAxis":{"title":{"text":null}}}',
                  'Legend Format': '',
                },
                customCss: '',
                label: 'Expanding Metric',
              },
              inputPanel: undefined,
              layoutByLayoutmode: {
                '1': {
                  row: 6,
                  column: 0,
                  width: 4,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '2': {
                  row: 6,
                  column: 0,
                  width: 4,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '3': {
                  row: 4,
                  column: 0,
                  width: 4,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '4': {
                  row: 0,
                  column: 7,
                  width: 4,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
                '5': {
                  row: 4,
                  column: 8,
                  width: 8,
                  height: 4,
                  minimumWidth: 0,
                  minimumHeight: 0,
                },
              },
            },
          ],
        },
        {
          title: '',
          description: '',
          collapsible: true,
          inputPanel: {
            inputWidgets: [],
            mergeInputsWithParent: false,
          },
          visualizationWidgets: [],
        },
      ],
    },
  ],
  modals: [],
  settings: {
    layoutModes: undefined,
    customCss: '',
    refreshOnInputChange: true,
    automaticRefreshTimeout: 0,
    hideRefreshButton: false,
  },
  defaultValues: {
    '10': {
      items: [
        {
          name: '',
          value: {
            scalar: {
              timestamp: '2024-05-28T16:40:22.367Z',
            },
          },
        },
      ],
    },
    '45': {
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
                  items: ['XGBoost+SVC+LGBM', 'SVC'],
                },
                masked: {},
              },
              sparse: [],
            },
          },
        },
      ],
    },
    '46': {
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
                  items: ['0.00'],
                },
                masked: {},
              },
              sparse: [],
            },
          },
        },
      ],
    },
    '47': {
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
                  items: ['BTC'],
                },
                masked: {},
              },
              sparse: [],
            },
          },
        },
      ],
    },
    '61': {
      items: [
        {
          name: '',
          value: {
            scalar: {
              string: 'ACCURACY',
            },
          },
        },
      ],
    },
    '66': {
      items: [
        {
          name: '',
          value: {
            scalar: {
              int: '30',
            },
          },
        },
      ],
    },
    '67': {
      items: [
        {
          name: '',
          value: {
            scalar: {
              int: '-120',
            },
          },
        },
      ],
    },
    '69': {
      items: [
        {
          name: '(On click) Dataframe',
          value: {
            dataframe: {
              rowsIndex: {
                dimensions: [
                  {
                    name: 'symbols',
                    values: {
                      strings: {
                        items: ['Abraxas-XGBoost+SVC+LGBM-BTC-30d-0.00'],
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
                        items: ['ACCURACY'],
                      },
                      masked: {},
                    },
                    size: 1,
                  },
                ],
              },
              arrays: [
                {
                  floats: {
                    items: [0.6442308],
                  },
                  masked: {},
                },
              ],
              sparse: [],
            },
          },
        },
        {
          name: '(On click) Scalar',
          value: {
            scalar: {
              float: 0.6442308,
            },
          },
        },
        {
          name: '(On click) Cell Location',
          value: {
            series: {
              index: {
                dimensions: [],
              },
              values: {
                ints: {
                  items: ['1', '0'],
                },
                masked: {},
              },
              sparse: [],
            },
          },
        },
      ],
    },
    '72': {
      items: [
        {
          name: '(On click) Dataframe',
          value: {
            dataframe: {
              rowsIndex: {
                dimensions: [
                  {
                    name: '',
                    values: {
                      strings: {
                        items: ['Actual'],
                      },
                      masked: {},
                    },
                    size: 1,
                  },
                  {
                    name: '',
                    values: {
                      strings: {
                        items: ['UP', 'DOWN'],
                      },
                      masked: {},
                    },
                    size: 2,
                  },
                ],
              },
              colsIndex: {
                dimensions: [
                  {
                    name: '',
                    values: {
                      strings: {
                        items: ['Predicted_UP', 'Predicted_DOWN'],
                      },
                      masked: {},
                    },
                    size: 2,
                  },
                ],
              },
              arrays: [
                {
                  floats: {
                    items: [0.5673077, 0.125],
                  },
                  masked: {},
                },
                {
                  floats: {
                    items: [0.26923078, 0.03846154],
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
    '74': {
      items: [
        {
          name: '',
          value: {
            scalar: {
              string: 'MAE',
            },
          },
        },
      ],
    },
    '76': {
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
                  items: ['AutoARIMA'],
                },
                masked: {},
              },
              sparse: [],
            },
          },
        },
      ],
    },
    '78': {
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
                  items: ['0.10', '0.15'],
                },
                masked: {},
              },
              sparse: [],
            },
          },
        },
      ],
    },
  },
};

describe('cleanDagboardTest', () => {
  test('validate dagboard cleanup works', () => {
    expect(cleanDagboard(dagboard_test1_input)).toStrictEqual(
      dagboard_test1_expected_output
    );
  });
});
