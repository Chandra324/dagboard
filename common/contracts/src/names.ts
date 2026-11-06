// One naming layer for both editions: what a stored id names, how it reads
// to the person viewing it, and the page it opens at. Stored ids keep their forms:
// `_private/<name>`, `_root.lib/<library>/<module.path>`, `<org>.<bucket>/[<environment>/]<path>`
// and `mq.dagboard.Dagboard/<org>/<bucket>/<id>`. People never see their underscore names:
// - the viewer's own things show with no namespace, `double`, at bare pages, `/bricks/double`,
//   or under the viewer's handle, `/<handle>/bricks/double`, once they have one,
//   which also names their bucket, as `_private` does;
// - the app's built-ins show under the official namespace, `microquant/brickutils/txt.uppercase`,
//   at `/microquant/brickutils/bricks/txt.uppercase`;
// - an org's show under it, `acme/shared/math.sqrt`, read "acme · shared", at
//   `/acme/shared/bricks/math.sqrt`;
// - system buckets, such as `_Environment`, are never listed, and read as words, "Environment".
// What people and the AI write, such as `double` or `acme/shared/math.sqrt`, reads back to a
// stored id (refText and refOfText).
// An edition supplies only the viewer.

/** The root org, whose private bucket holds each user's own things. */
export const ROOT_ORG = '_root';

/** Each user's own bucket, an alias that the server resolves for the user calling. It's always the root org's. */
export const PRIVATE_BUCKET = '_private';

/** The root org's bucket of the app's built-in libraries: `_root.lib/<library>/<module.path>`. */
export const LIBRARY_BUCKET = 'lib';

/** The namespace that the app's built-ins show under. */
export const OFFICIAL_NAMESPACE = 'microquant';

/** The resource type that leads a dagboard's id. */
export const DAGBOARD_TYPE = 'mq.dagboard.Dagboard';

/** The parts of a stored id. */
export interface Ref {
  /** A function, that is a brick or a runtime, or a dagboard. */
  kind: 'function' | 'dagboard';
  org: string;
  bucket: string;
  /** The environment of a function in a repository, such as a library's: `brickutils` in `_root.lib/brickutils/txt.uppercase`. */
  environment?: string;
  /** A brick's module path, a runtime's name, or a dagboard's id. */
  name: string;
}

/** The person viewing: their handle, which multi-user's users may have, and a local workspace doesn't. */
export interface Viewer {
  handle?: string;
}

/** How a ref reads to its viewer. */
export interface DisplayRef {
  /** Whether it's the viewer's own, which shows with no namespace. */
  own: boolean;
  /** The namespace it shows under, such as `microquant/brickutils` or `acme/shared`; none for the viewer's own. */
  namespace?: string;
  /** What it's called there: a brick's module path, a runtime's name, or a dagboard's id. */
  name: string;
  /** The namespace and the name as one: `double`, `microquant/brickutils/txt.uppercase` or `acme/shared/math.sqrt`. */
  text: string;
  /** Where it's from, as a label beside its name: "microquant · brickutils" or "acme · shared"; none for the viewer's own. */
  origin?: string;
}

/**
 * The parts of a stored id, in any form in use: `_private/<name>`, `<org>.<bucket>/<path>`,
 * `<org>.<bucket>/<environment>/<path>`, such as `_root.lib/<library>/<module.path>`, and
 * `mq.dagboard.Dagboard/<org>/<bucket>/<id>`. A runtime's id, `<org>.<bucket>/<name>`, reads as a
 * function's. Throws a TypeError for any other id.
 */
