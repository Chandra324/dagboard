// What Replace brick… offers in place of a node's brick: the brick in its library's other
// environments, the user's own copy of a library's brick, and every other brick of its kind, ranked by how
// many of the node's slots map; and View changes' line diff.
import { PRIVATE_BUCKET, ROOT_ORG } from '@microquant/contracts/names';
import type { FunctionMetadataJson } from '@microquant/contracts/shared/faasd';
import { describe, expect, it } from 'vitest';

import type { Scope } from '../../../../core/tenant/scope.ts';
import { linesUp } from '../FunctionSyncAlert.tsx';
import { functionNodeOf } from '../function/Selection.tsx';
import { lineDiff, MAX_DIFF_LINES } from './line-diff.ts';
import { replaceOptions } from './replace-options.ts';

const SCOPE: Scope = {
  org: 'local',
  rootOrg: 'local',
  privateBucket: 'mine',
  links: {
    home: () => '/',
    dashboards: () => '/dashboards',
    dashboard: (_org, bucket, dashboardId) =>
      `/dashboards/${bucket}/${dashboardId}`,
    storedDashboard: (_org, bucket, dashboardId) =>
      `/dashboards/${bucket}/${dashboardId}`,
    function: (fnInfo) => `/functions/${fnInfo.bucket}/${fnInfo.name}`,
    pagePath: (pathname) => pathname,
  },
};

const FLOATS = { series: { container: 'SERIES', values: 'FLOAT' } } as const;
const INT = { scalar: 'INT' } as const;
const brick = (
  inputs: Record<string, object>,
  outputs: Record<string, object> = { '': FLOATS },
  kind?: 'link'
): FunctionMetadataJson =>
  ({
    doc: '',
    inputs: Object.entries(inputs).map(([name, dataType]) => ({
      name,
      spec: { dataType },
    })),
    outputs: Object.entries(outputs).map(([name, dataType]) => ({
      name,
      dataType,
    })),
    ...(kind && { kind }),
  }) as FunctionMetadataJson;

// `stats.fit` takes prices and a window; `next` renamed prices to series. A `vNN` sub-package is
// another brick, not a version
const FIT = brick({ prices: FLOATS, window: INT });
const ITEMS: Record<string, FunctionMetadataJson> = {
  'local.lib/examples/stats.fit': FIT,
  'local.lib/next/stats.fit': brick({ series: FLOATS, window: INT }),
  'local.lib/examples/v02.stats.fit': brick({ series: FLOATS }),
  'local.lib/older/stats.fit': FIT,
  'mine/stats.fit': FIT,
  'mine/zscore': brick({ prices: FLOATS }),
  'mine/label': brick(
    { text: { scalar: 'STRING' } },
    { '': { scalar: 'STRING' } }
  ),
  'mine/fx': brick({ prices: FLOATS, window: INT }, undefined, 'link'),
};
const NODE = functionNodeOf('local.lib/examples/stats.fit', FIT);

describe("Replace brick…'s options", () => {
  const options = replaceOptions(NODE, ITEMS, SCOPE);
  const ids = (list: { id: string }[]) => list.map(({ id }) => id);

  it("lists the same path in the library's other environments as the brick's other versions", () => {
    expect(ids(options.versions)).toEqual([
      'local.lib/next/stats.fit',
      'local.lib/older/stats.fit',
    ]);
  });

  it("offers the user's own brick of the same path for a library's", () => {
    expect(ids(options.own)).toEqual(['mine/stats.fit']);
  });

  it('ranks every other brick of its kind by how many slots map, and leaves out the brick itself and Link Bricks', () => {
    expect(
      options.others.map(({ id, mapped, slots }) => ({ id, mapped, slots }))
    ).toEqual([
      { id: 'local.lib/examples/v02.stats.fit', mapped: 2, slots: 3 },
      { id: 'mine/zscore', mapped: 2, slots: 3 },
      { id: 'mine/label', mapped: 0, slots: 3 },
    ]);
  });

  it("gives each option the node it would put in the brick's place", () => {
    expect(options.versions[0]!.node).toMatchObject({
      functionId: 'local.lib/next/stats.fit',
      inputs: [{ name: 'series' }, { name: 'window' }],
    });
    expect(options.versions[0]!.mapped).toBe(3);
  });

  it("offers a vNN sub-package's brick no versions, and an own brick no versions or own copy", () => {
    const v02 = functionNodeOf(
      'local.lib/examples/v02.stats.fit',
      ITEMS['local.lib/examples/v02.stats.fit']!
    );
    expect(ids(replaceOptions(v02, ITEMS, SCOPE).versions)).toEqual([]);
    const own = replaceOptions(
      functionNodeOf('mine/stats.fit', FIT),
      ITEMS,
      SCOPE
    );
    expect(own.own).toEqual([]);
    expect(ids(own.versions)).toEqual([]);
  });
});

