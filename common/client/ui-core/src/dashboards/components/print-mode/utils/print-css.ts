import { CHART_TOOLTIP_CLASS } from '@microquant/widgets/shared/chart-theme.ts';
import { PRINT_FIT_CLASS } from '@microquant/widgets/shared/report-layout.ts';

import { SCREEN_SIZES } from '../../../gridstack/gridsize-util.ts';
import { FOOTER_HEIGHT, type ReportPage } from './report-page.ts';

// The grid's cell height and the margin around each widget, as ReactGridstack sets them
const CELL_HEIGHT = 94;
const CELL_MARGIN = 5;

const ITEM = '.grid-stack > .grid-stack-item';
// A widget that holds a table, which grows to all its rows when it prints. Its card's flex boxes
// become blocks, since Chromium moves a flex box that holds the table whole to the next page
const TABLE_ITEM = `${ITEM}:has(.report-print-table)`;
// Any other widget, which prints whole on one page
const WHOLE_ITEM = `${ITEM}:not(:has(.report-print-table))`;
// A widget that shows one value, which grows to its content where that's taller than its rows: a
// flex column, down to the value, which fills what its title leaves
const FIT_ITEM = `${ITEM}:has(.${PRINT_FIT_CLASS})`;

/** The grids a print lays out. */
interface PrintGrid {
  /** Their columns */
  columns: number;
  /** The rows they take at most */
  rows: number;
}

