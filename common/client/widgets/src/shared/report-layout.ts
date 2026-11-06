import { createContext, useContext } from 'react';

const ReportLayoutContext = createContext(false);

/**
 * The class of a widget that shows one value, such as a number or a text, which a print lets grow
 * to its content where that's taller than the widget's rows, so that a title on several lines or a
 * long text never pushes the value out of the page.
 */
export const PRINT_FIT_CLASS = 'report-print-fit';

/**
 * Tells the widgets below it whether they're drawn for print: in a dagboard's report, the layout
 * that prints, or in the layout on screen while it prints. ui-core gives it from
 * the dagboard's layout and the PDF asked for.
 */
export const ReportLayoutProvider = ReportLayoutContext.Provider;

/**
 * Whether the widget is drawn for print: charts then draw without animation, so a print never
 * catches one midway, and tables add the full table that prints, which the screen doesn't show.
 */
export function useInReport(): boolean {
  return useContext(ReportLayoutContext);
}

// How each chart fits its container: Highcharts' charts through @microquant/widgets-highcharts'
// useHighchartsTheme, so that this module doesn't load Highcharts, and the others their own
const fitters = new Set<() => void>();

/**
 * Has `fit` fit a chart to its container whenever the charts fit theirs. The function it returns
 * stops it.
 */
export function fitWithCharts(fit: () => void): () => void {
  fitters.add(fit);
  return () => {
    fitters.delete(fit);
  };
}

/**
 * Draws each chart that shows at its container's size, as Highcharts does 100 ms after the
 * container's last resize, so that a print made at once doesn't catch a chart at a size it had
 * while the report laid out.
 */
export function fitChartsToContainers(): void {
  for (const fit of fitters) fit();
}
