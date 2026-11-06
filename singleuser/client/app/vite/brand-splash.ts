// The page's splash: the branded loader at the top of index.html's body, with its styles in
// the head, so it shows from the first paint, before any script loads. It's static markup and an
// inline style, which the page's CSP allows, and no script. The first pending screen takes it over,
// or the first page replaces it (src/router.tsx).
import { brandLoaderCss, brandSplashHtml } from '@microquant/ui-kit/core/common/common-loaders/brand-loader.ts';
import type { IndexHtmlTransformResult, Plugin } from 'vite';
import { APP_MARK } from '../src/brand-mark.ts';

/** index.html with the splash, for the app's page; other pages stay as they are. */
export function withBrandSplash(html: string, path: string): IndexHtmlTransformResult | undefined {
  if (path !== '/index.html') {
    return undefined;
  }
  const body = /<body\b[^>]*>/.exec(html);
  if (!body) {
    throw new Error('brand-splash: index.html has no <body>');
  }
  const at = body.index + body[0].length;
  return {
    html: `${html.slice(0, at)}\n    ${brandSplashHtml(APP_MARK)}${html.slice(at)}`,
    tags: [{ tag: 'style', children: brandLoaderCss(APP_MARK), injectTo: 'head' }],
  };
}

/** Adds the splash to index.html in vite dev and in the build. */
export function brandSplash(): Plugin {
  return {
    name: 'brand-splash',
    transformIndexHtml: { order: 'pre', handler: (html, { path }) => withBrandSplash(html, path) },
  };
}
