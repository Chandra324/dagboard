// microQuant's legal documents: the app's are the single-user edition's of the shared list
// (@microquant/contracts/legal), as the site's are (its pages.test.ts), each on Termly,
// the one host the page's frame-src adds (headers.test.ts), each the site's page, which
// legal-pages.test.tsx links.
import { legalDocuments } from '@microquant/contracts/legal';
import { describe, expect, it } from 'vitest';
import { LEGAL, legalPage, TERMLY } from '../src/legal.ts';

describe("the app's legal documents", () => {
  it("are the shared list's for the single-user edition, in its order, each on Termly, with the site's page", () => {
    expect(LEGAL).toEqual(legalDocuments('su'));
    expect(LEGAL.map(({ path }) => path)).toEqual(['terms', 'privacy', 'cookies', 'disclaimer']);
    for (const { path, document } of LEGAL) {
      expect(new URL(document).origin, path).toBe(TERMLY);
      expect(legalPage(path)).toBe(`/legal/${path}/`);
    }
  });
});
