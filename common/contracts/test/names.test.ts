import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import {
  bucketLabel,
  displayRef,
  displayText,
  isOfficial,
  isOwn,
  isSystemBucket,
  orgLabel,
  parseRef,
  refId,
  refOfRoute,
  refOfText,
  refText,
  routeFor,
  type Ref,
  type Viewer,
} from '../src/names.ts';

// Every form of stored id in use, with its parts, how it reads, and its page
const FORMS: Array<{ id: string; ref: Ref; text: string; origin?: string; route: string }> = [
  {
    id: '_private/double',
    ref: { kind: 'function', org: '_root', bucket: '_private', name: 'double' },
    text: 'double',
    route: '/bricks/double',
  },
  {
    id: '_root.lib/brickutils/txt.uppercase',
    ref: { kind: 'function', org: '_root', bucket: 'lib', environment: 'brickutils', name: 'txt.uppercase' },
    text: 'microquant/brickutils/txt.uppercase',
    origin: 'microquant · brickutils',
    route: '/microquant/brickutils/bricks/txt.uppercase',
  },
  {
    id: '_root.lib/pyodide',
    ref: { kind: 'function', org: '_root', bucket: 'lib', name: 'pyodide' },
    text: 'microquant/pyodide',
    origin: 'microquant',
    route: '/microquant/bricks/pyodide',
  },
  {
    id: 'acme.shared/math.sqrt',
    ref: { kind: 'function', org: 'acme', bucket: 'shared', name: 'math.sqrt' },
    text: 'acme/shared/math.sqrt',
    origin: 'acme · shared',
    route: '/acme/shared/bricks/math.sqrt',
  },
  {
    id: 'acme.shared/prod/math.sqrt',
    ref: { kind: 'function', org: 'acme', bucket: 'shared', environment: 'prod', name: 'math.sqrt' },
    text: 'acme/shared/prod/math.sqrt',
    origin: 'acme · shared · prod',
    route: '/acme/shared/bricks/prod/math.sqrt',
  },
  {
    id: '_root.common/fx.convert',
    ref: { kind: 'function', org: '_root', bucket: 'common', name: 'fx.convert' },
    text: 'common/fx.convert',
    origin: 'common',
    route: '/common/bricks/fx.convert',
  },
  {
    id: 'mq.dagboard.Dagboard/_root/_private/d-42',
    ref: { kind: 'dagboard', org: '_root', bucket: '_private', name: 'd-42' },
    text: 'd-42',
    route: '/dagboards/d-42',
  },
  {
    id: 'mq.dagboard.Dagboard/acme/shared/d-42',
    ref: { kind: 'dagboard', org: 'acme', bucket: 'shared', name: 'd-42' },
    text: 'acme/shared/d-42',
    origin: 'acme · shared',
    route: '/acme/shared/dagboards/d-42',
  },
  {
    id: 'mq.dagboard.Dagboard/_root/common/d-42',
    ref: { kind: 'dagboard', org: '_root', bucket: 'common', name: 'd-42' },
    text: 'common/d-42',
    origin: 'common',
    route: '/common/dagboards/d-42',
  },
];

describe('parseRef', () => {
  it.each(FORMS)('reads $id', ({ id, ref }) => {
    expect(parseRef(id)).toEqual(ref);
  });

  it('reads a temporary brick as its org bucket', () => {
    expect(parseRef('acme._temp/scratch')).toEqual({ kind: 'function', org: 'acme', bucket: '_temp', name: 'scratch' });
  });

  it.each([
    '',
    'double',
    '_private',
    '_private/',
    '_private/a/b',
    'acme/math.sqrt',
    '.shared/math.sqrt',
    'acme./math.sqrt',
    'acme.shared/',
    'acme.shared//math.sqrt',
    'acme.shared/a/b/c',
    'mq.dagboard.Dagboard/acme',
    'mq.dagboard.Dagboard/acme/shared',
    'mq.dagboard.Dagboard/acme/shared/',
    'mq.dagboard.Dagboard//shared/d-42',
  ])('throws for %j', (id) => {
    expect(() => parseRef(id)).toThrow(TypeError);
  });
});

