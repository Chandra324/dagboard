import type {
  ArrayJson,
  DataFrameJson,
  ValueJson,
} from '@microquant/contracts/shared/wire_types';

import type { TableType } from '../../../../dashboards/types/LatestWidgetConfig.ts';
import { timestampToNumber } from '../../date-utils.ts';
import {
  columnNames,
  floatItems,
  floatsOf,
  fromDimensions,
  toIndex,
  unmask,
} from '../dimensions-converter.ts';
import { fromWireFile, toWireArrayJson } from './columns.ts';
import type { SetVariable, VariableValue } from './variables.ts';

/**
 * A table as the wire's dataframe: its index columns as the rows' dimensions, and each other
 * column as an array, named by the one level of the columns' dimension.
 */
export function toWireDataFrame(value: SetVariable<'dataframe'>): ValueJson {
  const names: string[] = [];
  const arrays: ArrayJson[] = [];
  const { table, dimensions } = toIndex(value.value);

  table.forEach((col) => {
    if (!col.isIndex) {
      names.push(col.name);
      arrays.push(toWireArrayJson(col));
    }
  });

  const dataframe: DataFrameJson = {
    arrays,
    colsIndex: {
      dimensions: [
        {
          name: '',
          size: names.length,
          values: { strings: { items: names }, masked: {} },
        },
      ],
    },
    rowsIndex: { dimensions },
    sparse: [],
  };
  return { dataframe };
}

/**
 * A wire dataframe as a table: its rows' index columns, then a column for each array of a type
 * it reads, named by the columns' dimensions.
 */
export function fromWireDataFrame(dataframe: DataFrameJson): VariableValue {
  const table: TableType = [];
  // Columns labelled by any type, such as a pivot's years, or by their positions alone, such as
  // pd.DataFrame([1, 2, 3])'s column 0, or by several levels
  const names = columnNames(
    dataframe.colsIndex?.dimensions,
    (dataframe.arrays || []).length
  );
  // a dataframe with 1 index column where the values are null is a dataframe without an index column
  // so we only add the index column(s) if this is not the case
  if (
    !(
      dataframe.rowsIndex?.dimensions?.length === 1 &&
      dataframe.rowsIndex?.dimensions[0]?.values == null
    )
  ) {
    table.push(...fromDimensions(dataframe.rowsIndex?.dimensions || [], true));
  }

  (dataframe.arrays || []).forEach((a, i) => {
    const columnName = names[i]!;
    if (a.bools != undefined) {
      table.push({
        name: columnName,
        type: 'bool',
        values: unmask(a, a.bools.items!),
      });
    } else if (floatsOf(a) != undefined) {
      table.push({
        name: columnName,
        type: 'float',
        values: unmask(a, floatItems(floatsOf(a)!)!),
      });
    } else if (a.ints != undefined) {
      table.push({
        name: columnName,
        type: 'int',
        values: unmask(
          a,
          a.ints.items!.map((i) => parseInt(i))
        ),
      });
    } else if (a.strings != undefined) {
      table.push({
        name: columnName,
        type: 'str',
        values: unmask(a, a.strings.items!),
      });
    } else if (a.timestamps != undefined) {
      table.push({
        name: columnName,
        type: 'date',
        values: unmask(
          a,
          a.timestamps.items!.map(timestampToNumber).map((n) => new Date(n))
        ),
      });
    } else if (a.bytes != undefined) {
      table.push({
        name: columnName,
        type: 'bytes',
        values: unmask(a, (a.bytes.items ?? []).map(fromWireFile)),
      });
    }
  });

  return {
    container: 'dataframe',
    type: 'unknown',
    value: table,
  };
}
