import type {
  ScalarType,
  TableType,
} from '@microquant/model/dashboards/types/LatestWidgetConfig';
import chroma, { type Color } from 'chroma-js';

import { getHeatmapColor } from './colors-util.ts';

// valid numeric column types
const numericTypes = new Set<ScalarType>(['int', 'float']);

export interface HeatmapColSpec {
  targetCol: string;
  valueCol: string;
}

export interface HeatmapIndexSpec {
  tIdx: number;
  vIdx: number;
}

/**
 * Normalize raw strings into target/value column name pairs, including wildcard '*'. An entry
 * that is a column's whole name names that column, even with a colon in it, such as `09:30`;
 * otherwise `target:value` colors the target column by the value column.
 */
export function parseHeatmapSpecs(
  raw: string[] | readonly string[] = [],
  table: TableType
): HeatmapColSpec[] {
  // wildcard case: every non-index numeric column
  if (raw.includes('*')) {
    return table
      .filter((col) => !col.isIndex && numericTypes.has(col.type))
      .map((col) => ({ targetCol: col.name, valueCol: col.name }));
  }

  const names = new Set(table.map((col) => col.name));
  const map = new Map<string, string>();
  raw.forEach((entry) => {
    // eslint-disable-next-line prefer-const
    let [t, s] = names.has(entry)
      ? [entry, entry]
      : (entry.split(':') as [string, string | undefined]);

    if (s === undefined) s = t;

    if (map.has(t)) {
      console.warn(`Heatmap setting for “${t}” is overridden by “${entry}”.`);
    }

    map.set(t, s);
  });

  return Array.from(map.entries()).map(([targetCol, valueCol]) => ({
    targetCol,
    valueCol,
  }));
}

/**
 * Resolve column name specs to table indices, allowing numeric indices in strings
 */
export function resolveHeatmapSpecs(
  specs: HeatmapColSpec[],
  table: TableType
): HeatmapIndexSpec[] {
  return specs
    .map(({ targetCol, valueCol }) => {
      let tIdx = table.findIndex((c) => c.name === targetCol);
      if (tIdx === -1) {
        const n = parseInt(targetCol, 10);
        if (!isNaN(n) && n >= 0 && n < table.length) tIdx = n;
      }

      let vIdx = table.findIndex((c) => c.name === valueCol);
      if (vIdx === -1) {
        const n = parseInt(valueCol, 10);
        if (!isNaN(n) && n >= 0 && n < table.length) vIdx = n;
      }

      if (tIdx === -1 || vIdx === -1) {
        console.warn(
          `Heatmap: cannot resolve “${targetCol}:${valueCol}”, skipping.`
        );
        return null;
      }
      const col = table[vIdx]!;
      if (!numericTypes.has(col.type)) {
        console.warn(
          `Heatmap: skipping “${targetCol}” because source “${valueCol}” is not numeric.`
        );
        return null;
      }
      return { tIdx, vIdx };
    })
    .filter((x): x is HeatmapIndexSpec => x !== null);
}

/**
 * Compute a map of target-column-index → array of Colors for each row.
 */
export function computeHeatmapColorsByIndex(
  specs: HeatmapIndexSpec[],
  table: TableType,
  lowMidHigh: string[],
  tableWide: boolean
): Record<number, (Color | undefined)[]> {
  const map: Record<number, (Color | undefined)[]> = {};

  if (tableWide) {
    // flatten all source values
    const allValues = specs.flatMap(
      ({ vIdx }) => table[vIdx]!.values as (number | null)[]
    );
    const allColors = getHeatmapColor(allValues, lowMidHigh);
    let offset = 0;
    specs.forEach(({ tIdx, vIdx }) => {
      const len = table[vIdx]!.values.length;
      map[tIdx] = allColors.slice(offset, offset + len);
      offset += len;
    });
  } else {
    specs.forEach(({ tIdx, vIdx }) => {
      map[tIdx] = getHeatmapColor(
        table[vIdx]!.values as (number | null)[],
        lowMidHigh
      );
    });
  }

  return map;
}

/** A heatmap cell label's sizes, in pixels: the usual one, and the smaller one of small cells. */
export const CELL_LABEL_SIZES = [12, 10] as const;

/** The room a cell keeps around its label, in pixels, on each side. */
const CELL_LABEL_INSET = 4;

/** The width of the contour around a white cell label, in pixels outside its letters. */
export const CELL_LABEL_CONTOUR = 1;

/**
 * A heatmap cell label's font, in both libraries: the app's, at weight 500 rather than
 * bold, with tabular figures, so that values of the same length are as wide.
 */
export function cellLabelFont(fontFamily: string) {
  return {
    fontFamily,
    fontWeight: 500,
    fontVariantNumeric: 'tabular-nums',
  } as const;
}

/**
 * The size of a heatmap's cell labels, in pixels, from its cells' size and its widest label's width
 * at the usual size, so that every label has the same: the usual size where they fit with room
 * around them, the smaller one where only that fits, and none where neither does, in cells under
 * 18 pixels tall or narrower than a value, so that the labels hide and the tooltip carries the
 * values.
 */
export function cellLabelSize(
  cell: { width: number; height: number },
  widest: number
): number | undefined {
  const [usual] = CELL_LABEL_SIZES;
  return CELL_LABEL_SIZES.find(
    (size) =>
      size + 2 * CELL_LABEL_INSET <= cell.height &&
      (widest * size) / usual + 2 * CELL_LABEL_INSET <= cell.width
  );
}

/**
 * A cell label's colors on the cell's `fill`: the scheme's dark text or white, whichever
 * stands out more on it by their contrast ratios. Dark text has no outline. White has a thin
 * contour of the cell's own color darkened, not black, which keeps it crisp on mid-tone cells
 * without a halo.
 */
export function cellLabelColors(
  fill: string,
  { text, background }: { text: string; background: string }
): { color: string; contour?: string } {
  // The scheme's text and background, one dark and one white, in either scheme
  const [dark, light] = [text, background].sort(
    (a, b) => chroma(a).luminance() - chroma(b).luminance()
  ) as [string, string];
  if (!chroma.valid(fill)) return { color: text };
  return chroma.contrast(fill, light) >= chroma.contrast(fill, dark)
    ? { color: light, contour: chroma.mix(fill, dark, 0.5).hex() }
    : { color: dark };
}