export function parseRef(id: string): Ref {
  const parts = id.split('/');
  if (parts[0] === DAGBOARD_TYPE) {
    const [, org = '', bucket = '', ...rest] = parts;
    if (org !== '' && bucket !== '' && rest.length > 0 && rest.join('/') !== '') {
      return { kind: 'dagboard', org, bucket, name: rest.join('/') };
    }
  } else if (parts[0] === PRIVATE_BUCKET) {
    if (parts.length === 2 && parts[1] !== '') {
      return { kind: 'function', org: ROOT_ORG, bucket: PRIVATE_BUCKET, name: parts[1]! };
    }
  } else {
    const dot = parts[0]!.indexOf('.');
    const org = parts[0]!.slice(0, dot);
    const bucket = parts[0]!.slice(dot + 1);
    if (dot > 0 && bucket !== '' && parts.every((part) => part !== '')) {
      if (parts.length === 2) {
        return { kind: 'function', org, bucket, name: parts[1]! };
      }
      if (parts.length === 3) {
        return { kind: 'function', org, bucket, environment: parts[1]!, name: parts[2]! };
      }
    }
  }
  throw new TypeError(`${JSON.stringify(id)} isn't the id of a brick, a runtime or a dagboard`);
}

/** The stored id of `ref`, the reverse of parseRef: the viewer's own functions are `_private/<name>`, but one in an environment. */
export function refId(ref: Ref): string {
  if (ref.kind === 'dagboard') {
    return `${DAGBOARD_TYPE}/${ref.org}/${ref.bucket}/${ref.name}`;
  }
  if (isOwn(ref) && ref.environment === undefined) {
    return `${PRIVATE_BUCKET}/${ref.name}`;
  }
  return `${ref.org}.${ref.bucket}/${ref.environment === undefined ? '' : `${ref.environment}/`}${ref.name}`;
}

/**
 * Whether `ref` is in the viewer's own bucket: the private bucket, or the root org's bucket named
 * the viewer's handle, which the server resolves to theirs as it does `_private`.
 */
export const isOwn = (ref: Pick<Ref, 'org' | 'bucket'>, viewer: Viewer = {}): boolean =>
  ref.org === ROOT_ORG && (ref.bucket === PRIVATE_BUCKET || (viewer.handle !== undefined && ref.bucket === viewer.handle));

/** Whether `ref` is one of the app's built-ins. */
export const isOfficial = (ref: Pick<Ref, 'org' | 'bucket'>): boolean => ref.org === ROOT_ORG && ref.bucket === LIBRARY_BUCKET;

/** Whether `bucket` is one the system keeps, such as `_Environment`, which lists leave out. The private bucket isn't one. */
export const isSystemBucket = (bucket: string): boolean => bucket.startsWith('_') && bucket !== PRIVATE_BUCKET;

/**
 * How a bucket reads: "private" for the private bucket, a system bucket as the words of its name,
 * "Admin logs" for `_AdminLogs` and "AI code" for `_AiCode`, and any other as its name. An edition
 * that has better names for its system buckets, as multi-user's admin pages do, gives them itself:
 * the single-user edition ships none of multi-user's names.
 */
export function bucketLabel(bucket: string): string {
  if (bucket === PRIVATE_BUCKET) return 'private';
  if (!isSystemBucket(bucket)) return bucket;
  const words = bucket.slice(1).split(/(?=[A-Z])/).filter(Boolean);
  return words
    .map((word, i) => (word === 'Ai' ? 'AI' : i === 0 ? word : word.toLowerCase()))
    .join(' ');
}

/** How a group of things by their org reads, as the dagboard list groups them: the root org, which names nobody, as "Global". */
export const orgLabel = (org: string): string => (org === ROOT_ORG ? 'Global' : org);

/** How `ref`, or the stored id `ref`, reads to `viewer`. Throws a TypeError for an id that parseRef can't read. */
export function displayRef(ref: Ref | string, viewer: Viewer = {}): DisplayRef {
  const parsed = typeof ref === 'string' ? parseRef(ref) : ref;
  const parts = namespaceOf(parsed, viewer);
  const namespace = parts.length > 0 ? parts.join('/') : undefined;
  return {
    own: isOwn(parsed, viewer),
    ...(namespace !== undefined && { namespace, origin: parts.join(' · ') }),
    name: parsed.name,
    text: namespace === undefined ? parsed.name : `${namespace}/${parsed.name}`,
  };
}

