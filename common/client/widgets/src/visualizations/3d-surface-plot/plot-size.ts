import { useEffect, useRef, useState } from 'react';

import { fitWithCharts } from '../../shared/report-layout.ts';

/** A plot's size, in pixels. */
export interface PlotSize {
  width: number;
  height: number;
}

/**
 * The size of the element the returned ref holds, measured again whenever it changes, such as when
 * its card is resized or a side panel opens, and when a report or a print lays the charts out
 * (`fitWithCharts`). Plotly's own resize follows only the window's. A hidden element, of no size,
 * keeps the size it had, so that the plot doesn't shrink to nothing while it doesn't show.
 */
export function useElementSize() {
  const element = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<PlotSize>();
  useEffect(() => {
    const target = element.current;
    if (!target) return;
    const measure = () => {
      const width = target.clientWidth;
      const height = target.clientHeight;
      if (!width || !height) return;
      setSize((size) =>
        size?.width === width && size.height === height
          ? size
          : { width, height }
      );
    };
    measure();
    const observer =
      typeof ResizeObserver == 'undefined'
        ? undefined
        : new ResizeObserver(measure);
    observer?.observe(target);
    const stopFitting = fitWithCharts(measure);
    return () => {
      stopFitting();
      observer?.disconnect();
    };
  }, []);
  return [element, size] as const;
}
