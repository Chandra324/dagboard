import { useMemo } from 'react';
import { t } from '@microquant/model/core/i18n/locale';
import type { MRT_Localization } from 'mantine-react-table-open';

import { useLocaleChoice } from './useT.ts';

// mantine-react-table puts the column's name in place of {column} itself
const COLUMN = { column: '{column}' };

/**
 * mantine-react-table's text in the chosen language: what the app's tables on it show, the
 * Drill Down Table's grouping bar, expand buttons and filters, and the Table Creator's handles and
 * menus. The rest, for features no table turns on, stays the table's English.
 */
function mrtLocalization(): Partial<MRT_Localization> {
  return {
    clearFilter: t('Clear filter'),
    collapse: t('Collapse'),
    collapseAll: t('Collapse all'),
    columnActions: t('Column actions'),
    expand: t('Expand'),
    expandAll: t('Expand all'),
    filterByColumn: t('Filter by {column}', COLUMN),
    groupedBy: `${t('Grouped by')} `,
    move: t('Move'),
    noRecordsToDisplay: t('No records to display'),
    noResultsFound: t('No results found'),
    resetColumnSize: t('Reset column size'),
    rowActions: t('Row actions'),
    showHideFilters: t('Show/Hide filters'),
    thenBy: `, ${t('then by')} `,
  };
}

/** `mrtLocalization`, again when the language changes, for a table's `localization`. */
export function useMrtLocalization(): Partial<MRT_Localization> {
  const { language } = useLocaleChoice();
  return useMemo(() => mrtLocalization(), [language]);
}
