// The app's icons and favicons, which build/brand-icons.ts draws from its symbol: the icons
// at the manifest's sizes on the light page's colour, with the symbol inside a maskable icon's safe
// circle, and the favicons as ICO files of PNGs on transparent, in the ink and teal of the scheme
// whose tab they suit.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { FAVICON_SIZES } from '../build/brand-icons.ts';
import { APP_MARK, APP_SYMBOL } from '../src/brand-mark.ts';
import { ICON_SIZES } from '../vite/web-manifest.ts';

const PUBLIC = new URL('../public/', import.meta.url).pathname;

interface Pixels {
  width: number;
  height: number;
  /** A pixel's red, green, blue and alpha. */
  at: (x: number, y: number) => [number, number, number, number];
}

/** A PNG's pixels: 8-bit RGB or RGBA, not interlaced, as Chromium writes them. */
function decodePng(file: Buffer): Pixels {
  expect(file.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  let [width, height, channels] = [0, 0, 0];
  const data: Buffer[] = [];
  for (let at = 8; at < file.length; ) {
    const length = file.readUInt32BE(at);
    const type = file.toString('latin1', at + 4, at + 8);
    const body = file.subarray(at + 8, at + 8 + length);
    if (type === 'IHDR') {
      [width, height] = [body.readUInt32BE(0), body.readUInt32BE(4)];
      expect([body[8], body[12]]).toEqual([8, 0]);
      channels = { 2: 3, 6: 4 }[body[9]!]!;
      expect(channels).toBeDefined();
    } else if (type === 'IDAT') {
      data.push(body);
    }
    at += 12 + length;
  }
  const raw = inflateSync(Buffer.concat(data));
  const stride = width * channels;
  const out = Buffer.alloc(height * stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    for (let i = 0; i < stride; i++) {
      const x = raw[y * (stride + 1) + 1 + i]!;
      const a = i >= channels ? out[y * stride + i - channels]! : 0;
      const b = y > 0 ? out[(y - 1) * stride + i]! : 0;
      const c = y > 0 && i >= channels ? out[(y - 1) * stride + i - channels]! : 0;
      const p = a + b - c;
      const paeth = Math.abs(p - a) <= Math.abs(p - b) && Math.abs(p - a) <= Math.abs(p - c) ? a : Math.abs(p - b) <= Math.abs(p - c) ? b : c;
      out[y * stride + i] = (x + [0, a, b, (a + b) >> 1, paeth][filter!]!) & 0xff;
    }
  }
  return {
    width,
    height,
    at: (x, y) => {
      const i = y * stride + x * channels;
      return [out[i]!, out[i + 1]!, out[i + 2]!, channels === 4 ? out[i + 3]! : 255];
    },
  };
}

/** An ICO file's images: PNGs, by their size. */
function decodeIco(file: Buffer): Map<number, Pixels> {
  expect([file.readUInt16LE(0), file.readUInt16LE(2)]).toEqual([0, 1]);
  const images = new Map<number, Pixels>();
  for (let i = 0; i < file.readUInt16LE(4); i++) {
    const entry = 6 + 16 * i;
    const size = file[entry] || 256;
    const png = decodePng(file.subarray(file.readUInt32LE(entry + 12), file.readUInt32LE(entry + 12) + file.readUInt32LE(entry + 8)));
    expect([png.width, png.height]).toEqual([size, size]);
    images.set(size, png);
  }
  return images;
}

const hex = ([r, g, b]: number[]) => `#${[r, g, b].map((n) => n!.toString(16).padStart(2, '0')).join('')}`;

/** Each pixel of the image, with its place and its distance from the centre. */
function* pixels(image: Pixels) {
  for (let y = 0; y < image.height; y++) {
    for (let x = 0; x < image.width; x++) {
      yield { x, y, rgba: image.at(x, y), r: Math.hypot(x + 0.5 - image.width / 2, y + 0.5 - image.height / 2) };
    }
  }
}

/**
 * Checks the image draws the symbol, centred: its ink as wide and tall as the symbol's, the node's
 * teal centred where the node is, and the d's bowl open in its middle. `drawn` says which pixels it drew.
 */
function expectSymbol(image: Pixels, drawn: (rgba: number[]) => boolean, accent: string) {
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity];
  const node = { x: 0, y: 0, n: 0 };
  for (const { x, y, rgba } of pixels(image)) {
    if (drawn(rgba)) {
      [left, top, right, bottom] = [Math.min(left, x), Math.min(top, y), Math.max(right, x + 1), Math.max(bottom, y + 1)];
    }
    if (hex(rgba) === accent && rgba[3] === 255) {
      Object.assign(node, { x: node.x + x + 0.5, y: node.y + y + 0.5, n: node.n + 1 });
    }
  }
  // The symbol's ink spans 40.5 by 41.5 of its units, about its box's centre
  const unit = (bottom - top) / APP_SYMBOL.height;
  expect(Math.abs((right - left) / unit - 40.5)).toBeLessThan(1);
  const centre = { x: (left + right) / 2, y: (top + bottom) / 2 };
  expect(Math.abs(centre.x - image.width / 2)).toBeLessThan(1);
  expect(Math.abs(centre.y - image.height / 2)).toBeLessThan(1);
  // Its node is a disc of r 5 at (36, 36.5), and its bowl a ring of r 10 at (13, 26.5)
  const at = (x: number, y: number) => ({ x: centre.x + (x - APP_SYMBOL.width / 2) * unit, y: centre.y + (y - APP_SYMBOL.height / 2) * unit });
  expect(Math.hypot(node.x / node.n - at(36, 36.5).x, node.y / node.n - at(36, 36.5).y)).toBeLessThan(unit);
  const hole = at(13, 26.5);
  expect(drawn(image.at(Math.floor(hole.x), Math.floor(hole.y)))).toBe(false);
  expect(drawn(image.at(Math.floor(hole.x - 10 * unit), Math.floor(hole.y)))).toBe(true);
}

