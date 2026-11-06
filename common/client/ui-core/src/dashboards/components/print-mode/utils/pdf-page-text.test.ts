import { describe, expect, test, vi } from 'vitest';

import { fillPlaceholders } from './page-setup-text.ts';
import {
  drawPageText,
  isWinAnsi,
  type PageTextPdf,
  type TextImage,
} from './pdf-page-text.ts';

// A PDF that records what's drawn on it, at 10 points
function fakePdf() {
  return {
    text: vi.fn(),
    addImage: vi.fn(),
    getFontSize: () => 10,
  } satisfies PageTextPdf;
}

// A picture of a text, 1 inch wide and 0.2 high, its baseline 0.15 below its top
const picture = vi.fn(
  (): TextImage => ({ data: 'data:image/png;base64,', width: 1, height: 0.2, ascent: 0.15 })
);

describe('isWinAnsi', () => {
  test("is whether the PDF's standard font can write the text", () => {
    expect(isWinAnsi('Prix du marché')).toBe(true);
    expect(isWinAnsi('Revenue € – Q1 “draft” · ©')).toBe(true);
    expect(isWinAnsi('Курсы валют')).toBe(false);
    expect(isWinAnsi('Αποδόσεις')).toBe(false);
    expect(isWinAnsi('株価')).toBe(false);
    expect(isWinAnsi('Ōsaka')).toBe(false);
  });
});

describe('drawPageText', () => {
  test('writes a text in Latin letters as text, aligned as asked', () => {
    const pdf = fakePdf();
    drawPageText(pdf, 'Prix du marché', 8, 0.2, 'right', picture);
    expect(pdf.text).toHaveBeenCalledWith('Prix du marché', 8, 0.2, { align: 'right' });
    expect(pdf.addImage).not.toHaveBeenCalled();
  });

  test('draws a Cyrillic or CJK ${dashboardName} as a picture of it, at its place on the line', () => {
    const header = fillPlaceholders('${dashboardName} · Конфиденциально', {
      dashboardName: 'Курсы валют',
    });
    for (const [align, left] of [
      ['left', 0.1],
      ['center', 3.635],
      ['right', 7.17],
    ] as const) {
      const pdf = fakePdf();
      picture.mockClear();
      const x = align === 'left' ? 0.1 : align === 'center' ? 4.135 : 8.17;
      drawPageText(pdf, header, x, 0.2, align, picture);
      expect(picture).toHaveBeenCalledWith('Курсы валют · Конфиденциально', 10);
      expect(pdf.text).not.toHaveBeenCalled();
      const [data, format, at, top, width, height] = pdf.addImage.mock.calls[0]!;
      expect([data, format, width, height]).toEqual(['data:image/png;base64,', 'PNG', 1, 0.2]);
      expect(at).toBeCloseTo(left);
      // its baseline on the line's
      expect(top).toBeCloseTo(0.05);
    }
  });

  test("leaves the text out when the browser can't draw it", () => {
    const pdf = fakePdf();
    drawPageText(pdf, '株価', 0.1, 0.2, 'left', () => undefined);
    expect(pdf.text).not.toHaveBeenCalled();
    expect(pdf.addImage).not.toHaveBeenCalled();
  });
});