describe('refId', () => {
  it.each(FORMS)('writes $id back', ({ id, ref }) => {
    expect(refId(ref)).toBe(id);
  });
});

describe('isOwn and isOfficial', () => {
  it('tell the viewer’s own and the built-ins apart', () => {
    expect(isOwn(parseRef('_private/double'))).toBe(true);
    expect(isOwn(parseRef('_root.lib/brickutils/txt.uppercase'))).toBe(false);
    expect(isOfficial(parseRef('_root.lib/brickutils/txt.uppercase'))).toBe(true);
    expect(isOfficial(parseRef('acme.lib/math.sqrt'))).toBe(false);
  });

  it('take the root org’s bucket named the viewer’s handle as their own, as the server does', () => {
    const viewer = { handle: 'ada' };
    expect(isOwn(parseRef('_root.ada/double'), viewer)).toBe(true);
    expect(isOwn(parseRef('_root.ada/double'))).toBe(false);
    expect(isOwn(parseRef('_root.bob/double'), viewer)).toBe(false);
    expect(isOwn(parseRef('acme.ada/double'), viewer)).toBe(false);
  });
});

describe('displayRef', () => {
  it.each(FORMS)('reads $id as $text', ({ id, ref, text, origin }) => {
    const shown = displayRef(id);
    expect(shown).toEqual(displayRef(ref));
    expect(shown.text).toBe(text);
    expect(shown.origin).toBe(origin);
    expect(shown.own).toBe(origin === undefined);
    expect(shown.name).toBe(ref.name);
    expect(shown.namespace).toBe(origin?.split(' · ').join('/'));
  });

  it('reads the viewer’s own the same with a handle, and their handle’s bucket as their own', () => {
    expect(displayRef('_private/double', { handle: 'ada' }).text).toBe('double');
    expect(displayRef('_root.ada/double', { handle: 'ada' })).toEqual({ own: true, name: 'double', text: 'double' });
    expect(displayRef('_root.ada/double')).toMatchObject({ own: false, text: 'ada/double', origin: 'ada' });
  });

  it('reads a system bucket as words', () => {
    expect(displayRef('acme._Environment/py311').text).toBe('acme/Environment/py311');
    expect(displayRef('_root._Widgets/chart').origin).toBe('Widgets');
  });

  it('reads the viewer’s own brick in an environment under it', () => {
    const shown = displayRef('_root._private/py313/my.fn');
    expect(shown).toMatchObject({ own: true, namespace: 'py313', text: 'py313/my.fn' });
  });

  it('never shows an underscore name for any form', () => {
    for (const { id } of FORMS) {
      expect(displayRef(id).text).not.toMatch(/_root|_private/);
    }
  });
});

describe('displayText', () => {
  it('reads an id, or gives back one it can’t read', () => {
    expect(displayText('_root.lib/brickutils/txt.uppercase')).toBe('microquant/brickutils/txt.uppercase');
    expect(displayText('not an id')).toBe('not an id');
  });
});

// The shared vectors, which ai-assistant's port in Go checks too
const VECTORS = JSON.parse(readFileSync(new URL('../ai/refs.json', import.meta.url), 'utf8')) as {
  write: Array<{ id: string; viewer?: Viewer; text: string }>;
  read: Array<{ text: string; kind: Ref['kind']; viewer?: Viewer; id: string }>;
  invalid: Array<{ text: string; kind: Ref['kind']; viewer?: Viewer }>;
};

