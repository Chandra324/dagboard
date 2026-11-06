// @vitest-environment jsdom
// Learn more's pages, under the layout route an edition gives them: each at its path, the docs'
// pages by theirs, and the edition's legal documents, where another path is no page, and only the
// pages the edition has. The pages themselves are tested where the single-user app and studio
// mount them.
import { legalDocuments } from '@microquant/contracts/legal';
import { createMemoryHistory, createRootRoute, createRoute, createRouter, Outlet } from '@tanstack/react-router';
import { describe, expect, it, vi } from 'vitest';
import { shellRoutes, type ShellRoutesOptions } from './shell-routes.ts';

for (const page of ['./AboutRoute.tsx', './ShortcutsRoute.tsx', './LicencesRoute.tsx', './DocsRoute.tsx', './LegalRoute.tsx']) {
  vi.doMock(page, () => ({ default: () => null }));
}

const LEGAL = legalDocuments('su');

/** The router of the shell's routes under an edition's layout route, at `path`, once it has loaded. */
async function loaded(path: string, options: ShellRoutesOptions = { legal: LEGAL }) {
  const root = createRootRoute();
  const layout = createRoute({ id: '_layout', getParentRoute: () => root, component: Outlet });
  const router = createRouter({
    routeTree: root.addChildren([layout.addChildren(shellRoutes(options).map((route) => route(layout)))]),
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  await router.load();
  return router;
}

describe('shellRoutes', () => {
  it.each(['/about', '/shortcuts', '/licences', '/docs'])('has %s under the layout', async (path) => {
    const router = await loaded(path);
    expect(router.state.matches.map(({ status }) => status)).not.toContain('notFound');
    expect(router.state.matches.map(({ routeId }) => routeId)).toEqual(['__root__', '/_layout', `/_layout${path}`]);
  });

  it("has each of the docs' pages", async () => {
    const router = await loaded('/docs/widgets');
    expect(router.state.matches.at(-1)).toMatchObject({ routeId: '/_layout/docs/$page', params: { page: 'widgets' } });
  });

  it("has the edition's legal documents, and no other", async () => {
    expect(LEGAL.length).toBeGreaterThan(0);
    for (const { path } of LEGAL) {
      const router = await loaded(`/legal/${path}`);
      expect(router.state.matches.at(-1)).toMatchObject({ routeId: '/_layout/legal/$document', params: { document: path }, status: 'success' });
    }
    expect((await loaded('/legal/no-such-document')).state.matches.at(-1)).toMatchObject({ routeId: '/_layout/legal/$document', status: 'notFound' });
  });

  it('has neither the docs nor the legal documents for an edition whose host serves them', async () => {
    for (const path of ['/docs', '/docs/widgets', `/legal/${LEGAL[0]!.path}`]) {
      const router = await loaded(path, { docs: false });
      expect(router.state.matches.map(({ routeId }) => routeId), path).not.toContain(`/_layout${path}`);
      expect(router.state.matches.some(({ routeId }) => routeId.includes('docs') || routeId.includes('legal')), path).toBe(false);
    }
    expect((await loaded('/about', { docs: false })).state.matches.at(-1)).toMatchObject({ routeId: '/_layout/about' });
  });
});
