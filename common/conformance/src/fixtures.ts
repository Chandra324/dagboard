// Loads the mq-init fixtures the way mq-init's test.sh does. They are read at run time, never
// imported. This package's fixtures folder holds those single-user shares with multi-user:
// mq-init's own folder has them too, with the enterprise-only ones and the smoke runs' list.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { User } from './target.ts';

/** This package's fixtures folder, the source of truth of the fixtures both editions share. */
export const DEFAULT_FIXTURES = fileURLToPath(new URL('../fixtures', import.meta.url));

export interface Fixture {
  /** The fixture's number, as a string: test.sh matches it as one. */
  n: string;
  /** `<pkg.Service>/<Method>`, from the request's file name. */
  method: string;
  /** The request file's name. */
  file: string;
  /** The request body, with `.py` sources substituted. */
  request: unknown;
  /** The recorded response (`<n>.resp.json`), if any. */
  response?: unknown;
  /** The expected error (`<n>.err.json`), if any. */
  error?: unknown;
  /** The path of the jq filter (`<n>.filter.jq`) applied to a response before comparing, if any. */
  filter?: string;
  /** Who makes the call (`<n>.user`), if not admin. */
  user?: User;
}

const isFile = (path: string): boolean => existsSync(path) && statSync(path).isFile();
const readJson = (path: string): unknown => JSON.parse(readFileSync(path, 'utf8'));

// sort -n reads a field's leading number, and counts a field without one as 0
const leadingNumber = (name: string): number => Number(/^\s*(-?\d+)/.exec(name.split('.')[0])?.[1] ?? 0);

/**
 * The request files in `dir`, in the order test.sh runs them (test.sh:51): names that grep
 * matches with `.req.` and `.json`, as regular expressions, sorted by their first field as a
 * number. Ties fall back to the whole name, as sort's last-resort comparison does.
 */
export function requestFiles(dir: string): string[] {
  return readdirSync(dir)
    .filter((name) => !name.startsWith('.') && /.req./.test(name) && /.json/.test(name))
    .sort((a, b) => leadingNumber(a) - leadingNumber(b) || (a < b ? -1 : a > b ? 1 : 0));
}

/** The fixture's number and method, from its request file's name (test.sh:53-61). */
export function parseRequestName(file: string): { n: string; method: string } {
  const name = file.endsWith('.json') ? file.slice(0, -'.json'.length) : file;
  const n = name.split('.')[0];
  const at = name.indexOf('.req.');
  const service = at < 0 ? name : name.slice(at + '.req.'.length);
  const dot = service.lastIndexOf('.');
  const method = dot < 0 ? `${service}/${service}` : `${service.slice(0, dot)}/${service.slice(dot + 1)}`;
  return { n, method };
}

const get = (x: unknown, ...keys: string[]): unknown =>
  keys.reduce<unknown>((o, key) => (o !== null && typeof o === 'object' && !Array.isArray(o)
    ? (o as Record<string, unknown>)[key] : undefined), x);

/**
 * test.sh's cat_modified_req (test.sh:89-115): a `"code": {"source": "<n>.req.<name>.py"}`
 * naming a file next to the request is replaced by that file's text, without its trailing
 * newlines, as `$(cat)` strips them. `function_code.code` is tried first, then `code`.
 */
export function substituteSources(request: unknown, n: string, dir: string): unknown {
  const source = (holder: unknown): string | undefined => {
    const file = get(holder, 'code', 'source');
    if (typeof file !== 'string' || !file.startsWith(`${n}.req.`) || !file.endsWith('.py')
      || file.length < `${n}.req.`.length + '.py'.length || !isFile(join(dir, file))) {
      return undefined;
    }
    // An empty file substitutes nothing, as test.sh checks [ -n "$code_content" ]
    return readFileSync(join(dir, file), 'utf8').replace(/\n+$/, '') || undefined;
  };
  const replaceCode = (holder: unknown, code: string) => ({ ...(holder as Record<string, unknown>), code });
  const functionCode = get(request, 'function_code');
  const code = source(functionCode);
  if (code !== undefined) {
    return { ...(request as Record<string, unknown>), function_code: replaceCode(functionCode, code) };
  }
  const topCode = source(request);
  return topCode !== undefined ? replaceCode(request, topCode) : request;
}

/** Whether fixture `n` in `dir` names the user it runs as, in `<n>.user`. */
export const namesUser = (dir: string, n: string): boolean => isFile(join(dir, `${n}.user`));

/** Loads one fixture from its request file. Throws if a file it needs isn't valid JSON. */
export function loadFixture(dir: string, file: string): Fixture {
  const { n, method } = parseRequestName(basename(file));
  const companion = (suffix: string) => {
    const path = join(dir, `${n}${suffix}`);
    return isFile(path) ? path : undefined;
  };
  const fixture: Fixture = {
    n,
    method,
    file,
    request: substituteSources(readJson(join(dir, file)), n, dir),
  };
  const response = companion('.resp.json');
  if (response) {
    fixture.response = readJson(response);
  }
  const error = companion('.err.json');
  if (error) {
    fixture.error = readJson(error);
  }
  const filter = companion('.filter.jq');
  if (filter) {
    fixture.filter = filter;
  }
  const user = companion('.user');
  if (user) {
    // test.sh reads it with tr -d '[:space:]'
    fixture.user = { email: readFileSync(user, 'utf8').replace(/[ \t\n\v\f\r]/g, '') };
  }
  return fixture;
}

/**
 * The fixtures listed in `<dir>/enterprise-only.json`, with the reason for each, or none when
 * `dir` has no such file, as this package's folder hasn't.
 */
export function enterpriseOnly(dir: string): Record<string, string> {
  const file = join(dir, 'enterprise-only.json');
  return isFile(file) ? readJson(file) as Record<string, string> : {};
}

// The methods a smoke run may call, which change nothing: Get, List and Find calls read, and a
// Compute runs bricks and answers with what they return, storing nothing
const READ = /\/(?:(?:Get|List|Find)(?:[A-Z]\w*)?|Compute)$/;

/** Whether `method`, `<pkg.Service>/<Method>`, only reads, so that a smoke run may call it. */
export const isRead = (method: string): boolean => READ.test(method);

/**
 * The fixtures listed in `<dir>/smoke.json`, with the reason for each: those a smoke run makes
 * against a seeded stack, on every release. Throws if one names no fixture, or a method that
 * isn't a read, since a smoke run must leave the stack as it found it.
 */
export function smokeFixtures(dir: string): Record<string, string> {
  const smoke = readJson(join(dir, 'smoke.json')) as Record<string, string>;
  const requests = requestFiles(dir).map(parseRequestName);
  for (const n of Object.keys(smoke)) {
    const methods = requests.filter((r) => r.n === n).map((r) => r.method);
    if (methods.length === 0) {
      throw new Error(`smoke.json lists ${n}, which isn't a fixture in ${dir}`);
    }
    const write = methods.find((method) => !isRead(method));
    if (write !== undefined) {
      throw new Error(`smoke.json lists ${n}, whose ${write} call isn't a read`);
    }
  }
  return smoke;
}
