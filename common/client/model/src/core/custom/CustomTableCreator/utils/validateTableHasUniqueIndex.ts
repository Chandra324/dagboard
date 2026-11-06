import { t } from '../../../i18n/locale.ts';
import type { TableType } from '../../../../dashboards/types/LatestWidgetConfig.ts';

/** The most rows the duplicate-index message names. */
const MAX_ROWS_SHOWN = 3;

export function validateTableHasUniqueIndex(
  table: TableType
): string | undefined {
  const indexCols = table.filter((col) => col.isIndex);
  if (indexCols.length === 0) {
    // no index columns / nothing to validate
    return undefined;
  }

  // assume all columns have the same length
  const rowCount = indexCols[0]!.values.length;
  const seen = new Map<string, number[]>();

  if (rowCount === 0) {
    // no rows / nothing to validate
    return undefined;
  }

  // build a combined key per row ex: "['2023-10-01', 'AAPL']"
  for (let i = 0; i < rowCount; i++) {
    const key = JSON.stringify(
      indexCols.map((col) => {
        const v = col.values[i];
        // if it's a Date, stringify to ISO; else let JSON.stringify handle it
        return v instanceof Date ? v.toISOString() : v;
      })
    );

    const rows = seen.get(key) ?? [];
    rows.push(i);
    seen.set(key, rows);
  }

  // collect any keys that occurred more than once
  const dupRows = Array.from(seen.values())
    .filter((rs) => rs.length > 1)
    .flat();

  if (dupRows.length > 0) {
    // 1-based row numbers for UX, in order
    const humanRows = [...new Set(dupRows)].map((r) => r + 1).sort((a, b) => a - b);

    // name at most a few whole rows, for readability
    return humanRows.length > MAX_ROWS_SHOWN
      ? t('Duplicate index values found in rows: {rows}... ({count} total duplicates).', {
          rows: humanRows.slice(0, MAX_ROWS_SHOWN).join(', '),
          count: dupRows.length,
        })
      : t('Duplicate index values found in rows: {rows}.', { rows: humanRows.join(', ') });
  }

  return undefined;
}
