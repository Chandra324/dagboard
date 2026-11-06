// The app's icons and favicons, drawn from its symbol in src/brand-mark.ts with Chromium:
// - public/icon-<size>.png, at the manifest's sizes, on the light page's colour, with the symbol in
//   the middle 80 %, the safe circle of a maskable icon (vite/web-manifest.ts);
// - public/favicon-light.ico and favicon-dark.ico, on transparent at FAVICON_SIZES, in the light ink
//   for a dark tab and the dark ink for a light one, as the site links them.
// Run it after changing the symbol or its colours: npm run brand-icons --workspace @microquant/app.
// test/brand-icons.test.ts checks what it drew.
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { chromium, type Page } from 'playwright';
import type { BrandColors } from '@microquant/ui-kit/core/common/common-loaders/brand-loader.ts';
import { APP_MARK, APP_SYMBOL } from '../src/brand-mark.ts';
import { ICON_SIZES } from '../vite/web-manifest.ts';

/** The favicons' sizes, in px, each one PNG in the ICO file. */
export const FAVICON_SIZES = [16, 32, 48, 64, 256];

/** How far from an icon's centre the symbol reaches, as a share of its side: inside the safe circle's 0.4. */
const ICON_REACH = 0.36;

/** The share of a favicon's side that the symbol's longer side takes. */
const FAVICON_FIT = 0.94;

const PUBLIC = new URL('../public/', import.meta.url);

/** The symbol in `colors`, scaled by `scale` px a unit, its centre at the centre of a square of `size`. */
function symbolSvg(size: number, scale: number, colors: Pick<BrandColors, 'ink' | 'accent'>, background?: string): string {
  const x = size / 2 - (APP_SYMBOL.width / 2) * scale;
  const y = size / 2 - (APP_SYMBOL.height / 2) * scale;
  const paths = APP_SYMBOL.paths.map(({ d, accent }) => `<path d="${d}" stroke="${accent ? colors.accent : colors.ink}"/>`).join('');
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">` +
    (background ? `<rect width="${size}" height="${size}" fill="${background}"/>` : '') +
    `<g transform="translate(${x} ${y}) scale(${scale})" fill="none" stroke-width="${APP_MARK.strokeWidth}" stroke-linecap="round" stroke-linejoin="round">${paths}</g>` +
    '</svg>'
  );
}

/** How far the symbol's ink reaches from its box's centre, in its units: its paths' farthest points, and half the stroke. */
async function reach(page: Page): Promise<number> {
  const centre = { x: APP_SYMBOL.width / 2, y: APP_SYMBOL.height / 2 };
  const farthest = await page.evaluate(
    ({ paths, centre }) => {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      document.body.append(svg);
      let most = 0;
      for (const d of paths) {
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('d', d);
        svg.append(path);
        const length = path.getTotalLength();
        for (let i = 0; i <= 2000; i++) {
          const { x, y } = path.getPointAtLength((length * i) / 2000);
          most = Math.max(most, Math.hypot(x - centre.x, y - centre.y));
        }
      }
      return most;
    },
    { paths: APP_SYMBOL.paths.map(({ d }) => d), centre },
  );
  return farthest + APP_MARK.strokeWidth / 2;
}

/** The SVG as a PNG of `size` px, transparent where it draws nothing. */
async function png(page: Page, svg: string, size: number): Promise<Buffer> {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<body style="margin:0">${svg}</body>`);
  return page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
}

/** An ICO file of PNGs, which every browser reads. */
export function ico(images: { size: number; png: Buffer }[]): Buffer {
  const head = Buffer.alloc(6 + 16 * images.length);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(images.length, 4);
  let offset = head.length;
  images.forEach(({ size, png: data }, i) => {
    const entry = 6 + 16 * i;
    // 0 is 256
    head.writeUInt8(size % 256, entry);
    head.writeUInt8(size % 256, entry + 1);
    head.writeUInt16LE(1, entry + 4);
    head.writeUInt16LE(32, entry + 6);
    head.writeUInt32LE(data.length, entry + 8);
    head.writeUInt32LE(offset, entry + 12);
    offset += data.length;
  });
  return Buffer.concat([head, ...images.map(({ png: data }) => data)]);
}

async function main() {
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ deviceScaleFactor: 1 });
    const { light, dark } = APP_MARK.colors;
    const farthest = await reach(page);
    for (const size of ICON_SIZES) {
      const svg = symbolSvg(size, (ICON_REACH * size) / farthest, light, light.background);
      writeFileSync(new URL(`icon-${size}.png`, PUBLIC), await png(page, svg, size));
    }
    for (const [file, colors] of [
      ['favicon-light.ico', dark],
      ['favicon-dark.ico', light],
    ] as const) {
      const images = [];
      for (const size of FAVICON_SIZES) {
        const svg = symbolSvg(size, (FAVICON_FIT * size) / Math.max(APP_SYMBOL.width, APP_SYMBOL.height), colors);
        images.push({ size, png: await png(page, svg, size) });
      }
      writeFileSync(new URL(file, PUBLIC), ico(images));
    }
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
