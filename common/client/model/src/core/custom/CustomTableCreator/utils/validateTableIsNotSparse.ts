import { t } from '../../../i18n/locale.ts';
import type { TableType } from '../../../../dashboards/types/LatestWidgetConfig.ts';

export function validateTableIsNotSparse(table: TableType): string | undefined {
  if (table.length === 0) {
    return undefined;
  }

  const indexCols = table.filter((col) => col.isIndex);

  if (indexCols.length === 0) {
    // no index columns / nothing to validate
    return undefined;
  }

  const valueCols = table.filter((col) => !col.isIndex);

  const expectedRowCount = indexCols.reduce(
    (acc, col) =>
      acc *
      new Set(
        col.values.map((v) => {
          if (v instanceof Date) {
            return v.toISOString();
          }
          return v;
        })
      ).size,
    1
  );

  const actualRowCount = valueCols[0]?.values.length ?? 0;

  if (expectedRowCount !== actualRowCount) {
    return t(
      'Sparse tables are not currently supported. A table with index columns must contain rows for every combination of unique index values.'
    );
  }
}
