import type { IconifyJSON } from '@iconify/react';

// The bricks' icons, one for each kind: a rounded tile with one low, wide notch on top and
// the kind's glyph inside, as the maintainer picked, each in its kind's colour; and the tile alone, a
// brick of any kind, in the text colour, as the sidebar's Bricks group has it. They're the
// `mq` set, which the kinds' icons in utils/constants.ts name and which Iconify's API doesn't have: each
// edition adds it to its icon store at start, beside its subset, so neither fetches them.
//
// Each is one path on the 24 grid, stroked 2 units wide with round caps and joins. The tile is
// 19 × 16 with corners of 4, from (2.5, 5.5), and its notch is 5 wide and 1.5 high. The glyph, about
// 10 units tall, is centred at (12, 13.5):
// - Input: two sliders, their knobs apart;
// - Logic: an ƒ, its slanted stem hooked at each end, and its bar;
// - Link: tabler:link's chain link at 62.5 %;
// - Viz: an eye, tabler:eye's lens at 72 % and a solid pupil.

export type BrickIconKind = 'input' | 'logic' | 'link' | 'viz';

const TILE =
  'M2.5 9.5A4 4 0 0 1 6.5 5.5L8 5.5A1.5 1.5 0 0 1 9.5 4L14.5 4A1.5 1.5 0 0 1 16 5.5L17.5 5.5A4 4 0 0 1 21.5 9.5L21.5 17.5A4 4 0 0 1 17.5 21.5L6.5 21.5A4 4 0 0 1 2.5 17.5Z';

/** A kind's colour, as the theme sets it in BRICK_COLORS, else the text colour. */
const colorOf = (kind: BrickIconKind) => `var(--mq-${kind}-brick-color, currentColor)`;

const path = (color: string, d: string) =>
  `<path fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" style="stroke:${color}" d="${d}"/>`;

const stroked = (kind: BrickIconKind, glyph: string, extra = '') => ({ body: `${path(colorOf(kind), `${TILE}${glyph}`)}${extra}` });

/**
 * microQuant's own icons, as an Iconify set: `mq:brick`, and `mq:input-brick`, `mq:logic-brick`,
 * `mq:link-brick` and `mq:viz-brick`.
 */
export const MQ_ICONS = {
  prefix: 'mq',
  icons: {
    brick: { body: path('currentColor', TILE) },
    'input-brick': stroked(
      'input',
      'M6 10.5L12.5 10.5M12.5 10.5A2 2 0 1 0 16.5 10.5A2 2 0 1 0 12.5 10.5M16.5 10.5L18 10.5M6 16.5L7.5 16.5M7.5 16.5A2 2 0 1 0 11.5 16.5A2 2 0 1 0 7.5 16.5M11.5 16.5L18 16.5',
    ),
    'logic-brick': stroked(
      'logic',
      'M8.3 17.4C8.7 18.1 9.25 18.5 9.9 18.5C10.8 18.5 11 17.8 11.2 16.8L12.8 10.2C13 9.2 13.2 8.5 14.1 8.5C14.75 8.5 15.3 8.9 15.7 9.6M9.9 12.9L14.5 12.9',
    ),
    'link-brick': stroked(
      'link',
      'M10.13 15.38L13.88 11.63M11.38 9.75L11.66 9.41A3.13 3.13 0 0 1 16.08 13.84L15.75 14.13M12.63 17.25L12.38 17.58A3.17 3.17 0 0 1 7.92 17.58A3.11 3.11 0 0 1 7.92 13.16L8.25 12.88',
    ),
    'viz-brick': stroked(
      'viz',
      'M18.48 13.5C16.75 16.38 14.59 17.82 12 17.82C9.41 17.82 7.25 16.38 5.52 13.5C7.25 10.62 9.41 9.18 12 9.18C14.59 9.18 16.75 10.62 18.48 13.5Z',
      `<circle cx="12" cy="13.5" r="1.75" style="fill:${colorOf('viz')}"/>`,
    ),
  },
  width: 24,
  height: 24,
} satisfies IconifyJSON;

/**
 * The kinds' colours, which the theme sets in each scheme: the compact graph's, Input's
 * orange, Logic's green and Viz's blue, and Link's own violet. A filled control sets them
 * back to its text colour (core/styles/globals.css in ui-core).
 */
export const BRICK_COLORS = {
  light: {
    '--mq-input-brick-color': 'var(--mantine-color-orange-7)',
    '--mq-logic-brick-color': 'var(--mantine-color-green-8)',
    '--mq-link-brick-color': 'var(--mantine-color-violet-7)',
    '--mq-viz-brick-color': 'var(--mantine-color-blue-7)',
  },
  dark: {
    '--mq-input-brick-color': 'var(--mantine-color-orange-4)',
    '--mq-logic-brick-color': 'var(--mantine-color-green-4)',
    '--mq-link-brick-color': 'var(--mantine-color-violet-3)',
    '--mq-viz-brick-color': 'var(--mantine-color-blue-3)',
  },
} satisfies Record<'light' | 'dark', Record<`--mq-${BrickIconKind}-brick-color`, string>>;
