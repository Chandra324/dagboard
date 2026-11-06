import { describe, expect, test } from 'vitest';

import { oneRowPlaces, reportPrintCss, screenPrintCss } from './print-css.ts';
import { screenPage, type ReportPage } from './report-page.ts';

// US Letter, landscape, with margins of 0.4in
const LETTER: ReportPage = {
  paper: 'LETTER',
  width: 11,
  height: 8.5,
  margins: { top: 0.4, right: 0.4, bottom: 0.4, left: 0.4 },
  contentWidth: 10.2,
  contentHeight: 7.25,
  headerHeight: 0,
  footerHeight: 0.45,
};

// The declarations of the rule whose selector is `selector`
function rule(css: string, selector: string): string {
  const start = css.indexOf(`${selector} {`);
  expect(start, `no rule for ${selector}`).toBeGreaterThanOrEqual(0);
  return css.slice(start + selector.length + 2, css.indexOf('}', start));
}

describe('reportPrintCss', () => {
  const css = reportPrintCss(LETTER, 20);
  const print = css.slice(css.indexOf('@media print'));

  test("sets the page's paper and margins", () => {
    expect(rule(css, '@page')).toContain('size: 11in 8.5in;');
    expect(rule(css, '@page')).toContain('margin: 0.4in 0.4in 0.4in 0.4in;');
  });

  test("hides the app's chrome and what only the screen shows, in print only", () => {
    expect(css.indexOf('.mantine-AppShell-header')).toBeGreaterThan(
      css.indexOf('@media print')
    );
    const hidden = print.slice(0, print.indexOf('display: none !important;'));
    for (const selector of [
      '.mantine-AppShell-header',
      '.mantine-AppShell-navbar',
      '.mantine-Notifications-root',
      // a chart's tooltip, under the pointer as the PDF prints
      '.highcharts-tooltip',
      '.highcharts-tooltip-container',
      '.echarts-tooltip',
      '.report-screen-only',
    ]) {
      expect(hidden).toContain(selector);
    }
  });

  test('drops the ring of the panel selected beside the graph, in print only', () => {
    expect(rule(print, '[data-linked]')).toBe(' outline: none !important; ');
    expect(css.indexOf('[data-linked]')).toBeGreaterThan(
      css.indexOf('@media print')
    );
  });

  test("prints the dagboard at the page's width, though the screen widens it to the page's paper", () => {
    expect(
      rule(print, '.mantine-ScrollArea-content:has(> #dashboard-root)')
    ).toBe(' min-width: 100% !important; ');
  });

  test('starts each panel after the first on a new page', () => {
    expect(rule(print, '[data-print-selector="dashboard-output-panel"]')).toBe(
      ' break-before: page; '
    );
  });

  test("places each widget in its grid's cells, at its rows' height, whole on one page", () => {
    const item = '.grid-stack > .grid-stack-item';
    expect(rule(print, item)).toContain('break-inside: avoid;');
    expect(rule(print, item)).toContain(
      'height: calc(var(--report-rows, 1) * 94px) !important;'
    );
    expect(rule(print, `${item}[gs-x="3"]`)).toContain('grid-column-start: 4;');
    expect(rule(print, `${item}[gs-w="8"]`)).toContain(
      'grid-column-end: span 8;'
    );
    expect(rule(print, `${item}[gs-y="19"]`)).toContain('grid-row-start: 20;');
    expect(rule(print, `${item}[gs-h="4"]`)).toContain(
      'grid-row-end: span 4; --report-rows: 4;'
    );
    // gridstack's widgets have no more than 16 columns
    expect(print).not.toContain('[gs-x="16"]');
  });

  test('scales a widget taller than a page down to it, but not a table, which takes all its rows across pages', () => {
    // 7.25in of a page is 696px, and 7 rows are 658px
    const whole =
      '.grid-stack > .grid-stack-item:not(:has(.report-print-table))';
    expect(print).not.toContain(`${whole}[gs-h="7"]`);
    expect(rule(print, `${whole}[gs-h="8"]`)).toBe(
      ' height: 694px !important; '
    );
    expect(rule(print, `${whole}[gs-h="8"] > .grid-stack-item-content`)).toBe(
      ' zoom: 0.922; '
    );
    const table = '.grid-stack > .grid-stack-item:has(.report-print-table)';
    expect(rule(print, table)).toContain('break-inside: auto !important;');
    expect(rule(print, table)).toContain('height: auto !important;');
  });

  test('lays a table out in its top row alone, where nothing beside it starts lower', () => {
    const places = [
      // Two tables side by side, and a chart below them
      { grid: 'p1', id: '1', x: 0, y: 0, w: 8, h: 8 },
      { grid: 'p1', id: '2', x: 8, y: 0, w: 8, h: 8 },
      { grid: 'p1', id: '3', x: 0, y: 8, w: 16, h: 5 },
      // A table beside two charts, the second of which starts beside it
      { grid: 'p2', id: '4', x: 0, y: 0, w: 10, h: 6 },
      { grid: 'p2', id: '5', x: 10, y: 0, w: 6, h: 3 },
      { grid: 'p2', id: '6', x: 10, y: 3, w: 6, h: 3 },
    ];
    const css = reportPrintCss(LETTER, 20, places);
    for (const [grid, id] of [['p1', '1'], ['p1', '2'], ['p1', '3'], ['p2', '5'], ['p2', '6']]) {
      expect(
        rule(css, `[id="gs-${grid}-id-${id}"]:has(.report-print-table)`)
      ).toBe(' grid-row-end: span 1 !important; ');
    }
    expect(css).not.toContain('[id="gs-p2-id-4"]');
  });

  test("keeps a table's title on the page of its first rows, never alone at a page's end", () => {
    const title = '.grid-stack > .grid-stack-item:has(.report-print-table) h4';
    expect(rule(print, title)).toContain('break-after: avoid;');
    expect(rule(print, title)).toContain('page-break-after: avoid;');
  });

  test('grows a widget that shows one value to its content, never below its rows, down to the value', () => {
    const fit = '.grid-stack > .grid-stack-item:has(.report-print-fit)';
    expect(rule(print, fit)).toContain('height: auto !important;');
    expect(rule(print, fit)).toContain(
      'min-height: calc(var(--report-rows, 1) * 94px) !important;'
    );
    expect(rule(print, fit)).toContain('flex-direction: column;');
    // A text longer than a page goes on to the next, rather than leaving the page before it blank
    expect(rule(print, fit)).toContain('break-inside: auto !important;');
    // Each box from the widget down to its value fills what the title leaves, at its content's height
    expect(rule(print, `${fit} :has(.report-print-fit)`)).toContain(
      'display: flex !important;'
    );
    const path = rule(
      print,
      `${fit} :is(:has(.report-print-fit), .report-print-fit)`
    );
    expect(path).toContain('flex: 1 0 auto !important;');
    expect(path).toContain('height: auto !important;');
  });

  test("wraps a table's text anywhere to fit the page, but never inside a number, a date or a time", () => {
    expect(rule(print, '.report-print-table')).toContain(
      'overflow-wrap: anywhere;'
    );
    expect(rule(print, '.report-print-table .report-print-whole')).toBe(
      ' overflow-wrap: normal; '
    );
  });

  test("repeats a table's header on each page, and keeps the footer's room on each", () => {
    expect(rule(print, '.report-print-table thead')).toContain(
      'display: table-header-group;'
    );
    expect(rule(print, '.report-print-frame > tfoot')).toContain(
      'display: table-footer-group !important;'
    );
    expect(rule(print, '.report-print-footer-space')).toContain(
      'height: 0.45in;'
    );
    expect(rule(print, '.report-print-footer')).toContain('position: fixed;');
  });

  test("keeps the footer in its room: its title on one line and its inputs on two at most", () => {
    expect(rule(print, '.report-print-footer-title')).toContain(
      'white-space: nowrap;'
    );
    expect(rule(print, '.report-print-footer-title')).toContain(
      'text-overflow: ellipsis;'
    );
    expect(rule(print, '.report-print-footer-inputs')).toContain(
      '-webkit-line-clamp: 2;'
    );
    // Hidden over the app's print style, which shows whatever overflows
    expect(rule(print, '.report-print-footer-inputs')).toContain(
      'overflow: hidden !important;'
    );
    expect(rule(print, '.report-print-footer-title')).toContain(
      'overflow: hidden !important;'
    );
    expect(rule(print, '.report-print-fields > *')).toContain(
      'overflow: hidden !important;'
    );
    // Three lines of 7.5pt fit the footer's 0.4in, 28.8pt
    expect(rule(print, '.report-print-footer')).toContain('line-height: 1.25;');
  });
});

