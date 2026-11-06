import {
  DEFAULT_REPORT_SETTINGS,
  REPORT_PAPER_SIZES,
  type DashboardSettings,
  type ReportModeOrientation,
  type ReportModePaperSize,
} from '@microquant/model/dashboards/types/DashboardWrapper';
import { formatLocale, t } from '@microquant/model/core/i18n/locale';
import { isEqual } from 'lodash-es';

import { hasFields } from './page-setup-text.ts';

/** A sheet of paper, upright, in inches. */
interface Paper {
  w: number;
  h: number;
}

const A4: Paper = { w: 8.27, h: 11.69 };
const LETTER: Paper = { w: 8.5, h: 11 };

// The regions that print on US Letter, as CLDR's paper sizes have them
const LETTER_REGIONS = new Set([
  'BZ',
  'CA',
  'CL',
  'CO',
  'CR',
  'GT',
  'MX',
  'NI',
  'PA',
  'PH',
  'PR',
  'SV',
  'US',
  'VE',
]);

/** The margins of a page with no page setup of its dagboard, in inches. */
const DEFAULT_MARGIN = 0.4;
/** The room each page keeps at its bottom for the report's footer, in inches. */
export const FOOTER_HEIGHT = 0.45;
/** The room each page of the report keeps at its top for its Page Setup's header, when it has one, in inches. */
const HEADER_HEIGHT = 0.3;
/** The room each page of the report keeps above its footer for its Page Setup's footer, when it has one, in inches. */
const FOOTER_FIELDS_HEIGHT = 0.2;

/** The locale the report writes its dates in and takes its paper from: the formats'. */
export function reportLocale(): string {
  return formatLocale();
}

/** The paper `locale` prints on: Letter where its region uses it, A4 elsewhere. */
export function localePaper(locale: string): 'LETTER' | 'A4' {
  let region: string | undefined;
  try {
    region = new Intl.Locale(locale).maximize().region;
  } catch {
    region = undefined;
  }
  return region !== undefined && LETTER_REGIONS.has(region) ? 'LETTER' : 'A4';
}

/** A report's page, in inches. */
export interface ReportPage {
  /** The paper's size */
  paper: ReportModePaperSize;
  /** The sheet as it's turned */
  width: number;
  height: number;
  margins: { top: number; right: number; bottom: number; left: number };
  /** The width the panels take, between the margins */
  contentWidth: number;
  /** The height of a page's content, between the header and the footer */
  contentHeight: number;
  /** The room at the top of each page for the Page Setup's header, 0 without one */
  headerHeight: number;
  /** The room at the bottom of each page for the footer, with the Page Setup's when it has one */
  footerHeight: number;
}

/** Whether the dagboard has a page setup of its own: saved with it, or changed since it opened. */
export function hasOwnPageSetup(settings: DashboardSettings): boolean {
  return (
    settings.loaded?.layoutModes?.report != undefined ||
    !isEqual(settings.report, DEFAULT_REPORT_SETTINGS)
  );
}

const inches = (n: number) => Math.round(n * 100) / 100;

const DEFAULT_MARGINS = {
  top: DEFAULT_MARGIN,
  right: DEFAULT_MARGIN,
  bottom: DEFAULT_MARGIN,
  left: DEFAULT_MARGIN,
};

/** Why Page Setup refuses a margin of `inches`, or undefined where it takes it: 0 or more. */
export function marginError(inches: unknown): string | undefined {
  return typeof inches === 'number' && inches < 0
    ? t("A margin can't be negative")
    : undefined;
}

/** The least room a page keeps for its panels between its margins, each way, in inches. */
const MIN_CONTENT = 1;

/**
 * Two opposite margins as a page of `size` inches can take them: none below 0, and together no
 * more than leaves MIN_CONTENT between them, shrunk in proportion where they would.
 */
