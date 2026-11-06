import { createStyles } from '@mantine/emotion';

import { tableSurface } from '../../table-surface.ts';

/** The table's look: its stripes, its sticky header, and its hovered and selected cells */
export const useTableStyles = createStyles((theme, _, u) => {
  // The surface the table widgets share
  const dark = tableSurface(theme, 'dark');
  const light = tableSurface(theme, 'light');
  return {
    table: {
      width: 'max-content',
      minWidth: '100%',
      borderCollapse: 'collapse',
      // The cell the keyboard is on, in the text's colour, which shows on a selected cell too
      '& td:focus-visible, & th:focus-visible': {
        outline: '2px solid var(--mantine-color-text)',
        outlineOffset: '-2px',
      },
      '& tbody': {
        [u.dark]: {
          backgroundColor: dark.row,
        },
        [u.light]: {
          backgroundColor: light.row,
        },
        '> tr:nth-of-type(even)': {
          [u.dark]: {
            backgroundColor: dark.stripedRow,
          },
          [u.light]: {
            backgroundColor: light.stripedRow,
          },
        },
        td: {
          border: '0px solid rgba(0,0,0,0)',
        },
      },
    },

    header: {
      position: 'sticky',
      top: 0,
      transition: 'box-shadow 150ms ease',
      [u.dark]: {
        backgroundColor: dark.header,
      },
      [u.light]: {
        backgroundColor: light.header,
      },

      '&::after': {
        content: '""',
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        borderBottom: `1px solid ${light.border}`,
      },
    },
    indexRow: {
      [u.dark]: {
        backgroundColor: theme.colors.dark[7],
      },
      [u.light]: {
        backgroundColor: theme.colors.gray[2],
      },
    },

    scrolled: {
      boxShadow: theme.shadows.sm,
    },

    hoveredCell: {
      cursor: 'pointer',
      [u.dark]: {
        backgroundColor: dark.hoveredRow + '!important',
        color: '#fff',
      },
      [u.light]: {
        backgroundColor: light.hoveredRow + '!important',
        color: '#000',
      },
    },

    hoveredTitle: {
      cursor: 'pointer',
      [u.dark]: {
        backgroundColor: theme.colors.dark[3] + '!important',
        color: '#fff!important',
      },
      [u.light]: {
        backgroundColor: theme.colors.gray[3] + '!important',
        color: '#000!important',
      },
    },

    selectedCell: {
      [u.dark]: {
        backgroundColor: theme.colors[theme.primaryColor]![9] + ' !important',
      },
      [u.light]: {
        backgroundColor: theme.colors[theme.primaryColor]![5] + ' !important',
      },
    },
    selectedColumnCell: {
      [u.dark]: {
        backgroundColor: theme.colors[theme.primaryColor]![9] + ' !important',
      },
      [u.light]: {
        backgroundColor: theme.colors[theme.primaryColor]![5] + ' !important',
      },
    },
    selectedRowCell: {
      [u.dark]: {
        backgroundColor: theme.colors[theme.primaryColor]![9] + ' !important',
      },
      [u.light]: {
        backgroundColor: theme.colors[theme.primaryColor]![5] + ' !important',
      },
    },
  };
});

/** The class names of the table's styles */
export type TableClasses = ReturnType<typeof useTableStyles>['classes'];

/** Joins class names, as the table's styles do */
export type TableCx = ReturnType<typeof useTableStyles>['cx'];
