// Each page's headings, by its path, which vite/docs.ts reads from its file: what Search
// finds in the docs besides their titles, in a chunk that loads once the user types (app-docs.ts).
import type { DocHeading, RenderedDoc } from './pages.ts';

const FILES = import.meta.glob<Omit<RenderedDoc, 'html'>>('./*.html', { query: '?headings', import: 'default', eager: true });

export const HEADINGS: Record<string, DocHeading[]> = Object.fromEntries(
  Object.entries(FILES).map(([file, { headings }]) => [file.slice('./'.length, -'.html'.length), headings]),
);
