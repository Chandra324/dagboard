// The app's links: pages with no org segment, at @microquant/contracts/names' routes,
// which name no _private or _root.
import { functionNameToInfo } from '@microquant/ui-core/functions/utils/fn-utils.ts';
import { describe, expect, it } from 'vitest';
import { refOfRoute } from '@microquant/contracts/names';
import { APP_LINKS, APP_SCOPE, brickIdOf, brickIdOfRef } from '../src/scope.ts';

/** A brick's page, from its id, as ui-core builds it. */
const brickPage = (id: string) => APP_LINKS.function(functionNameToInfo(id, APP_SCOPE));

describe("the app's links", () => {
  it('name no org, and open the user’s own dagboards at their ids', () => {
    expect(APP_LINKS.home()).toBe('/');
    expect(APP_LINKS.home('_root')).toBe('/');
    expect(APP_LINKS.dashboards()).toBe('/dagboards');
    expect(APP_LINKS.dashboard(undefined, '_private', 'prices')).toBe('/dagboards/prices');
    expect(APP_LINKS.dashboard('_root', '_private', 'prices')).toBe('/dagboards/prices');
    expect(APP_LINKS.storedDashboard('_root', '_private', 'prices')).toBe('/dagboards/prices');
    expect(APP_LINKS.storedDashboard('_root', 'shared', 'prices')).toBe('/shared/dagboards/prices');
  });

  it('open a brick at its route, and the user’s own at its name', () => {
    expect(brickPage('_private/double')).toBe('/bricks/double');
    expect(brickPage('_root.lib/brickutils/txt.uppercase')).toBe('/microquant/brickutils/bricks/txt.uppercase');
    // A brick of another namespace, which the monoserver doesn't have, keeps it
    expect(brickPage('acme.shared/double')).toBe('/acme/shared/bricks/double');
    expect(brickPage('acme.shared/python/stats.mean')).toBe('/acme/shared/bricks/python/stats.mean');
    // A new brick, which the brick route opens empty
    expect(brickPage('_private/_new')).toBe('/bricks/_new');
  });

  it("open a source's dagboards and bricks under its namespace, and read its bricks' ids back", () => {
    expect(APP_LINKS.storedDashboard('_root', 'rates', 'FX')).toBe('/rates/dagboards/FX');
    expect(APP_LINKS.storedDashboard('_root', 'github.com/acme/rates', 'FX')).toBe('/github.com/acme/rates/dagboards/FX');
    for (const [id, page] of [
      ['rates/fx.convert', '/rates/bricks/fx.convert'],
      ['github.com/acme/rates/fx.convert', '/github.com/acme/rates/bricks/fx.convert'],
      ['_private/double', '/bricks/double'],
      ['_root.lib/brickutils/txt.uppercase', '/microquant/brickutils/bricks/txt.uppercase'],
    ] as const) {
      expect(brickPage(id)).toBe(page);
      expect(brickIdOfRef(refOfRoute(page)!)).toBe(id);
    }
    expect(APP_LINKS.pagePath('/rates/bricks/fx.convert')).toBe('/functions/rates/fx.convert');
  });

  it('tell ui-core which page is open, as studio’s paths name it', () => {
    expect(APP_LINKS.pagePath('/dagboards')).toBe('/dashboards');
    expect(APP_LINKS.pagePath('/dagboards/prices')).toBe('/dashboards/_private/prices');
    expect(APP_LINKS.pagePath('/shared/dagboards/prices')).toBe('/dashboards/shared/prices');
    expect(APP_LINKS.pagePath('/bricks/double')).toBe('/functions/_private/double');
    expect(APP_LINKS.pagePath('/microquant/brickutils/bricks/txt.uppercase')).toBe('/functions/_root.lib/brickutils/txt.uppercase');
    expect(APP_LINKS.pagePath('/samples')).toBe('/samples');
  });

  it('read the earlier /functions/<path> pages’ bricks, to redirect them', () => {
    expect(brickIdOf('_private/double')).toBe('_private/double');
    expect(brickIdOf('brickutils/txt.uppercase')).toBe('_root.lib/brickutils/txt.uppercase');
    expect(brickIdOf('_root.lib/brickutils/txt.uppercase')).toBe('_root.lib/brickutils/txt.uppercase');
    expect(brickIdOf('acme.shared/python/stats.mean')).toBe('acme.shared/python/stats.mean');
  });
});
