import type { CSSProperties } from 'react';

/**
 * How a tab or a panel shows that a widget dragged over it lands there: a tint of the primary
 * color with a dashed outline in the links' teal, which reads on the page and on a card in both
 * color schemes, where a shade of black is all but invisible on the dark ones.
 */
export const DROP_TARGET: CSSProperties = {
  backgroundColor: 'var(--mantine-primary-color-light)',
  outline: '2px dashed var(--mantine-color-anchor)',
  outlineOffset: -2,
};
