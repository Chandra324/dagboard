// The Page Setup's header and footer texts on the pages of the PDF as an image. jsPDF's
// standard fonts write only WinAnsi, so a text with letters outside it, such as a Cyrillic or CJK
// dagboard name's, is drawn as a picture of itself, in the browser's own fonts. The PDF's text
// stays text wherever it can, and no font file is bundled.

/** Where a text sits on its line: from its left end, its middle or its right end */
export type TextAlign = 'left' | 'center' | 'right';

/** What of jsPDF's API the texts use, in the PDF's unit, inches */
export interface PageTextPdf {
  text(text: string, x: number, y: number, options: { align: TextAlign }): unknown;
  addImage(
    data: string,
    format: string,
    x: number,
    y: number,
    width: number,
    height: number
  ): unknown;
  getFontSize(): number;
}

/** A text drawn as a picture, its sizes in inches */
export interface TextImage {
  data: string;
  width: number;
  height: number;
  /** From its top to the text's baseline */
  ascent: number;
}

// WinAnsi, the encoding of jsPDF's standard fonts: Latin-1 and the signs Windows-1252 adds
const WIN_ANSI = /^[\x20-\x7e\xa0-\xff€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]*$/;

/** Whether jsPDF's standard fonts can write `text` */
export function isWinAnsi(text: string): boolean {
  return WIN_ANSI.test(text);
}

// The picture's pixels for each point of the font: 288 dots per inch, sharp in print
const PIXELS_PER_POINT = 4;

/** `text` drawn in black, in the browser's sans-serif font of `fontSize` points */
function textImage(text: string, fontSize: number): TextImage | undefined {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) {
    return undefined;
  }
  const size = fontSize * PIXELS_PER_POINT;
  const font = `${size}px Helvetica, Arial, sans-serif`;
  context.font = font;
  const width = Math.max(1, Math.ceil(context.measureText(text).width));
  const height = Math.ceil(size * 1.3);
  const baseline = Math.round(size);
  canvas.width = width;
  canvas.height = height;
  // resizing the canvas resets its state
  context.font = font;
  context.fillStyle = '#000';
  context.textBaseline = 'alphabetic';
  context.fillText(text, 0, baseline);
  const perInch = PIXELS_PER_POINT * 72;
  return {
    data: canvas.toDataURL('image/png'),
    width: width / perInch,
    height: height / perInch,
    ascent: baseline / perInch,
  };
}

/**
 * Draws `text` with its baseline at `y` and its `align` end at `x`: as text when the PDF's font can
 * write it, and otherwise as a picture of it.
 */
export function drawPageText(
  pdf: PageTextPdf,
  text: string,
  x: number,
  y: number,
  align: TextAlign,
  image: (text: string, fontSize: number) => TextImage | undefined = textImage
): void {
  if (isWinAnsi(text)) {
    pdf.text(text, x, y, { align });
    return;
  }
  const picture = image(text, pdf.getFontSize());
  if (picture === undefined) {
    return;
  }
  const left =
    align === 'left'
      ? x
      : align === 'center'
        ? x - picture.width / 2
        : x - picture.width;
  pdf.addImage(
    picture.data,
    'PNG',
    left,
    y - picture.ascent,
    picture.width,
    picture.height
  );
}