/** A widget's place in its grid, in the grid's cells. */
export interface GridPlace {
  /** Its grid's id: its panel's */
  grid: string;
  /** Its own id: its node's */
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * The places of `places` that a print may lay out in their top row alone: those that span more
 * than one row, and beside which no widget of their grid starts below their top row, so that one
 * row holding all of the widget moves nothing beside it.
 */
export function oneRowPlaces(places: readonly GridPlace[]): GridPlace[] {
  return places.filter(
    (place) =>
      place.h > 1 &&
      !places.some(
        (other) =>
          other !== place &&
          other.grid === place.grid &&
          other.y > place.y &&
          other.y < place.y + place.h
      )
  );
}

// A table that runs across pages grows as it prints, by its header on each page and the rows it
// moves whole to the next, and Chromium doesn't grow the grid's rows it spans by as much: the
// widgets below it then print over its end, or its title stays alone at a page's end. Laid out
// in its top row alone, the table grows that row, which pushes the widgets below it down
function oneRowTables(places: readonly GridPlace[]): string {
  const quoted = (text: string) => text.replace(/["\\]/g, '\\$&');
  return oneRowPlaces(places)
    .map(
      ({ grid, id }) =>
        `[id="gs-${quoted(grid)}-id-${quoted(id)}"]:has(.report-print-table) { grid-row-end: span 1 !important; }`
    )
    .join('\n');
}

// Gridstack places each widget by its gs-x, gs-y, gs-w and gs-h, and leaves gs-w and gs-h out when
// they're 1: a print places it in the same cells of a CSS grid, at the height of its rows, and
// scales a widget taller than `pageHeight` pixels down to it
function gridPlacement(
  { columns, rows }: PrintGrid,
  pageHeight: number
): string {
  const rules: string[] = [];
  for (let x = 0; x < columns; x++) {
    rules.push(`${ITEM}[gs-x="${x}"] { grid-column-start: ${x + 1}; }`);
  }
  for (let w = 2; w <= columns; w++) {
    rules.push(`${ITEM}[gs-w="${w}"] { grid-column-end: span ${w}; }`);
  }
  for (let y = 0; y < rows; y++) {
    rules.push(`${ITEM}[gs-y="${y}"] { grid-row-start: ${y + 1}; }`);
  }
  for (let h = 2; h <= rows; h++) {
    rules.push(
      `${ITEM}[gs-h="${h}"] { grid-row-end: span ${h}; --report-rows: ${h}; }`
    );
    if (h * CELL_HEIGHT > pageHeight) {
      const zoom = Math.floor((pageHeight / (h * CELL_HEIGHT)) * 1000) / 1000;
      rules.push(
        `${WHOLE_ITEM}[gs-h="${h}"] { height: ${pageHeight}px !important; }`,
        `${WHOLE_ITEM}[gs-h="${h}"] > .grid-stack-item-content { zoom: ${zoom}; }`
      );
    }
  }
  return rules.join('\n');
}

/**
 * The print stylesheet of a dagboard's PDF, for `page` and `grid`, whose widgets may take
 * `pageHeight` pixels of a page, with the `rules` of the layout that prints:
 * - the page's paper and margins;
 * - no app chrome, nothing of the report's own controls, and no chart's tooltip, which the pointer
 *   left over a chart once the dialog that asked for the PDF closed, nor the ring of the panel
 *   selected beside the graph;
 * - no widget split across two pages, but a table, which takes all its rows across pages with its
 *   header on each, never ends a page with its title alone, and, where nothing beside it starts
 *   lower, takes a row of the grid of its own, so that the widgets below it print below its end;
 *   and a widget taller than a page scaled down to fit one;
 * - a widget that shows one value grown to its content, where its title on several lines or a long
 *   text takes more than its rows, so that the value prints whole, below the title, and a text
 *   longer than a page goes on to the next;
 * - a table's text wrapped anywhere, so that a wide table fits its page, but never inside a
 *   number, a date or a time, which would then read as two;
 * - the charts as drawn, in SVG, so they stay vector;
 * - the footer on every page, in the room the print's frame keeps for it, with its title on one
 *   line and its inputs on two at most, cut short, so that a long input doesn't grow it over the
 *   page's content, and the Page Setup's header and footer, where the page keeps room for them;
 *   what they cut is hidden even though the app's print style shows whatever overflows.
 */
function printCss(
  page: ReportPage,
  grid: PrintGrid,
  pageHeight: number,
  rules: string,
  places: readonly GridPlace[]
): string {
  const { width, height, margins, headerHeight, footerHeight } = page;
  const fieldsHeight = Math.round((footerHeight - FOOTER_HEIGHT) * 100) / 100;
  const header =
    headerHeight > 0
      ? `
  .report-print-frame > thead { display: table-header-group !important; }
  .report-print-header-space { height: ${headerHeight}in; }
  .report-print-header {
    top: 0;
    height: ${Math.round((headerHeight - 0.05) * 100) / 100}in;
    align-items: flex-start;
    font-size: 8pt;
    color: #333;
    border-bottom: 0.5pt solid #bbb !important;
  }`
      : '';
  const footerFields =
    fieldsHeight > 0
      ? `
  .report-print-footer-fields {
    bottom: ${FOOTER_HEIGHT}in;
    height: ${fieldsHeight}in;
    align-items: flex-end;
    font-size: 7.5pt;
    color: #333;
  }`
      : '';
  return `@page {
  size: ${width}in ${height}in;
  margin: ${margins.top}in ${margins.right}in ${margins.bottom}in ${margins.left}in;
}
@media print {
  html, body { background: #fff !important; }
  .mantine-AppShell-header,
  .mantine-AppShell-navbar,
  .mantine-AppShell-aside,
  .mantine-AppShell-footer,
  .mantine-Notifications-root,
  .mantine-LoadingOverlay-root,
  [data-tip-set],
  .highcharts-tooltip,
  .highcharts-tooltip-container,
  .${CHART_TOOLTIP_CLASS},
  .report-screen-only {
    display: none !important;
  }
  [data-linked] { outline: none !important; }
  .mantine-AppShell-main,
  .mantine-ScrollArea-viewport,
  .report-print-reset {
    padding: 0 !important;
    margin: 0 !important;
    min-height: 0 !important;
    max-width: none !important;
  }
  .mantine-ScrollArea-content:has(> #dashboard-root) { min-width: 100% !important; }
  ${rules}
  .grid-stack-wrapper { height: auto !important; }
  .grid-stack {
    display: grid !important;
    grid-template-columns: repeat(${grid.columns}, minmax(0, 1fr));
    grid-auto-rows: auto;
    height: auto !important;
    min-height: 0 !important;
  }
  ${ITEM} {
    position: relative !important;
    inset: auto !important;
    width: auto !important;
    height: calc(var(--report-rows, 1) * ${CELL_HEIGHT}px) !important;
    min-height: 0 !important;
    grid-column: 1 / span 1;
    grid-row: 1 / span 1;
    align-self: start;
    float: none !important;
    break-inside: avoid;
  }
  ${ITEM} > .grid-stack-item-content {
    position: relative !important;
    inset: auto !important;
    margin: ${CELL_MARGIN}px;
    height: calc(100% - ${2 * CELL_MARGIN}px) !important;
  }
  ${TABLE_ITEM} {
    height: auto !important;
    min-height: calc(var(--report-rows, 1) * ${CELL_HEIGHT}px) !important;
    break-inside: auto !important;
    page-break-inside: auto !important;
  }
  ${TABLE_ITEM} > .grid-stack-item-content,
  ${TABLE_ITEM} > .grid-stack-item-content * {
    height: auto !important;
    max-height: none !important;
  }
  ${TABLE_ITEM} :is(.mantine-Indicator-root, .mantine-Card-root, .mantine-Stack-root) {
    display: block !important;
  }
  ${TABLE_ITEM} h4 {
    break-after: avoid;
    page-break-after: avoid;
  }
  ${FIT_ITEM} {
    display: flex !important;
    flex-direction: column;
    height: auto !important;
    min-height: calc(var(--report-rows, 1) * ${CELL_HEIGHT}px) !important;
    break-inside: auto !important;
  }
  ${FIT_ITEM} :has(.${PRINT_FIT_CLASS}) {
    display: flex !important;
    flex-direction: column !important;
  }
  ${FIT_ITEM} :is(:has(.${PRINT_FIT_CLASS}), .${PRINT_FIT_CLASS}) {
    flex: 1 0 auto !important;
    height: auto !important;
    max-height: none !important;
  }
  .report-print-table {
    display: table !important;
    width: 100%;
    border-collapse: collapse;
    font-size: 7.5pt;
    overflow-wrap: anywhere;
  }
  .report-print-table .report-print-whole { overflow-wrap: normal; }
  .report-print-table thead { display: table-header-group; }
  .report-print-table tr { break-inside: avoid; }
  .report-print-table th,
  .report-print-table td {
    padding: 2pt 4pt;
    text-align: left;
    border-bottom: 0.5pt solid #ccc !important;
    background: var(--report-cell-background, transparent) !important;
    print-color-adjust: exact;
    -webkit-print-color-adjust: exact;
  }
  .report-print-frame {
    display: table !important;
    width: 100%;
    table-layout: fixed;
    border-collapse: collapse;
  }
  .report-print-frame > tbody { display: table-row-group !important; }
  .report-print-frame > tfoot { display: table-footer-group !important; }
  .report-print-frame > * > tr { display: table-row !important; }
  .report-print-frame > * > tr > td { display: table-cell !important; padding: 0; }
  .report-print-footer-space { height: ${footerHeight}in; }
  .report-print-footer {
    display: flex !important;
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    height: ${FOOTER_HEIGHT - 0.05}in;
    gap: 12pt;
    justify-content: space-between;
    align-items: flex-end;
    font-size: 7.5pt;
    line-height: 1.25;
    color: #555;
    border-top: 0.5pt solid #bbb !important;
  }
  .report-print-footer > :first-child { min-width: 0; }
  .report-print-footer-title {
    overflow: hidden !important;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .report-print-footer-inputs {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    overflow: hidden !important;
  }
  .report-print-fields {
    display: grid !important;
    position: fixed;
    left: 0;
    right: 0;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 12pt;
    line-height: 1.3;
  }
  .report-print-fields > * {
    overflow: hidden !important;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .report-print-fields > :nth-child(2) { text-align: center; }
  .report-print-fields > :nth-child(3) { text-align: right; }${header}${footerFields}
${[gridPlacement(grid, pageHeight), oneRowTables(places)]
  .join('\n')
  .split('\n')
  .filter((rule) => rule !== '')
  .map((rule) => `  ${rule}`)
  .join('\n')}
}
`;
}

// The height a widget may take on a page, in CSS pixels at `zoom`, a little short of it for rounding
const pageHeightPx = (page: ReportPage, zoom = 1) =>
  Math.floor((page.contentHeight * 96) / zoom) - 2;

/**
 * The report's print stylesheet, for `page` and grids of up to `rows` rows, whose widgets are at
 * `places`: printCss's, with the report's columns and each panel on a new page.
 */
export function reportPrintCss(
  page: ReportPage,
  rows: number,
  places: readonly GridPlace[] = []
): string {
  return printCss(
    page,
    { columns: SCREEN_SIZES.report.col, rows },
    pageHeightPx(page),
    '[data-print-selector="dashboard-output-panel"] { break-before: page; }',
    places
  );
}

/**
 * The print stylesheet of the dagboard as the screen shows it, on `page`, whose content
 * is `width` pixels wide on screen, in grids of `columns` columns and up to `rows` rows, with its
 * widgets at `places`: printCss's,
 * with the content kept at its width on screen, so its widgets keep their places and proportions
 * and its charts the size they're drawn, and scaled down to the page's width, never up.
 */
export function screenPrintCss(
  page: ReportPage,
  {
    width,
    places = [],
    ...grid
  }: PrintGrid & { width: number; places?: readonly GridPlace[] }
): string {
  const zoom =
    width > 0
      ? Math.min(
          1,
          Math.floor(((page.contentWidth * 96) / width) * 1000) / 1000
        )
      : 1;
  return printCss(
    page,
    grid,
    pageHeightPx(page, zoom),
    width > 0
      ? `.report-print-content[data-print-root] { display: block !important; width: ${width}px !important; zoom: ${zoom}; }`
      : '',
    places
  );
}
