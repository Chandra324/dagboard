// The app's docs as the shared shell's `docs` slot: the pages of pages.ts, which Search
// finds by their titles and their headings, read from a chunk of their own (headings.ts). The pages are
// the dagboard.ai site's, which the app's release carries, so the slot loads none of them.
import type { DocsSlot } from '@microquant/ui-core/core/layouts/main-layout/ShellSlots.tsx';
import { DOCS, DOCS_HOME } from './pages.ts';

export const APP_DOCS: DocsSlot = {
  home: DOCS_HOME,
  pages: DOCS,
  loadHeadings: () => import('./headings.ts').then(({ HEADINGS }) => HEADINGS),
};