describe('refText and refOfText', () => {
  it.each(VECTORS.write)('write $id as $text for $viewer', ({ id, viewer, text }) => {
    expect(refText(id, viewer)).toBe(text);
    expect(refText(parseRef(id), viewer)).toBe(text);
  });

  it.each(VECTORS.read)('read $text as the $kind $id for $viewer', ({ text, kind, viewer, id }) => {
    expect(refId(refOfText(text, kind, viewer))).toBe(id);
  });

  it.each(VECTORS.invalid)('refuse $text as a $kind', ({ text, kind, viewer }) => {
    expect(() => refOfText(text, kind, viewer)).toThrow(TypeError);
  });

  it('read back what they write, as the same thing to the viewer', () => {
    for (const { id, viewer, text } of VECTORS.write) {
      const ref = parseRef(id);
      const read = refOfText(text, ref.kind, viewer);
      expect(refText(read, viewer)).toBe(text);
      expect(displayRef(read, viewer)).toEqual(displayRef(ref, viewer));
    }
  });

  it('read every stored form, so older clients keep working', () => {
    for (const { id, ref } of FORMS) {
      expect(refOfText(id, ref.kind)).toEqual(ref);
    }
  });

  it('write each form as it reads, with no underscore name, when its buckets are no system buckets', () => {
    for (const { id, text } of FORMS) {
      expect(refText(id)).toBe(text);
      expect(refText(id, { handle: 'ada' })).not.toMatch(/_root|_private|mq\.dagboard/);
    }
  });

  it('keep a bucket’s own name, which bucketLabel’s words would lose', () => {
    expect(displayRef('acme._Environment/py313').text).toBe('acme/Environment/py313');
    expect(refText('acme._Environment/py313')).toBe('acme/_Environment/py313');
  });

  it('say what they refuse', () => {
    expect(() => refOfText('acme/shared/q3/prices', 'dagboard')).toThrow('"acme/shared/q3/prices" doesn\'t name a dagboard');
    expect(() => refOfText('a//b', 'function')).toThrow('"a//b" doesn\'t name a brick or a runtime');
  });
});

