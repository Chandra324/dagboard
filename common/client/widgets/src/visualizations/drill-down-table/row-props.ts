import type { TableType } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import type { MRT_Row } from 'mantine-react-table-open';

import type { TableVizWidgetProps } from './config.ts';
import type { DrillDownRow } from './rows.ts';
import {
  clearedSelection,
  groupSelection,
  isRowSelected,
  rowSelection,
  type SelectionMode,
} from './selection.ts';
import type { DrillDownStyles } from './styles.ts';

/**
 * The index of a group's first data row, whose values a group's row has above and at its level: a
 * group row's own index is its place among its siblings, and its leaf rows start with its own
 * groups when it has some.
 */
function firstDataRow(row: MRT_Row<DrillDownRow>): number {
  return (
    row.getLeafRows().find((leaf) => !leaf.getIsGrouped())?.index ?? row.index
  );
}

/**
 * The props of the table's body rows: a selected row's class, and a click that selects the row,
 * or clears the selection when the row is selected.
 */
export function selectableRowProps({
  unfilteredTable,
  outputs,
  selectionMode,
  drawnGrouping,
  onWidgetUpdate,
  styles: { classes, cx },
}: {
  unfilteredTable: TableType;
  outputs: TableVizWidgetProps['outputs'];
  selectionMode: SelectionMode;
  drawnGrouping: readonly string[];
  onWidgetUpdate: TableVizWidgetProps['onWidgetUpdate'];
  styles: DrillDownStyles;
}) {
  return ({ row }: { row: MRT_Row<DrillDownRow> }) => {
    const selected = isRowSelected(row, selectionMode, outputs, drawnGrouping);
    return {
      onClick: () => {
        if (selected) {
          onWidgetUpdate?.(clearedSelection(outputs));
        } else if (row.groupingColumnId) {
          onWidgetUpdate?.({
            ...outputs,
            'Selected Coordinates': [],
            'Selected Values': groupSelection(
              unfilteredTable,
              drawnGrouping,
              row.groupingColumnId,
              firstDataRow(row),
              selectionMode
            ),
          });
        } else {
          const { values, coordinates } = rowSelection(
            unfilteredTable,
            row.index,
            selectionMode
          );
          onWidgetUpdate?.({
            ...outputs,
            'Selected Coordinates': coordinates,
            'Selected Values': values,
          });
        }
      },
      className: cx(selected ? classes.selectedRowCell : undefined),
    };
  };
}
