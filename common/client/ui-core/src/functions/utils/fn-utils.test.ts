import { describe, expect, it } from 'vitest';

import type { Scope } from '../../core/tenant/scope.ts';
import {
  functionIdOf,
  functionNameToInfo,
  missingFunctionMessage,
} from './fn-utils.ts';

describe('missingFunctionMessage', () => {
  it("says a library's brick isn't in its library, which may be older, in display names", () => {
    expect(missingFunctionMessage('_root.lib/examples/db.sqlite.query')).toBe(
      'Logic Brick "microquant/examples/db.sqlite.query" isn\'t in its library here, which may be older than this dagboard'
    );
    expect(missingFunctionMessage('acme.shared/examples/upper')).toBe(
      'Logic Brick "acme/shared/examples/upper" isn\'t in its library here, which may be older than this dagboard'
    );
  });

  it('says any other function no longer exists', () => {
    expect(missingFunctionMessage('_private/my.upper')).toBe(
      'Logic Brick "my.upper" no longer exists'
    );
  });
});

describe("a source's brick, in the single-user edition", () => {
  const SCOPE: Scope = {
    org: 'local',
    rootOrg: 'local',
    privateBucket: 'mine',
    links: {
      home: () => '/',
      dashboards: () => '/dagboards',
      dashboard: () => '/',
      storedDashboard: () => '/',
      function: () => '/',
      pagePath: (pathname) => pathname,
    },
  };

  it("reads as its source's namespace and module path, a local source's or a published one's", () => {
    expect(functionNameToInfo('rates/fx.convert', SCOPE)).toEqual({
      type: 'source',
      org: 'local',
      bucket: 'rates',
      name: 'fx.convert',
    });
    expect(functionNameToInfo('github.com/acme/rates/fx.convert', SCOPE)).toEqual({
      type: 'source',
      org: 'local',
      bucket: 'github.com/acme/rates',
      name: 'fx.convert',
    });
  });

  it('has its id back, as the other forms do', () => {
    for (const id of [
      'rates/fx.convert',
      'gitlab.com/acme/fx/rates/fx.convert',
      'mine/double',
      'acme.shared/math.sqrt',
    ]) {
      expect(functionIdOf(functionNameToInfo(id, SCOPE), SCOPE)).toBe(id);
    }
  });

  it("isn't any other id", () => {
    for (const id of ['a/b/c', 'Rates/fx.convert', 'github.com//fx.convert', 'rates/']) {
      expect(() => functionNameToInfo(id, SCOPE), id).toThrow('Invalid Logic Brick name format.');
    }
  });
});
