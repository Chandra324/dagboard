import { useMemo } from 'react';
import type { TableType } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import type { Color } from 'chroma-js';

import {
  computeHeatmapColorsByIndex,
  parseHeatmapSpecs,
  resolveHeatmapSpecs,
} from '../../utils/heatmap-utils.ts';

/** The heatmap colour of each cell, by the column's index and then the row's */
export type HeatmapColors = Record<number, (Color | undefined)[]>;

/**
 * The heatmap columns' colours: each column's own scale, or one scale over them all when it's
 * table-wide, from the low values' colour to the high ones'
 */
export function useHeatmapColors(
  table: TableType,
  heatmapColumns: string[],
  lowMidHigh: string[],
  tableWideHeatmapScale: boolean | undefined
): HeatmapColors {
  const specs = useMemo(
    () => parseHeatmapSpecs(heatmapColumns, table),
    [heatmapColumns, table]
  );
  const idxSpecs = useMemo(
    () => resolveHeatmapSpecs(specs, table),
    [specs, table]
  );
  return useMemo(
    () =>
      computeHeatmapColorsByIndex(
        idxSpecs,
        table,
        lowMidHigh,
        !!tableWideHeatmapScale
      ),
    [idxSpecs, table, lowMidHigh, tableWideHeatmapScale]
  );
}