describe('the app icons', () => {
  it.each(ICON_SIZES)('at %i px draw the symbol in the ink and teal on the light page, inside the safe circle, so it stays maskable', (size) => {
    const icon = decodePng(readFileSync(join(PUBLIC, `icon-${size}.png`)));
    expect([icon.width, icon.height]).toEqual([size, size]);
    const { background, ink, accent } = APP_MARK.colors.light;
    const colors = new Set<string>();
    let [reach, seeThrough] = [0, 0];
    for (const { rgba, r } of pixels(icon)) {
      colors.add(hex(rgba));
      seeThrough += rgba[3] === 255 ? 0 : 1;
      if (hex(rgba) !== background) {
        reach = Math.max(reach, r);
      }
    }
    expect(seeThrough).toBe(0);
    expect([...colors]).toEqual(expect.arrayContaining([background, ink, accent]));
    // A maskable icon's safe circle is the middle 80 %
    expect(reach / size).toBeLessThan(0.4);
    expect(reach / size).toBeGreaterThan(0.3);
    expectSymbol(icon, (rgba) => hex(rgba) !== background, accent);
  });
});

describe('the favicons', () => {
  it.each([
    ['favicon-light.ico', APP_MARK.colors.dark],
    ['favicon-dark.ico', APP_MARK.colors.light],
  ] as const)('%s holds the symbol at each size, in its ink and teal, on transparent', (file, { ink, accent }) => {
    const images = decodeIco(readFileSync(join(PUBLIC, file)));
    expect([...images.keys()].sort((a, b) => a - b)).toEqual(FAVICON_SIZES);
    for (const image of images.values()) {
      expect([image.at(0, 0)[3], image.at(image.width - 1, 0)[3], image.at(0, image.height - 1)[3]]).toEqual([0, 0, 0]);
    }
    const large = images.get(256)!;
    const opaque = new Set([...pixels(large)].filter(({ rgba }) => rgba[3] === 255).map(({ rgba }) => hex(rgba)));
    expect([...opaque]).toEqual(expect.arrayContaining([ink, accent]));
    expectSymbol(large, (rgba) => rgba[3]! > 0, accent);
  });
});