describe("reportPrintCss with the Page Setup's header and footer", () => {
  const print = (page: ReportPage) => {
    const css = reportPrintCss(page, 20);
    return css.slice(css.indexOf('@media print'));
  };

  test('has no header row, and the room of the footer alone, without them', () => {
    const css = print(LETTER);
    expect(css).not.toContain('.report-print-frame > thead');
    expect(css).not.toContain('.report-print-header {');
    expect(css).not.toContain('.report-print-footer-fields {');
    expect(rule(css, '.report-print-footer-space')).toContain('height: 0.45in;');
  });

  test('repeats the header on each page, in the room its row keeps at the top', () => {
    const css = print({ ...LETTER, headerHeight: 0.3, contentHeight: 6.95 });
    expect(rule(css, '.report-print-frame > thead')).toContain(
      'display: table-header-group !important;'
    );
    expect(rule(css, '.report-print-header-space')).toContain('height: 0.3in;');
    expect(rule(css, '.report-print-header')).toContain('top: 0;');
    // its three texts, on the left, the center and the right of the page
    const fields = rule(css, '.report-print-fields');
    expect(fields).toContain('position: fixed;');
    expect(fields).toContain('grid-template-columns: repeat(3, minmax(0, 1fr));');
    expect(rule(css, '.report-print-fields > :nth-child(3)')).toContain(
      'text-align: right;'
    );
  });

  test("puts the footer's texts above the report's own footer, in more room at the bottom", () => {
    const css = print({ ...LETTER, footerHeight: 0.65, contentHeight: 7.05 });
    expect(css).not.toContain('.report-print-frame > thead');
    expect(rule(css, '.report-print-footer-space')).toContain('height: 0.65in;');
    const fields = rule(css, '.report-print-footer-fields');
    expect(fields).toContain('bottom: 0.45in;');
    expect(fields).toContain('height: 0.2in;');
  });
});