function fitMargins(a: number, b: number, size: number): [number, number] {
  const first = Number.isFinite(Number(a)) ? Math.max(0, Number(a)) : 0;
  const second = Number.isFinite(Number(b)) ? Math.max(0, Number(b)) : 0;
  const room = Math.max(0, size - MIN_CONTENT);
  if (first + second <= room) return [first, second];
  const scale = room / (first + second);
  const down = (n: number) => Math.floor(n * scale * 100) / 100;
  return [down(first), down(second)];
}

/**
 * The page of `sheet`, turned to landscape or not, with the margins `asked`, and room for a
 * header and a footer of the Page Setup where `fields` says it has them. A negative margin is
 * none, and margins that would leave less than MIN_CONTENT for the panels shrink to leave it, so
 * that the page's margins and the panels' width agree.
 */
function pageOn(
  paper: ReportModePaperSize,
  sheet: Paper,
  landscape: boolean,
  asked: ReportPage['margins'],
  fields = { header: false, footer: false }
): ReportPage {
  const width = landscape ? sheet.h : sheet.w;
  const height = landscape ? sheet.w : sheet.h;
  const headerHeight = fields.header ? HEADER_HEIGHT : 0;
  const footerHeight = inches(
    FOOTER_HEIGHT + (fields.footer ? FOOTER_FIELDS_HEIGHT : 0)
  );
  const [left, right] = fitMargins(asked.left, asked.right, width);
  const [top, bottom] = fitMargins(
    asked.top,
    asked.bottom,
    height - headerHeight - footerHeight
  );
  const margins = { top, right, bottom, left };
  return {
    paper,
    width,
    height,
    margins,
    contentWidth: inches(Math.max(MIN_CONTENT, width - left - right)),
    contentHeight: inches(
      Math.max(MIN_CONTENT, height - top - bottom - headerHeight - footerHeight)
    ),
    headerHeight,
    footerHeight,
  };
}

/**
 * The page a dagboard's report prints on: its page setup's paper, orientation and margins,
 * or with none of its own, `locale`'s paper, A4 or Letter, in the default orientation with margins
 * of DEFAULT_MARGIN. The panels take the width between the margins, so that their charts print at
 * the size they're drawn, and the height between its Page Setup's header and footer.
 */
export function reportPage(
  settings: DashboardSettings,
  locale: string
): ReportPage {
  const { report } = settings;
  const own = hasOwnPageSetup(settings);
  // A size this version doesn't know, saved by a newer one, prints on the locale's paper
  const known = own && report.paperSize in REPORT_PAPER_SIZES;
  const paper = known ? report.paperSize : localePaper(locale);
  const sheet = known
    ? REPORT_PAPER_SIZES[report.paperSize]
    : paper === 'LETTER'
      ? LETTER
      : A4;
  return pageOn(
    paper,
    sheet,
    report.orientation === 'Landscape',
    own ? report.margins : DEFAULT_MARGINS,
    { header: hasFields(report.header), footer: hasFields(report.footer) }
  );
}

/**
 * The papers a PDF of the dagboard as the screen shows it can take: the report's, at their
 * sizes in inches, with A4 and Letter exact.
 */
export const SCREEN_PRINT_PAPERS: Record<ReportModePaperSize, Paper> = {
  ...REPORT_PAPER_SIZES,
  A4,
  LETTER,
};

/** A paper's name as the Share dialog's PDF tab shows it. */
export function paperLabel(paper: string): string {
  return paper.length > 2
    ? paper.charAt(0) + paper.slice(1).toLowerCase()
    : paper;
}

/**
 * The page a PDF of the dagboard as the screen shows it prints on: `paper`, one of
 * SCREEN_PRINT_PAPERS, turned as asked, with margins of DEFAULT_MARGIN. The dagboard's own page
 * setup is the report's, and doesn't change it.
 */
export function screenPage(
  paper: ReportModePaperSize,
  orientation: ReportModeOrientation
): ReportPage {
  return pageOn(
    paper,
    SCREEN_PRINT_PAPERS[paper],
    orientation === 'Landscape',
    DEFAULT_MARGINS
  );
}
