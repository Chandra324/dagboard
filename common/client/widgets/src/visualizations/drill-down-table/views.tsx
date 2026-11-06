import { Fragment, type ReactNode } from 'react';
import { Badge, Flex, Tooltip } from '@mantine/core';
import type { TableType } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import {
  MRT_ExpandButton,
  type MRT_Row,
  type MRT_TableInstance,
} from 'mantine-react-table-open';

import { groupText } from './print-rows.ts';
import type { DrillDownRow } from './rows.ts';

/** The columns the table groups by, as mantine-react-table's bar names them, without its ×. */
export function GroupedByBar<TData extends Record<string, unknown>>({
  table,
}: {
  table: MRT_TableInstance<TData>;
}) {
  const { grouping } = table.getState();
  const { localization } = table.options;
  if (grouping.length === 0) {
    return null;
  }
  return (
    <Flex px="md" py={8} align="center" wrap="wrap">
      {localization.groupedBy}
      {grouping.map((columnId, index) => (
        <Fragment key={columnId}>
          {index > 0 ? localization.thenBy : ''}
          <Badge variant="filled" ml="1ch">
            {String(table.getColumn(columnId).columnDef.header)}
          </Badge>
        </Fragment>
      ))}
    </Flex>
  );
}

/**
 * The expand column's cell: the row's expand button, and for a group's row its value, as the
 * report prints it, a date as its day, where the table's own would show its key, with its column's
 * name on hover and its count.
 */
export function expandCell(
  row: MRT_Row<DrillDownRow>,
  mrtTable: MRT_TableInstance<DrillDownRow>,
  table: TableType,
  columnFormats: Record<string, string>
): ReactNode {
  return (
    <Flex align="center" gap="0.25rem">
      <MRT_ExpandButton row={row} table={mrtTable} />
      {row.groupingColumnId && (
        <>
          <Tooltip
            label={mrtTable.getColumn(row.groupingColumnId).columnDef.header}
            openDelay={1000}
            position="right"
          >
            <span>{groupText(row, table, columnFormats)}</span>
          </Tooltip>
          {!!row.subRows?.length && <span>({row.subRows.length})</span>}
        </>
      )}
    </Flex>
  );
}