describe("Replace brick…'s options in the multi-user edition", () => {
  const MU: Scope = {
    ...SCOPE,
    org: 'acme',
    rootOrg: ROOT_ORG,
    privateBucket: PRIVATE_BUCKET,
  };
  // What the user's listing has, another org's among them, and what other orgs share with them
  const LISTED: Record<string, FunctionMetadataJson> = {
    '_root.lib/examples/stats.fit': FIT,
    'acme.shared/stats.fit': FIT,
    'beta.shared/stats.fit': FIT,
    'beta.shared/prod/zscore': brick({ prices: FLOATS }),
  };
  const SHARED: Record<string, FunctionMetadataJson> = {
    'gamma.models/prod/stats.fit': FIT,
    'gamma.models/staging/stats.fit': FIT,
    'gamma.models/stats.fit': FIT,
  };
  const ids = (list: { id: string }[]) => list.map(({ id }) => id);

  it("offers the org's bricks, the libraries' and those shared with the user, and not another org's it doesn't share", () => {
    const options = replaceOptions(
      functionNodeOf('_root.lib/examples/stats.fit', FIT),
      LISTED,
      MU,
      SHARED
    );
    expect(ids(options.own)).toEqual(['acme.shared/stats.fit']);
    expect(ids(options.others)).toEqual([
      'gamma.models/prod/stats.fit',
      'gamma.models/staging/stats.fit',
      'gamma.models/stats.fit',
    ]);
    expect(options.sharedBy).toBeUndefined();
  });

  it("names the org that shares the node's brick, offers the versions it shares, and no brick of its as the user's own copy", () => {
    const options = replaceOptions(
      functionNodeOf('gamma.models/prod/stats.fit', FIT),
      LISTED,
      MU,
      SHARED
    );
    expect(options.sharedBy).toBe('gamma');
    expect(ids(options.versions)).toEqual(['gamma.models/staging/stats.fit']);
    expect(ids(options.own)).toEqual(['acme.shared/stats.fit']);
  });
});

describe("View changes' line diff", () => {
  it("marks the lines only the old brick has with -, the new one's with +, and the common ones with two spaces", () => {
    expect(
      lineDiff(
        'def fit(prices):\n    return prices\n',
        'def fit(series):\n    return series\n'
      )
    ).toBe(
      [
        '- def fit(prices):',
        '-     return prices',
        '+ def fit(series):',
        '+     return series',
        '  ',
      ].join('\n')
    );
    expect(lineDiff('a\nb\nc', 'a\nc\nd')).toBe(
      ['  a', '- b', '  c', '+ d'].join('\n')
    );
  });

  it("doesn't compare code longer than it can", () => {
    expect(lineDiff('x\n'.repeat(MAX_DIFF_LINES + 1), 'y')).toBeUndefined();
  });
});

describe("the out-of-sync fix's check", () => {
  it('lines up where each slot keeps its name and type, whatever the brick adds', () => {
    const more = functionNodeOf(
      'x',
      brick({ prices: FLOATS, window: INT, ddof: INT })
    );
    expect(linesUp(NODE, more)).toBe(true);
    expect(
      linesUp(NODE, functionNodeOf('x', brick({ series: FLOATS, window: INT })))
    ).toBe(false);
    expect(
      linesUp(
        NODE,
        functionNodeOf('x', brick({ prices: FLOATS, window: FLOATS }))
      )
    ).toBe(false);
  });
});