/** How the stored id `id` reads to `viewer`, as text, or `id` itself when parseRef can't read it. */
export function displayText(id: string, viewer: Viewer = {}): string {
  try {
    return displayRef(id, viewer).text;
  } catch {
    return id;
  }
}

// The parts of a ref's namespace: none for the viewer's own, but its environment; `microquant` and the library for a
// built-in; the bucket for the root org's other buckets, since the root org names nobody; and the
// org and the bucket for any other org's. A function in a repository's environment adds it.
function namespaceOf(ref: Ref, viewer: Viewer): string[] {
  if (isOwn(ref, viewer)) {
    return ref.environment === undefined ? [] : [ref.environment];
  }
  const parts = isOfficial(ref) ? [OFFICIAL_NAMESPACE] : ref.org === ROOT_ORG ? [bucketLabel(ref.bucket)] : [ref.org, bucketLabel(ref.bucket)];
  return ref.environment === undefined ? parts : [...parts, ref.environment];
}

/**
 * The page of `ref` for `viewer`: `/bricks/<name>` and `/dagboards/<id>` for the viewer's own,
 * under `/<handle>` once they have one; `/microquant/<library>/bricks/<module.path>` for a
 * built-in; and `/<org>/<bucket>/bricks/[<environment>/]<path>` or `/<org>/<bucket>/dagboards/<id>`
 * for an org's, with the root org's buckets as `/<bucket>/…`, such as a single-user source's, whose
 * bucket is its namespace, `/github.com/acme/rates/dagboards/<id>` for a published one. Each
 * part is encoded, so a name with `#`, `?`, `%` or `/` stays one part of the path, and a
 * namespace's `/` stays between its parts.
 */
export function routeFor(ref: Ref | string, viewer: Viewer = {}): string {
  const parsed = typeof ref === 'string' ? parseRef(ref) : ref;
  const section = parsed.kind === 'dagboard' ? 'dagboards' : 'bricks';
  const name = encodeURIComponent(parsed.name);
  const environment = parsed.environment === undefined ? '' : `/${encodeURIComponent(parsed.environment)}`;
  if (isOwn(parsed, viewer)) {
    return `${viewer.handle === undefined ? '' : `/${encodeURIComponent(viewer.handle)}`}/${section}${environment}/${name}`;
  }
  if (isOfficial(parsed)) {
    return `/${OFFICIAL_NAMESPACE}${environment}/${section}/${name}`;
  }
  return `${parsed.org === ROOT_ORG ? '' : `/${encodeURIComponent(parsed.org)}`}/${encodedPath(parsed.bucket)}/${section}${environment}/${name}`;
}

/**
 * `path` with each of its parts encoded, as routeFor writes them: for the parts of a page's path that
 * a router's params give decoded, such as a splat's, before refOfRoute reads them.
 */
export const encodedPath = (path: string): string => path.split('/').map(encodeURIComponent).join('/');

/**
 * The ref of the page at `path`, the reverse of routeFor, or undefined for a path that isn't a
 * brick's or a dagboard's page. `path` has no query, and its parts are encoded, as routeFor writes
 * them and a URL's path has them: a part that isn't, such as `50%`, names no page.
 */
