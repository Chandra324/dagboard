// What the charts that need specific columns say when a table doesn't fit them: the
// Sunburst Chart, the Tree Map and the Pie Chart group a table by its index columns and size each
// group by its value column, the one their Value Column Name setting names. A table without them
// gets a few sentences that say what the chart needs, what the table has, and how to get there,
// rather than a bare "not found".
import { t } from '@microquant/model/core/i18n/locale';
import type {
  ScalarType,
  TableType,
} from '@microquant/model/dashboards/types/LatestWidgetConfig';

/** A chart that needs index columns and a value column. */
export type ColumnsChart = 'sunburst' | 'treemap' | 'pie';

const NUMBER_TYPES = new Set<ScalarType>([
  'int',
  'float',
  'intSlider',
  'floatSlider',
]);

/** What `chart` needs, in a sentence. */
function needs(chart: ColumnsChart): string {
  switch (chart) {
    case 'sunburst':
      return t(
        'A sunburst needs one to three index columns for its rings, and a number column for their size.'
      );
    case 'treemap':
      return t(
        'A tree map needs one to three index columns for its levels, and a number column for the size of their tiles.'
      );
    case 'pie':
      return t(
        'A pie chart needs an index column for its slices, and a number column for their size.'
      );
  }
}

/**
 * What `chart` needs that `table` lacks, in a few sentences, or null when the table fits it: an
 * index column and the value column named `valueColName`. An empty table fits.
 */
export function chartFormatGuidance(
  chart: ColumnsChart,
  table: TableType,
  valueColName: string
): string | null {
  // An empty table, such as one before the first run, draws an empty chart
  if (table.length === 0) return null;
  const index = table.filter((col) => col.isIndex).map((col) => col.name);
  const data = table.filter((col) => !col.isIndex);
  const hasValue = data.some((col) => col.name === valueColName);
  if (index.length > 0 && hasValue) return null;

  const columns = data.map((col) => col.name).join(', ');
  const has =
    index.length === 0
      ? t('This table has {columns}, and no index.', { columns })
      : data.length === 0
        ? t('This table has only its index, {index}.', {
            index: index.join(', '),
          })
        : t('This table has {columns}, indexed by {index}.', {
            columns,
            index: index.join(', '),
          });

  const fixes: string[] = [];
  if (!hasValue) {
    const numbers = data
      .filter((col) => NUMBER_TYPES.has(col.type))
      .map((col) => col.name);
    fixes.push(
      numbers.length > 0
        ? t(
            'Set Value Column Name, now "{name}", to one of its number columns: {numbers}.',
            { name: valueColName, numbers: numbers.join(', ') }
          )
        : t(
            'Return a number column for the size, and name it in Value Column Name, now "{name}".',
            { name: valueColName }
          )
    );
  }
  if (index.length === 0) {
    fixes.push(t('Return a table indexed by the columns to group by.'));
  }
  return [needs(chart), has, ...fixes].join(' ');
}
