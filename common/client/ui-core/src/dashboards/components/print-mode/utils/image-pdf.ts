// The fallback PDF, for a browser whose print dialog the user can't use: the dagboard drawn as
// images, with the Page Setup's header and footer written on each page. The report loads this
// module only when the user asks for such a PDF.
import { formatDate, t } from '@microquant/model/core/i18n/locale';
import type { DashboardSettingsReport } from '@microquant/model/dashboards/types/DashboardWrapper';

import { currentUrl, fillPlaceholders } from './page-setup-text.ts';
import { drawPageText, type PageTextPdf, type TextAlign } from './pdf-page-text.ts';
import { pdfFileName } from './report-footer.ts';
import type { ReportPage } from './report-page.ts';

/** What of a jsPDF document the PDF uses, besides what its page texts use, in inches */
interface ImagePdf extends PageTextPdf {
  internal: {
    getNumberOfPages(): number;
    pageSize: { getWidth(): number; getHeight(): number };
  };
  setPage(page: number): unknown;
  setFontSize(size: number): unknown;
  setTextColor(gray: number): unknown;
  save(fileName: string): unknown;
}

type Edge = 'header' | 'footer';

/**
 * Where a text of the header or footer goes: its line's baseline, and its left end, middle or
 * right end, a tenth of an inch from the page's edge. A place other than left, center or right
 * has none.
 */
export function headerFooterPlacement(
  place: string,
  edge: Edge,
  pageWidth: number,
  pageHeight: number
): [x: number, y: number, align: TextAlign] | undefined {
  const y = edge === 'header' ? 0.2 : pageHeight - 0.1;
  switch (place) {
    case 'left':
      return [0.1, y, 'left'];
    case 'center':
      return [pageWidth / 2, y, 'center'];
    case 'right':
      return [pageWidth - 0.1, y, 'right'];
    default:
      return undefined;
  }
}

/** The values of a header's or footer's placeholders on page `page` of `pages`. */
export function placeholderValues(
  dagboardName: string,
  page: number,
  pages: number
): Record<string, string> {
  return {
    date: formatDate(new Date()),
    dashboardName: dagboardName,
    pageCount: t('{page} of {pages}', { page, pages }),
    currentUrl: currentUrl(),
    page: `${page}`,
    totalPages: `${pages}`,
  };
}

/** Writes the header's and footer's texts, with their placeholders filled in, on each page. */
function writeHeaderFooter(
  pdf: ImagePdf,
  { header, footer }: Pick<DashboardSettingsReport, 'header' | 'footer'>,
  dagboardName: string
): void {
  const pages = pdf.internal.getNumberOfPages();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const pageWidth = pdf.internal.pageSize.getWidth();

  for (let page = 1; page <= pages; page++) {
    pdf.setPage(page);
    pdf.setFontSize(10);
    pdf.setTextColor(0);
    const values = placeholderValues(dagboardName, page, pages);

    for (const [edge, fields] of [
      ['header', header],
      ['footer', footer],
    ] as const) {
      for (const [place, text] of Object.entries({ ...fields })) {
        if (!text) continue;
        const placement = headerFooterPlacement(place, edge, pageWidth, pageHeight);
        if (placement) {
          drawPageText(pdf, fillPlaceholders(text, values), ...placement);
        }
      }
    }
  }
}

/** Saves the PDF of `element`, laid out on the report's `page`, under the dagboard's name. */
export async function saveImagePdf(
  element: HTMLElement,
  {
    page,
    header,
    footer,
    dagboardName,
  }: Pick<DashboardSettingsReport, 'header' | 'footer'> & {
    page: ReportPage;
    dagboardName: string;
  }
): Promise<void> {
  // html2pdf's source, not its dist, which has its own older copies of jsPDF and DOMPurify
  // built in: the source imports ours, which have their advisories fixed
  const { default: html2pdf } = await import('html2pdf.js/src/index.js');

  const worker = html2pdf()
    .from(element)
    .set({
      // html2pdf's order
      margin: [
        page.margins.top,
        page.margins.left,
        page.margins.bottom,
        page.margins.right,
      ],
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: {
        scale: 3,
      },
      jsPDF: {
        unit: 'in',
        format: [page.width, page.height],
        orientation: page.width > page.height ? 'landscape' : 'portrait',
      },
    });

  await worker.toContainer();
  await worker.toCanvas();
  await worker.toImg();
  const pdf: ImagePdf = await worker.toPdf().get('pdf');

  writeHeaderFooter(pdf, { header, footer }, dagboardName);

  // jsPDF's save, which doesn't read html2pdf's filename option: without a name, it saves
  // generated.pdf
  pdf.save(pdfFileName(dagboardName));
}
