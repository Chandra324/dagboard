// dagboard.ai's wordmark for the branded loader: the paths of public/logo-light.svg and
// logo-dark.svg, with their ink and teal, and the theme's amber (appearance.json's chart colours)
// for a node that runs. Its square symbol is a linked "d.": the d's bowl and stem, the
// stem curving at its foot into an edge to a teal node, in the wordmark's units and stroke. The
// loader draws it in a narrow box, the rail starts with it, and build/brand-icons.ts draws the app
// icons and favicons from it. Its own module, with no import of the app's, since
// vite/brand-splash.ts reads it at build time.
import type { BrandMark, BrandSymbol } from '@microquant/ui-kit/core/common/common-loaders/brand-loader.ts';

export const APP_SYMBOL: BrandSymbol = {
  width: 41.5,
  height: 41.5,
  paths: [
    // The d: a bowl of r 10 and the stem from the ascender, curving (r 8) into the edge
    { d: 'M3 26.5a10 10 0 1 0 20 0a10 10 0 1 0 -20 0M23 2.5V28.5a8 8 0 0 0 8 8' },
    // The node, a disc of r 5: a circle of r 2.5 in the 5-unit stroke
    { d: 'M33.5 36.5a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0', accent: true },
  ],
};

export const APP_MARK: BrandMark = {
  name: 'dagboard.ai',
  width: 281,
  height: 56,
  strokeWidth: 5,
  paths: [
    { d: 'M3.5 30a10 10 0 1 0 20 0a10 10 0 1 0 -20 0M23.5 6V40' },
    { d: 'M34 30a10 10 0 1 0 20 0a10 10 0 1 0 -20 0M54 20V40' },
    { d: 'M64.5 30a10 10 0 1 0 20 0a10 10 0 1 0 -20 0M84.5 20V43a10 10 0 0 1 -16 9' },
    { d: 'M95 6V40M95 30a10 10 0 1 0 20 0a10 10 0 1 0 -20 0' },
    { d: 'M125.5 30a10 10 0 1 0 20 0a10 10 0 1 0 -20 0' },
    { d: 'M156 30a10 10 0 1 0 20 0a10 10 0 1 0 -20 0M176 20V40' },
    { d: 'M186.5 20V40M186.5 31a11 11 0 0 1 11 -11' },
    { d: 'M206 30a10 10 0 1 0 20 0a10 10 0 1 0 -20 0M226 6V40' },
    { d: 'M236.5 40h0', accent: true },
    { d: 'M247 30a10 10 0 1 0 20 0a10 10 0 1 0 -20 0M267 20V40', accent: true },
    { d: 'M277.5 20V40M277.5 11h0', accent: true },
  ],
  colors: {
    // The page's body in each scheme, as index.html's first paint and Mantine's body have it, behind the logos' colours
    light: { background: '#ffffff', ink: '#1d2b36', accent: '#2f8f94', run: '#d9822b', idle: '#cbd6d9' },
    dark: { background: '#1a2328', ink: '#e8edf1', accent: '#6ac4c9', run: '#e5a04a', idle: '#2e3e46' },
  },
  symbol: APP_SYMBOL,
};