describe('oneRowPlaces', () => {
  const place = (id: string, x: number, y: number, w: number, h: number, grid = 'p') => ({ grid, id, x, y, w, h });

  test('takes a widget of several rows beside which nothing starts below its top row', () => {
    const places = [place('a', 0, 0, 8, 4), place('b', 8, 0, 8, 4), place('c', 0, 4, 16, 1)];
    expect(oneRowPlaces(places).map(({ id }) => id)).toEqual(['a', 'b']);
  });

  test("leaves a widget beside which another starts lower, and counts only its own grid's", () => {
    const places = [
      place('a', 0, 0, 8, 4),
      place('b', 8, 2, 8, 2),
      place('c', 0, 0, 8, 4, 'q'),
      place('d', 8, 1, 8, 1, 'other'),
    ];
    expect(oneRowPlaces(places).map(({ id }) => id)).toEqual(['b', 'c']);
  });
});

describe('screenPrintCss', () => {
  // The layout on screen of a 1958px wide dagboard in 12 columns, which Letter's 10.2in, 979px,
  // halve
  const css = screenPrintCss(LETTER, { width: 1958, columns: 12, rows: 20 });
  const print = css.slice(css.indexOf('@media print'));
  const item = '.grid-stack > .grid-stack-item';

  test('sets the paper and orientation picked, with margins of 0.4in', () => {
    const a4 = screenPrintCss(screenPage('A4', 'Portrait'), {
      width: 1200,
      columns: 12,
      rows: 4,
    });
    expect(rule(a4, '@page')).toContain('size: 8.27in 11.69in;');
    expect(rule(a4, '@page')).toContain('margin: 0.4in 0.4in 0.4in 0.4in;');
    const letter = screenPrintCss(screenPage('LETTER', 'Landscape'), {
      width: 1200,
      columns: 12,
      rows: 4,
    });
    expect(rule(letter, '@page')).toContain('size: 11in 8.5in;');
  });

  test("keeps the content at its width on screen, scaled down to the page's, and never up", () => {
    expect(rule(print, '.report-print-content[data-print-root]')).toBe(
      ' display: block !important; width: 1958px !important; zoom: 0.5; '
    );
    const narrow = screenPrintCss(LETTER, { width: 600, columns: 6, rows: 4 });
    expect(rule(narrow, '.report-print-content[data-print-root]')).toContain(
      'zoom: 1;'
    );
  });

  test("places each widget in the screen's columns, with no panel on a new page", () => {
    expect(rule(print, '.grid-stack')).toContain(
      'grid-template-columns: repeat(12, minmax(0, 1fr));'
    );
    expect(rule(print, `${item}[gs-x="11"]`)).toContain(
      'grid-column-start: 12;'
    );
    expect(print).not.toContain('[gs-x="12"]');
    expect(print).not.toContain('dashboard-output-panel');
  });

  test("scales a widget taller than a page down to it, at the content's scale", () => {
    // 7.25in of a page is 696px, 1392px at half the size, and 15 rows are 1410px
    const whole =
      '.grid-stack > .grid-stack-item:not(:has(.report-print-table))';
    expect(print).not.toContain(`${whole}[gs-h="14"]`);
    expect(rule(print, `${whole}[gs-h="15"]`)).toBe(
      ' height: 1390px !important; '
    );
    expect(rule(print, `${whole}[gs-h="15"] > .grid-stack-item-content`)).toBe(
      ' zoom: 0.985; '
    );
  });

  test('prints tables and the footer as the report does', () => {
    expect(rule(print, '.report-print-table thead')).toContain(
      'display: table-header-group;'
    );
    expect(rule(print, '.report-print-footer')).toContain('position: fixed;');
    expect(print).toContain('.report-screen-only');
  });
});
