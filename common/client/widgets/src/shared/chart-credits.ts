import { createContext, useContext } from 'react';

/**
 * Where the edition credits the charting libraries whose licences ask for attribution, as
 * TradingView's Lightweight Charts' does: `chart`, in the chart, with the library's own
 * logo, as in studio, which has no page for it; `page`, on a page of the edition's own, as the
 * app's Licences page, so that the chart shows no logo.
 */
export type ChartCredits = 'chart' | 'page';

const ChartCreditsContext = createContext<ChartCredits>('chart');

/** Tells the charts below it where the edition credits their libraries. */
export const ChartCreditsProvider = ChartCreditsContext.Provider;

/** Whether a chart shows its library's logo: unless a page of the edition credits the library. */
export function useChartLogoShown(): boolean {
  return useContext(ChartCreditsContext) == 'chart';
}
