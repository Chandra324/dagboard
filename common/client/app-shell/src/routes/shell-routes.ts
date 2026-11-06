// The routes of Learn more's pages, which an edition mounts beside its own under its
// layout route, such as the single-user app's sidebar's, or studio's `$org`: About, the keyboard
// shortcuts, the third-party licences, the docs' first page and each of the others, and microQuant's
// legal documents, each by its path, where another path is no page. An edition whose host serves the
// docs and the legal documents as pages of their own mounts neither. Each route is a function of its
// parent, as studio's routes are, and its page loads lazily, so the home stays light.
import type { ComponentType } from 'react';
import type { LegalDocument } from '@microquant/contracts/legal';
import { createRoute, lazyRouteComponent, notFound, type AnyRoute } from '@tanstack/react-router';
import { leavable } from '../leaving.ts';

/** A route, under the parent it's given. */
type ShellRoute = (parent: AnyRoute) => AnyRoute;

export interface ShellRoutesOptions {
  /** The edition's legal documents, as its `learnMore` slot lists them. Without them, there's no legal route. */
  legal?: readonly LegalDocument[];
  /** Whether the docs' routes are mounted, which they are by default. */
  docs?: boolean;
}

// A page at `path`, whose module's default export the route shows
const page =
  (path: string, load: () => Promise<{ default: ComponentType }>, beforeLoad?: (params: Record<string, string>) => void): ShellRoute =>
  (parent) =>
    createRoute({
      path,
      getParentRoute: () => parent,
      beforeLoad: beforeLoad && (({ params }) => beforeLoad(params as Record<string, string>)),
      component: lazyRouteComponent(leavable(load)),
    });

/**
 * The routes of Learn more's pages, at `/about`, `/shortcuts` and `/licences`, then the docs' at
 * `/docs` and `/docs/$page`, and the legal documents' at `/legal/$document`, when the edition has them.
 */
export const shellRoutes = ({ legal, docs = true }: ShellRoutesOptions): ShellRoute[] => [
  page('about', () => import('./AboutRoute.tsx')),
  page('shortcuts', () => import('./ShortcutsRoute.tsx')),
  page('licences', () => import('./LicencesRoute.tsx')),
  ...(docs ? [page('docs', () => import('./DocsRoute.tsx')), page('docs/$page', () => import('./DocsRoute.tsx'))] : []),
  ...(legal === undefined
    ? []
    : [
        page('legal/$document', () => import('./LegalRoute.tsx'), ({ document }) => {
          if (!legal.some(({ path }) => path === document)) {
            throw notFound();
          }
        }),
      ]),
];