describe('routeFor and refOfRoute', () => {
  it.each(FORMS)('open $id at $route, and back', ({ id, ref, route }) => {
    expect(routeFor(id)).toBe(route);
    expect(routeFor(ref)).toBe(route);
    expect(refOfRoute(route)).toEqual(ref);
  });

  it('put the viewer’s own under their handle once they have one', () => {
    const viewer = { handle: 'ada' };
    expect(routeFor('_private/double', viewer)).toBe('/ada/bricks/double');
    expect(routeFor('mq.dagboard.Dagboard/_root/_private/d-42', viewer)).toBe('/ada/dagboards/d-42');
    expect(refOfRoute('/ada/bricks/double', viewer)).toEqual(parseRef('_private/double'));
    expect(refOfRoute('/bricks/double', viewer)).toEqual(parseRef('_private/double'));
    expect(routeFor('_root.ada/double', viewer)).toBe('/ada/bricks/double');
    // Anyone else's handle names the root org's bucket of that name, which isn't the viewer's
    expect(refOfRoute('/bob/bricks/double', viewer)).toEqual(parseRef('_root.bob/double'));
    expect(routeFor('_root.bob/double', viewer)).toBe('/bob/bricks/double');
  });

  it('keep the viewer’s own brick in an environment under it', () => {
    const ref = parseRef('_root._private/py313/my.fn');
    expect(refId(ref)).toBe('_root._private/py313/my.fn');
    expect(routeFor(ref)).toBe('/bricks/py313/my.fn');
    expect(refOfRoute('/bricks/py313/my.fn')).toEqual(ref);
  });

  it("open a published source's dagboards and bricks under its namespace, a repo's URI", () => {
    const dagboard = { kind: 'dagboard', org: '_root', bucket: 'github.com/acme/rates', name: 'FX' } as const;
    const brick = { kind: 'function', org: '_root', bucket: 'gitlab.com/acme/fx/rates', name: 'fx.convert' } as const;
    expect(routeFor(dagboard)).toBe('/github.com/acme/rates/dagboards/FX');
    expect(refOfRoute('/github.com/acme/rates/dagboards/FX')).toEqual(dagboard);
    expect(routeFor(brick)).toBe('/gitlab.com/acme/fx/rates/bricks/fx.convert');
    expect(refOfRoute('/gitlab.com/acme/fx/rates/bricks/fx.convert')).toEqual(brick);
    // A repo whose path has a part named as a page's section
    expect(refOfRoute('/github.com/acme/bricks/dagboards/FX')).toEqual({ ...dagboard, bucket: 'github.com/acme/bricks' });
    expect(refOfRoute('/github.com/dagboards/fx/bricks/fx.convert')).toEqual({ ...brick, bucket: 'github.com/dagboards/fx' });
    // A local source's is its name, a bucket of the root org's
    expect(refOfRoute('/rates/dagboards/FX')).toEqual({ ...dagboard, bucket: 'rates' });
  });

  it('keep the other forms the same with a handle', () => {
    const viewer = { handle: 'ada' };
    for (const { id, ref, route } of FORMS.filter(({ ref }) => !isOwn(ref))) {
      expect(routeFor(id, viewer)).toBe(route);
      expect(refOfRoute(route, viewer)).toEqual(ref);
    }
  });

  // Titles that come in unchecked, from a backup, a source or the MCP endpoint. Not # and a
  // digit, which the open-source export reads as an issue's number and rewrites
  it.each(['Sales #A', 'What if?', '50% off', 'a/b', 'Café ☕', 'a$b+c&d=e', '%41'])(
    'encode each part of the page of the dagboard %j, and read it back',
    (name) => {
      for (const ref of [
        { kind: 'dagboard', org: '_root', bucket: '_private', name },
        { kind: 'dagboard', org: 'acme', bucket: 'shared', name },
        { kind: 'dagboard', org: '_root', bucket: 'github.com/acme/rates', name },
      ] as const) {
        const route = routeFor(ref);
        expect(route).toContain(`/dagboards/${encodeURIComponent(name)}`);
        expect(new URL(route, 'https://example.com').pathname).toBe(route);
        expect(refOfRoute(route)).toEqual(ref);
        expect(refOfRoute(route, { handle: 'ada' })).toEqual(ref);
      }
      const own = { kind: 'dagboard', org: '_root', bucket: '_private', name } as const;
      expect(routeFor(own, { handle: 'ada' })).toBe(`/ada/dagboards/${encodeURIComponent(name)}`);
      expect(refOfRoute(routeFor(own, { handle: 'ada' }), { handle: 'ada' })).toEqual(own);
    },
  );

  it('encode the parts of a brick’s page, and its namespace’s', () => {
    const ref = { kind: 'function', org: 'a b', bucket: 'c#d', environment: 'py?13', name: 'm%.f' } as const;
    expect(routeFor(ref)).toBe('/a%20b/c%23d/bricks/py%3F13/m%25.f');
    expect(refOfRoute('/a%20b/c%23d/bricks/py%3F13/m%25.f')).toEqual(ref);
    expect(routeFor({ ...ref, org: '_root', bucket: '_private' }, { handle: 'a b' })).toBe('/a%20b/bricks/py%3F13/m%25.f');
  });

  it.each([
    '/dagboards/50%',
    '/dagboards/%E0%A4%A',
    '/',
    '/dagboards',
    '/bricks',
    '/bricks/',
    '/bricks/a/b/c',
    '/dagboards/a/b',
    '/microquant/brickutils/dagboards/d-42',
    '/microquant/bricks/a/b',
    '/a/b/c/bricks/x',
    '/github.com//rates/dagboards/x',
    '/acme/shared/bricks/a/b/c',
    '/samples',
  ])('find no ref at %j', (path) => {
    expect(refOfRoute(path)).toBeUndefined();
  });
});

describe('labels', () => {
  it('read the private bucket, the system buckets and the others', () => {
    expect(bucketLabel('_private')).toBe('private');
    expect(bucketLabel('_Environment')).toBe('Environment');
    expect(bucketLabel('_AdminLogs')).toBe('Admin logs');
    expect(bucketLabel('_AiCode')).toBe('AI code');
    expect(bucketLabel('_OrgSettings')).toBe('Org settings');
    expect(bucketLabel('shared')).toBe('shared');
  });

  it('tell the system buckets apart', () => {
    expect(isSystemBucket('_Environment')).toBe(true);
    expect(isSystemBucket('_AiCode')).toBe(true);
    expect(isSystemBucket('_private')).toBe(false);
    expect(isSystemBucket('shared')).toBe(false);
  });

  it('read the root org as Global', () => {
    expect(orgLabel('_root')).toBe('Global');
    expect(orgLabel('acme')).toBe('acme');
  });
});
