import type { IconifyIcon } from '@iconify/react';
import { DEFAULT_THEME, type MantineColorsTuple } from '@mantine/core';
import chroma from 'chroma-js';

export const COMMON_DEBOUNCE = 600;
export const NEW_PAGE_ID = '_new';

// ** CSS VARIABLES ** //
export const cv = {
  primary: 'var(--mantine-primary-color-filled)',
  default: 'var(--mantine-color-default)',
  error: 'var(--mantine-color-error)',
  border: 'var(--mantine-color-default-border)',
  mainContentHeight:
    'calc(100svh - var(--app-shell-header-offset, 0rem) - var(--app-shell-footer-offset, 0rem))',
};

// ** ICONS ** //
export const SEARCH_ICON = 'tabler:search';
export const RESET_ICON = 'tabler:recycle';
export const DELETE_ICON = 'tabler:trash';
export const REMOVE_ICON = 'tabler:x';
export const ADD_ICON = 'tabler:plus';
export const ALERT_ICON = 'tabler:exclamation-circle';
export const CANCEL_ICON = 'tabler:cancel';
export const BACKEND_RESPONSE_WARNING = 'tabler-database-exclamation';
export const EDIT_ICON = 'tabler:edit';
export const READ_ICON = 'tabler:notebook';
export const WRITE_ICON = 'tabler:pencil';
export const EXECUTE_ICON = 'tabler:player-play';
// The assistant's: a robot head with an antenna, in the line style of Tabler's icons, since Tabler's robot-face read as a calendar at a header's size. An icon
// object, which Iconify draws without looking it up.
export const ASSISTANT_ICON: IconifyIcon = {
  body: '<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 2.5a1 1 0 1 0 2 0a1 1 0 1 0 -2 0M12 3.5v2.5M5 9a3 3 0 0 1 3 -3h8a3 3 0 0 1 3 3v6a3 3 0 0 1 -3 3h-8a3 3 0 0 1 -3 -3zM3 11v3M21 11v3M9.5 11v1.5M14.5 11v1.5M10 15.5h4"/>',
  width: 24,
  height: 24,
};
export const MENU_ICON = 'tabler:menu-2';
export const INFO_ICON = 'tabler:info-circle';

// Each kind's brick, a tile with its glyph inside, in its kind's colour: an Input Brick's
// sliders, a Logic Brick's ƒ, a Link Brick's chain link, as a Logic Brick that is an API or
// data client, and a Viz Brick's eye; and a brick of any kind, the tile alone in the text
// colour. microQuant's own icons, in core/icons/
export const BRICK_ICON = 'mq:brick';
export const DAGBOARD_INPUT_ICON = 'mq:input-brick';
export const DAGBOARD_FUNCTION_ICON = 'mq:logic-brick';
export const LINK_BRICK_ICON = 'mq:link-brick';
export const DAGBOARD_VIZ_ICON = 'mq:viz-brick';

// ** ////////////////////////////////////// ** //

// DATE(TIME) Constants
export const DT_WITH_MONTH_ABBR = 'MMM DD YYYY, HH:mm:ss';

export const DEFAULT_PRIMARY_COLOR = '#6aabaf';
// Mantine Color Palette
const { dark: DARK_HEX, ...MANTINE_COLORS_HEX } = DEFAULT_THEME.colors;
export const ADDITIONAL_COLORS: Record<string, MantineColorsTuple> = {
  customPrimary: [
    '#e6fbfb',
    '#dbeff1',
    '#bcdbde',
    '#9ac7c9',
    '#7db6b9',
    '#6aabaf',
    '#5ea6aa',
    '#4c9194',
    '#3e8185',
    '#287174',
  ],
};

export const COLOR_HEX: Record<string, MantineColorsTuple> = {
  ...MANTINE_COLORS_HEX,
  ...ADDITIONAL_COLORS,
};
export const DARK_HSL = DARK_HEX.map((hex) =>
  chroma(hex).hsl()
) as unknown as ColorSegmentsTuple;

type ColorSegmentsTuple = readonly [
  [number, number, number],
  [number, number, number],
  [number, number, number],
  [number, number, number],
  [number, number, number],
  [number, number, number],
  [number, number, number],
  [number, number, number],
  [number, number, number],
  [number, number, number],
  ...[number, number, number][],
];

const COLOR_RGB = Object.entries(COLOR_HEX).reduce(
  (m: Record<string, ColorSegmentsTuple>, [color, shades]) => {
    m[color] = shades.map((hex) =>
      chroma(hex).rgb()
    ) as unknown as ColorSegmentsTuple;
    return m;
  },
  {}
);
const COLOR_HSL = Object.entries(COLOR_HEX).reduce(
  (m: Record<string, ColorSegmentsTuple>, [color, shades]) => {
    m[color] = shades.map((hex) =>
      chroma(hex).hsl()
    ) as unknown as ColorSegmentsTuple;
    return m;
  },
  {}
);

export const MATRIX_RGB: [number, number, number][][] = Object.values(
  COLOR_RGB
).map((shades) => Object.values(shades));
export const MATRIX_HSL: [number, number, number][][] = Object.values(
  COLOR_HSL
).map((shades) => Object.values(shades));
