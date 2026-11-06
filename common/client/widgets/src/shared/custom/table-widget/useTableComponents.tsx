import { forwardRef, useMemo, type HTMLAttributes } from 'react';
import { Table as MantineTable } from '@mantine/core';
import type { TableComponents } from 'react-virtuoso';

import type { TableClasses } from './table-styles.ts';

interface TableComponentsOptions {
  classes: TableClasses;
  rowCount: number;
  /** The columns on screen */
  columnCount: number;
  /** Whether a click selects more than one cell, or undefined when the table selects nothing */
  multiselectable: boolean | undefined;
}

/**
 * The elements the virtual table draws in, Mantine's, with the grid's roles: its size, whether it
 * selects more than one cell, and each row's place in it
 */
export function useTableComponents({
  classes,
  rowCount,
  columnCount,
  multiselectable,
}: TableComponentsOptions): TableComponents {
  return useMemo(
    () => ({
      Table: (props) => (
        <MantineTable
          {...props}
          className={classes.table}
          role="grid"
          aria-rowcount={rowCount + 1}
          aria-colcount={columnCount}
          aria-multiselectable={multiselectable}
        />
      ),
      TableHead: forwardRef<HTMLTableSectionElement>((props, ref) => (
        <MantineTable.Thead {...props} ref={ref} className={classes.header} />
      )),
      TableRow: forwardRef<
        HTMLTableRowElement,
        HTMLAttributes<HTMLTableRowElement>
      >((props, ref) => (
        <MantineTable.Tr
          {...props}
          ref={ref}
          // Below the header, which is the grid's first row
          aria-rowindex={
            Number((props as { 'data-index'?: number })['data-index']) + 2
          }
        />
      )),
      TableBody: forwardRef<HTMLTableSectionElement>((props, ref) => (
        <MantineTable.Tbody {...props} ref={ref} />
      )),
    }),
    [classes.header, classes.table, rowCount, columnCount, multiselectable]
  );
}
