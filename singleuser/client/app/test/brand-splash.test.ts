// The page's splash: index.html shows the branded loader from its first paint, as static
// markup at the top of its body and a style in its head, with no script, and its wordmark is the
// app's logos. In a narrow box it draws the app's symbol instead.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { brandLoaderCss, brandSplashHtml } from '@microquant/ui-kit/core/common/common-loaders/brand-loader.ts';
import { createServer, resolveConfig } from 'vite';
import { describe, expect, it } from 'vitest';
import { APP_MARK, APP_SYMBOL } from '../src/brand-mark.ts';
import { brandSplash, withBrandSplash } from '../vite/brand-splash.ts';

const APP = new URL('..', import.meta.url).pathname;
const INDEX = readFileSync(join(APP, 'index.html'), 'utf8');

const scripts = (html: string) => [...html.matchAll(/<script\b[^>]*>/g)].map(([tag]) => tag);

describe('the splash', () => {
  it("is the first thing in index.html's body, with its style in the head, and adds no script", async () => {
    const server = await createServer({ root: APP, configFile: false, logLevel: 'silent', appType: 'custom', server: { middlewareMode: true }, plugins: [brandSplash()] });
    try {
      const html = await server.transformIndexHtml('/index.html', INDEX);
      const body = html.slice(html.indexOf('<body'));
      expect(body.slice(body.indexOf('>') + 1).trimStart().startsWith(brandSplashHtml(APP_MARK))).toBe(true);
      expect(html.slice(0, html.indexOf('</head>'))).toContain(`<style>${brandLoaderCss(APP_MARK)}</style>`);
      // Vite's client is dev's own; the page's scripts are its two modules, as before
      expect(scripts(html).filter((tag) => !tag.includes('/@vite/client'))).toEqual(scripts(INDEX));
      expect(scripts(INDEX)).toHaveLength(2);
      expect(scripts(INDEX).every((tag) => / src="[^"]+"/.test(tag))).toBe(true);
    } finally {
      await server.close();
    }
  });

  it("is only the app's page's: the frames and the hand-off page keep theirs", () => {
    for (const path of ['/widget-frame.html', '/pyodide-frame.html', '/handoff.html', '/mcp-app/index.html']) {
      expect(withBrandSplash(INDEX, path)).toBeUndefined();
    }
  });

  it("is on the page's body in each scheme, so the shade doesn't step once the page replaces it", () => {
    const first = /\.init \{\s*background-color: (#[0-9a-f]{6});[\s\S]*prefers-color-scheme: dark\)\s*\{\s*\.init \{\s*background-color: (#[0-9a-f]{6});/.exec(INDEX);
    expect(first?.slice(1)).toEqual([APP_MARK.colors.light.background, APP_MARK.colors.dark.background]);
  });

  it("is in the app's config", async () => {
    const app = await resolveConfig({ configFile: join(APP, 'vite.config.ts'), logLevel: 'silent' }, 'build');
    expect(app.plugins.map(({ name }) => name)).toContain('brand-splash');
  });
});

describe("the loader's wordmark", () => {
  it("is the app's logos, with their ink and accent in each scheme", () => {
    for (const [file, colors] of [
      ['logo-light.svg', APP_MARK.colors.light],
      ['logo-dark.svg', APP_MARK.colors.dark],
    ] as const) {
      const logo = readFileSync(join(APP, 'public', file), 'utf8');
      expect(logo).toContain(`viewBox="0 0 ${APP_MARK.width} ${APP_MARK.height}"`);
      expect(logo).toContain(`stroke-width="${APP_MARK.strokeWidth}"`);
      const paths = [...logo.matchAll(/<path d="([^"]+)" stroke="([^"]+)"\/>/g)].map(([, d, stroke]) => ({ d, stroke }));
      expect(paths).toEqual(APP_MARK.paths.map(({ d, accent }) => ({ d, stroke: accent ? colors.accent : colors.ink })));
    }
  });
});

describe("the loader's symbol", () => {
  it("is the app's, in the wordmark's units, and the splash has it, for a box too narrow for the wordmark", () => {
    expect(APP_MARK.symbol).toBe(APP_SYMBOL);
    // It's as tall as the wordmark's d, from its ascender to its bowl's foot, with the node's disc below
    expect([APP_SYMBOL.width, APP_SYMBOL.height]).toEqual([41.5, 41.5]);
    const splash = brandSplashHtml(APP_MARK);
    expect(splash).toContain('class="mq-brand-loader mq-brand-wide"');
    expect(splash).toContain('class="mq-brand-loader mq-brand-compact"');
    for (const { d, accent } of APP_SYMBOL.paths) {
      expect(splash).toContain(`<path class="${accent ? 'mq-brand-running' : 'mq-brand-ink'}" d="${d}"/>`);
    }
  });
});
