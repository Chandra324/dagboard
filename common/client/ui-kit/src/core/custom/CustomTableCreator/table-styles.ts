// The Table Creator's styles that don't change with its state
import type { EmotionSx } from '@mantine/emotion';
import type { MRT_TableOptions } from 'mantine-react-table-open';

import type { TableDataState } from './table-types.ts';

/** A colored menu item's label, in the text color, as only its icon takes the item's color */
export const MENU_ITEM_LABEL_SX: EmotionSx = (theme, u) => {
  return {
    '& .mantine-Menu-itemLabel': {
      [u.dark]: {
        color: theme.colors.dark[0],
      },
      [u.light]: {
        color: theme.black,
      },
    },
  };
};

/** The cells keep their widths, and the dividers between the headers span them */
export const HEAD_CELL_SX: EmotionSx = {
  flex: '0 0 auto',
  '& .mantine-Divider-vertical': {
    height: '36px',
  },
  '& .mrt-table-head-cell-content-actions': {
    display: 'flex',
    alignItems: 'center',
  },
};

export const BODY_CELL_SX: EmotionSx = {
  flex: '0 0 auto',
};

/** The toolbar's buttons on its right */
export const TOP_TOOLBAR_SX: EmotionSx = {
  display: 'flex',
  justifyContent: 'flex-end',
};

/**
 * The rows' drag handles and action menus, in an editable table: no headers, and as narrow as
 * their buttons, with the action menus' column taking the rest of the row and its buttons on the
 * right
 */
export const EDITABLE_DISPLAY_COLUMNS: MRT_TableOptions<TableDataState>['displayColumnDefOptions'] =
  {
    'mrt-row-actions': {
      Header: () => null,
      size: 0,
      mantineTableHeadCellProps: {
        sx: {
          flex: '1 0 auto',
        },
      },
      mantineTableBodyCellProps: {
        sx: {
          '& button': {
            marginLeft: 'auto',
          },
        },
      },
    },
    'mrt-row-drag': {
      Header: () => null,
      size: 0,
      mantineTableBodyCellProps: {
        sx: {
          flex: '0 0 auto',
          '& button': {
            marginRight: 'auto',
          },
        },
      },
    },
  };
