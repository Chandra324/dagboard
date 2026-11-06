import { createStyles } from '@mantine/emotion';

/** The class of a selected row's cells, in the theme's primary colour. */
export const useStyles = createStyles((theme, _, u) => {
  return {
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

/** The table's classes, with `cx` to join them. */
export type DrillDownStyles = ReturnType<typeof useStyles>;
