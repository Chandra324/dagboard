import type { TableType } from '../../../../dashboards/types/LatestWidgetConfig.ts';
import { validateTableHasUniqueIndex } from './validateTableHasUniqueIndex.ts';
import { validateTableIsNotSparse } from './validateTableIsNotSparse.ts';

/**
 * Validates the given table for any issues.
 * @param table The table to validate.
 * @returns An error  message (string) if the table is invalid, otherwise undefined.
 */
export const tableIsValid = (table: TableType): string | undefined => {
  return validateTableHasUniqueIndex(table) || validateTableIsNotSparse(table);
};