export function refOfRoute(path: string, viewer: Viewer = {}): Ref | undefined {
  const parts = decodedParts(path.replace(/^\//, ''));
  if (parts === undefined) {
    return undefined;
  }
  // The page's section is the last part but one, or two for a brick in an environment, so a
  // namespace may have a part of that name, as a repo can
  const at = [parts.length - 2, parts.length - 3].find((i) => i >= 0 && (parts[i] === 'bricks' || parts[i] === 'dagboards'));
  if (at === undefined) {
    return undefined;
  }
  const kind = parts[at] === 'dagboards' ? 'dagboard' : 'function';
  const namespace = parts.slice(0, at);
  const rest = parts.slice(at + 1);
  if (rest.length === 0 || rest.some((part) => part === '')) {
    return undefined;
  }
  const own = namespace.length === 0 || (namespace.length === 1 && namespace[0] === viewer.handle);
  if (own) {
    return ownPageRef(kind, rest);
  }
  if (namespace[0] === OFFICIAL_NAMESPACE) {
    return officialPageRef(kind, namespace, rest);
  }
  const bucket = namespaceBucket(namespace);
  return bucket === undefined ? undefined : bucketPageRef(kind, bucket, rest);
}

type PageKind = Ref['kind'];

// The viewer's own page: `<name>`, or `<environment>/<name>` for a brick
function ownPageRef(kind: PageKind, rest: readonly string[]): Ref | undefined {
  if (rest.length === 1) {
    return { kind, org: ROOT_ORG, bucket: PRIVATE_BUCKET, name: rest[0]! };
  }
  if (kind === 'function' && rest.length === 2) {
    return { kind, org: ROOT_ORG, bucket: PRIVATE_BUCKET, environment: rest[0]!, name: rest[1]! };
  }
  return undefined;
}

// A page under the official namespace: `microquant`, or `microquant/<environment>` for a brick
function officialPageRef(kind: PageKind, namespace: readonly string[], rest: readonly string[]): Ref | undefined {
  if (rest.length !== 1) {
    return undefined;
  }
  if (namespace.length === 1) {
    return { kind, org: ROOT_ORG, bucket: LIBRARY_BUCKET, name: rest[0]! };
  }
  if (kind === 'function' && namespace.length === 2) {
    return { kind, org: ROOT_ORG, bucket: LIBRARY_BUCKET, environment: namespace[1]!, name: rest[0]! };
  }
  return undefined;
}

/**
 * The org and bucket a page's namespace names: one part is the root org's bucket, two are an org
 * and its bucket, and three or more, from a host's name, are the root org's bucket of a published
 * source's namespace, a repo's URI.
 */
function namespaceBucket(namespace: readonly string[]): { org: string; bucket: string } | undefined {
  if (namespace.length === 1) {
    return { org: ROOT_ORG, bucket: namespace[0]! };
  }
  if (namespace.length === 2) {
    return { org: namespace[0]!, bucket: namespace[1]! };
  }
  if (namespace[0]!.includes('.') && namespace.every((part) => part !== '')) {
    return { org: ROOT_ORG, bucket: namespace.join('/') };
  }
  return undefined;
}

// A page in an org's bucket: `<name>`, or `<environment>/<name>` for a brick
function bucketPageRef(kind: PageKind, { org, bucket }: { org: string; bucket: string }, rest: readonly string[]): Ref | undefined {
  if (rest.length === 1) {
    return { kind, org, bucket, name: rest[0]! };
  }
  if (kind === 'function' && rest.length === 2) {
    return { kind, org, bucket, environment: rest[0]!, name: rest[1]! };
  }
  return undefined;
}

// The parts of `path`, each decoded, or undefined when one isn't encoded as a URL's part is
function decodedParts(path: string): string[] | undefined {
  try {
    return path.split('/').map(decodeURIComponent);
  } catch {
    return undefined;
  }
}

/**
 * How `ref`, or the stored id `ref`, is written in text that people and the AI write and read back
 * with refOfText: `double` for the viewer's own; `microquant/pyodide` and
 * `microquant/brickutils/txt.uppercase` for the built-ins; `<bucket>/<name>` for the root org's
 * other buckets; and `<org>/<bucket>/<name>` or `<org>/<bucket>/<environment>/<path>` for an org's.
 * A dagboard's is the same with its id. Buckets keep their names, `acme/_Environment/py313`, since
 * bucketLabel's words can't be read back. A ref that would read back as another is written as its
 * stored id: the viewer's own in an environment while they have no handle, `<handle>/<environment>/<path>`
 * once they do, and the root org's other buckets with an environment. Throws a TypeError for an id
 * that parseRef can't read.
 */
export function refText(ref: Ref | string, viewer: Viewer = {}): string {
  const parsed = typeof ref === 'string' ? parseRef(ref) : ref;
  const text = textParts(parsed, viewer).join('/');
  const read = text === '' ? undefined : readText(text, parsed.kind, viewer);
  return read !== undefined && sameRef(read, parsed, viewer) ? text : refId(parsed);
}

/**
 * The ref that `text` names to `viewer`, the reverse of refText, as a `kind` the text can't say
 * itself. It reads the stored ids too, which older clients write: a first part with a dot, such as
 * `_root.lib/pyodide`, `_private/<name>` or `mq.dagboard.Dagboard/<org>/<bucket>/<id>`. Otherwise
 * one part is the viewer's own; `microquant` first, a built-in; the viewer's handle first, their
 * own; and two, three or four parts `<bucket>/<name>` in the root org, `<org>/<bucket>/<name>` and
 * `<org>/<bucket>/<environment>/<path>`. Throws a TypeError for text that names nothing of `kind`.
 */
export function refOfText(text: string, kind: Ref['kind'], viewer: Viewer = {}): Ref {
  const ref = readText(text, kind, viewer);
  if (ref === undefined) {
    throw new TypeError(`${JSON.stringify(text)} doesn't name ${kind === 'dagboard' ? 'a dagboard' : 'a brick or a runtime'}`);
  }
  return ref;
}

// The ref that text names, as refOfText reads it, or undefined.
function readText(text: string, kind: Ref['kind'], viewer: Viewer): Ref | undefined {
  const parts = text.split('/');
  if (parts.length > 1 && (parts[0] === DAGBOARD_TYPE || parts[0] === PRIVATE_BUCKET || parts[0]!.includes('.'))) {
    let stored: Ref;
    try {
      stored = parseRef(text);
    } catch {
      return undefined;
    }
    // A dagboard may be written as a function's stored id, `<org>.<bucket>/<id>`, as favourites are
    return stored.kind === kind ? stored : kind === 'dagboard' && stored.environment === undefined ? { ...stored, kind } : undefined;
  }
  return shortRef(parts, kind, viewer);
}

// The parts of a ref's text, as refText writes them, or none when it has no short form.
function textParts(ref: Ref, viewer: Viewer): string[] {
  const path = ref.environment === undefined ? [ref.name] : [ref.environment, ref.name];
  if (isOwn(ref, viewer)) {
    return ref.environment === undefined ? [ref.name] : viewer.handle === undefined ? [] : [viewer.handle, ...path];
  }
  if (isOfficial(ref)) {
    return [OFFICIAL_NAMESPACE, ...path];
  }
  return ref.org === ROOT_ORG ? [ref.bucket, ...path] : [ref.org, ref.bucket, ...path];
}

// The ref of text in its short form, split into its parts, or undefined when it names nothing.
function shortRef(parts: string[], kind: Ref['kind'], viewer: Viewer): Ref | undefined {
  if (parts.some((part) => part === '')) {
    return undefined;
  }
  const [first, ...rest] = parts as [string, ...string[]];
  // the parts after a namespace: a name, or an environment and a path, which only functions have
  const at = (org: string, bucket: string, after: string[]): Ref | undefined =>
    after.length === 1
      ? { kind, org, bucket, name: after[0]! }
      : after.length === 2 && kind === 'function'
        ? { kind, org, bucket, environment: after[0]!, name: after[1]! }
        : undefined;
  if (rest.length === 0) {
    return { kind, org: ROOT_ORG, bucket: PRIVATE_BUCKET, name: first };
  }
  if (first === OFFICIAL_NAMESPACE) {
    return at(ROOT_ORG, LIBRARY_BUCKET, rest);
  }
  if (first === viewer.handle) {
    return at(ROOT_ORG, PRIVATE_BUCKET, rest);
  }
  if (rest.length === 1) {
    return { kind, org: ROOT_ORG, bucket: first, name: rest[0]! };
  }
  return at(first, rest[0]!, rest.slice(1));
}

// Whether a and b are the same to the viewer: their own buckets are one.
const sameRef = (a: Ref, b: Ref, viewer: Viewer): boolean =>
  a.kind === b.kind &&
  a.name === b.name &&
  a.environment === b.environment &&
  ((a.org === b.org && a.bucket === b.bucket) || (isOwn(a, viewer) && isOwn(b, viewer)));
