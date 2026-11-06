// The Table Creator's columns: the data types a column may hold, the table's own columns around
// the user's, and the name a new column gets
import { t } from '@microquant/model/core/i18n/locale';
import type { ScalarType } from '@microquant/model/dashboards/types/LatestWidgetConfig';

import type { ColumnState } from './table-types.ts';

type DataConfigType = {
  [K in ScalarType]?: {
    name: string;
    icon: string;
    /** What Clear Row Data leaves in a cell of this type */
    inputDefaultValue?: '' | null | false;
  };
};

/** The data types a column may hold, in the order its menu lists them */
export const TABLE_DATA_TYPE_CONFIG: DataConfigType = {
  int: {
    get name() {
      return t('Integer');
    },
    icon: 'tabler:number',
    inputDefaultValue: '',
  },
  float: {
    get name() {
      return t('Float');
    },
    icon: 'tabler:decimal',
    inputDefaultValue: '',
  },
  bool: {
    get name() {
      return t('Boolean');
    },
    icon: 'tabler:check',
    inputDefaultValue: false,
  },
  str: {
    get name() {
      return t('String');
    },
    icon: 'tabler:text-size',
    inputDefaultValue: '',
  },
  datetime: {
    get name() {
      return t('Date / Time');
    },
    icon: 'tabler:calendar-time',
    inputDefaultValue: null,
  },
  date: {
    get name() {
      return t('Date');
    },
    icon: 'tabler:calendar',
    inputDefaultValue: null,
  },
} as const;

/** The table's own columns before the user's: the rows' drag handles */
export const FIRST_INTERNAL_COLUMN_IDS = ['mrt-row-drag'];

/** The table's own columns after the user's: the rows' action menus */
export const LAST_INTERNAL_COLUMN_IDS = ['mrt-row-actions'];

export const INTERNAL_COLUMN_IDS = [
  ...FIRST_INTERNAL_COLUMN_IDS,
  ...LAST_INTERNAL_COLUMN_IDS,
];

/**
 * The name, and id, of a column Add Column makes: the first `New Col N`, counting up from the
 * column count, that no column has as its name or its id, since a deleted column leaves the count
 * on a name another column has.
 */
export function newColumnName(columns: Pick<ColumnState, 'name' | 'id'>[]) {
  const taken = new Set(columns.flatMap((col) => [col.name, col.id]));
  for (let n = columns.length + 1; ; n++) {
    const name = `New Col ${n}`;
    if (!taken.has(name)) return name;
  }
}
