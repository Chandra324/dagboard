// The app's look's fonts: the Latin subsets of the variable Geist and Geist Mono, from their
// Fontsource packages, which the build copies into its assets, so they load offline and from the
// app's own origin.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it, vi } from 'vitest';
import { FONT_FACES, FONTS_WAIT_MS, preloadFonts } from './fonts.ts';

describe("the app's fonts", () => {
  it("are the Latin subsets of the variable Geist and Geist Mono, from their packages, with no outside URL", () => {
    const css = readFileSync(new URL('./fonts.css', import.meta.url), 'utf8');
    const files = [...css.matchAll(/url\('([^']+)'\)/g)].map(([, file]) => file!);

    expect(files).toEqual([
      '@fontsource-variable/geist/files/geist-latin-wght-normal.woff2',
      '@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2',
    ]);
    const require = createRequire(import.meta.url);
    for (const file of files) expect(readFileSync(require.resolve(file)).subarray(0, 4).toString()).toBe('wOF2');
    expect(css).not.toMatch(/https?:/);
  });

  it('start loading at once, each face fonts.css declares, and a face that fails to load throws nothing', async () => {
    const css = readFileSync(new URL('./fonts.css', import.meta.url), 'utf8');
    const declared = [...css.matchAll(/font-family: '([^']+)'/g)].map(([, family]) => `1em '${family}'`);
    const load = vi.fn((face: string) => (face.includes('Mono') ? Promise.reject(new Error('offline')) : Promise.resolve([])));

    preloadFonts({ load });
    await Promise.resolve();

    expect(load.mock.calls.map(([face]) => face)).toEqual(declared);
    expect(FONT_FACES).toEqual(declared);
  });

  it('do nothing where there is no document', async () => {
    await expect(preloadFonts(undefined)).resolves.toBeUndefined();
  });

  it('are waited for once each has loaded or failed, or for at most FONTS_WAIT_MS, before the app renders', async () => {
    vi.useFakeTimers();
    try {
      let loaded = (): void => undefined;
      const fast = vi.fn((face: string) => (face.includes('Mono') ? Promise.reject(new Error('offline')) : new Promise<FontFace[]>((resolve) => (loaded = () => resolve([])))));
      const done = vi.fn();
      void preloadFonts({ load: fast }).then(done);
      await vi.advanceTimersByTimeAsync(FONTS_WAIT_MS - 1);
      expect(done).not.toHaveBeenCalled();
      loaded();
      await vi.advanceTimersByTimeAsync(0);
      expect(done).toHaveBeenCalledOnce();

      const slow = vi.fn(() => new Promise<FontFace[]>(() => undefined));
      const late = vi.fn();
      void preloadFonts({ load: slow }).then(late);
      await vi.advanceTimersByTimeAsync(FONTS_WAIT_MS - 1);
      expect(late).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      expect(late).toHaveBeenCalledOnce();
    } finally {
      vi.useRealTimers();
    }
  });
});
