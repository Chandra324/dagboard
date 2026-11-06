// The links to the docs' pages and the legal documents: the shell's routes, or the host's pages
// that the edition's site pages name, which the link loads.
import { describe, expect, it } from 'vitest';
import { docsLink, legalLink } from './page-links.ts';

const SITE = { docs: (page?: string) => (page === undefined ? '/docs/' : `/docs/${page}/`), legal: (path: string) => `/legal/${path}/` };

describe('page links', () => {
  it("are the shell's routes without the edition's site pages", () => {
    expect(docsLink(undefined)).toEqual({ to: '/docs' });
    expect(docsLink(undefined, 'widgets')).toEqual({ to: '/docs/widgets' });
    expect(legalLink(undefined, 'terms')).toEqual({ to: '/legal/terms' });
  });

  it("load the host's pages that the edition's site pages name", () => {
    expect(docsLink(SITE)).toEqual({ to: '/docs/', reloadDocument: true });
    expect(docsLink(SITE, 'widgets')).toEqual({ to: '/docs/widgets/', reloadDocument: true });
    expect(legalLink(SITE, 'privacy')).toEqual({ to: '/legal/privacy/', reloadDocument: true });
  });
});
