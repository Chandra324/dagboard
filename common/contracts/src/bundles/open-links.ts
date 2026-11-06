// The link that opens a dagboard from where it lives, a git repo, a folder or a cloud drive, and
// reading one back.

import type { DriveProvider as CloudDrive } from '../storage.ts';
import { hostedRepo, type HostedRepo } from './hosted-repos.ts';

/** The app, whose `/open` route opens a dagboard from where it lives. */
export const APP_URL = 'https://dagboard.ai';

/** The app's route that opens a link, under its base. */
export const OPEN_ROUTE = '/open';

/** The cloud drives a link's dagboard may be kept in, through the storage drivers. */
export const DRIVE_PROVIDERS = ['gdrive', 'onedrive', 'dropbox'] as const;
export type DriveProvider = (typeof DRIVE_PROVIDERS)[number];

/** The drive a link's provider names, by its id in @microquant/contracts/storage. */
export const LINK_DRIVES: Readonly<Record<DriveProvider, CloudDrive>> = { gdrive: 'google-drive', onedrive: 'onedrive', dropbox: 'dropbox' };

/** A drive's provider, as its links name it. */
export const linkProvider = (drive: CloudDrive): DriveProvider => (drive === 'google-drive' ? 'gdrive' : drive);

/**
 * Where a link's dagboard lives, so that the link carries no code or data:
 * - `git`: a repo on GitHub or GitLab, at `ref`, a commit, branch or tag, or else its default branch;
 * - `folder`: a folder that the recipient has too, such as a shared or synced one, by the name or
 *   path the sharer gave, since browsers tell a page neither;
 * - `drive`: an item in a cloud drive, by its provider and its id there.
 */
export type OpenSource =
  | { kind: 'git'; repo: HostedRepo; ref?: string }
  | { kind: 'folder'; folder: string }
  | { kind: 'drive'; provider: DriveProvider; item: string };

/** What a link opens: a source, and one of its dagboards, by its title, or the source itself without one. */
export interface OpenTarget {
  source: OpenSource;
  dagboard?: string;
}

/**
 * The link that opens a dagboard from where it lives, `https://dagboard.ai/open`
 * with `?src=<kind>:<where>`, and `&dagboard=<title>` for one of the source's dagboards:
 * - `src=git:<host>/<path>`, with `@<ref>` for a commit, branch or tag, such as
 *   `git:github.com/ada/dagboards@main`;
 * - `src=folder:<name>`;
 * - `src=drive:<provider>/<item>`.
 *
 * A repo's path stays as it is, and the rest is percent-encoded, every character but RFC 3986's
 * unreserved ones, so the link stays whole in Markdown, whose links end at an unmatched `)`.
 * readOpenLink reads it back.
 */
export function openLink({ source, dagboard }: OpenTarget): string {
  return `${APP_URL}${OPEN_ROUTE}?src=${sourceParam(source)}${dagboard === undefined ? '' : `&dagboard=${encodePart(dagboard)}`}`;
}

// The `src` parameter's value
function sourceParam(source: OpenSource): string {
  switch (source.kind) {
    case 'git':
      return `git:${source.repo.host}/${source.repo.path}${source.ref === undefined ? '' : `@${encodePart(source.ref)}`}`;
    case 'folder':
      return `folder:${encodePart(source.folder)}`;
    case 'drive':
      return `drive:${source.provider}/${encodePart(source.item)}`;
  }
}

/**
 * What a link opens, from the link, or from its query alone, such as the app's `/open` route has
 * it: openLink's links, and the older `?repo=<host>/<path>&ref=<ref>`, which links already
 * written still use. A link must be the app's, `https://dagboard.ai/open`, as
 * openLink writes it, so it reads no other host's, not even a subdomain's. Undefined
 * for anything else, such as a repo that isn't on GitHub or GitLab, an empty name or ref, or a ref
 * git refuses.
 */
export function readOpenLink(link: string | URL | URLSearchParams): OpenTarget | undefined {
  let params: URLSearchParams;
  if (link instanceof URLSearchParams) {
    params = link;
  } else if (typeof link === 'string' && (link === '' || link.startsWith('?'))) {
    params = new URLSearchParams(link);
  } else {
    let url: URL;
    try {
      url = new URL(link);
    } catch {
      return undefined;
    }
    if (url.origin !== APP_URL || url.pathname.replace(/\/$/, '') !== OPEN_ROUTE) {
      return undefined;
    }
    params = url.searchParams;
  }
  const src = params.get('src');
  const source = src !== null ? readSource(src) : readLegacySource(params.get('repo'), params.get('ref'));
  const dagboard = params.get('dagboard');
  if (source === undefined || dagboard === '') {
    return undefined;
  }
  return { source, ...(dagboard !== null && { dagboard }) };
}

// A `src` parameter's source
function readSource(src: string): OpenSource | undefined {
  const colon = src.indexOf(':');
  const where = src.slice(colon + 1);
  switch (colon < 0 ? '' : src.slice(0, colon)) {
    case 'git': {
      // A repo's path has no `@`, so the first one starts the ref
      const at = where.indexOf('@');
      return gitSource(at < 0 ? where : where.slice(0, at), at < 0 ? undefined : where.slice(at + 1));
    }
    case 'folder':
      return where === '' ? undefined : { kind: 'folder', folder: where };
    case 'drive': {
      const slash = where.indexOf('/');
      const provider = where.slice(0, slash) as DriveProvider;
      const item = where.slice(slash + 1);
      return slash > 0 && DRIVE_PROVIDERS.includes(provider) && item !== '' ? { kind: 'drive', provider, item } : undefined;
    }
    default:
      return undefined;
  }
}

// The source of the earlier links, `?repo=<host>/<path>&ref=<ref>`
const readLegacySource = (repo: string | null, ref: string | null): OpenSource | undefined =>
  repo === null ? undefined : gitSource(repo, ref ?? undefined);

// A repo at a ref, or undefined for a repo that isn't on GitHub or GitLab, or a ref git refuses
function gitSource(repoPart: string, ref: string | undefined): OpenSource | undefined {
  const repo = /^(github\.com|gitlab\.com)\//.test(repoPart) ? hostedRepo(`https://${repoPart}`) : undefined;
  if (repo === undefined || (ref !== undefined && !isRef(ref))) {
    return undefined;
  }
  return { kind: 'git', repo, ...(ref !== undefined && { ref }) };
}

/**
 * Whether git could name a commit, branch or tag so, as `git check-ref-format` has it: no
 * control characters, spaces, `~ ^ : ? * [ \`, `..` or `@{`, no `.` or `-` to start with, and no
 * `/`, `.` or `.lock` to end with.
 */
export function isRef(ref: string): boolean {
  const control = [...ref].some((c) => c.charCodeAt(0) <= 0x20 || c.charCodeAt(0) === 0x7f);
  return ref !== '' && ref !== '@' && !control && !/[~^:?*[\\]|\.\.|@\{|\/\/|\/\./.test(ref) && !/^[.\-/]/.test(ref)
    && !/(\/|\.|\.lock)$/.test(ref);
}

// A query's value, with every character but RFC 3986's unreserved ones percent-encoded, so that
// a link stays whole in Markdown, whose links end at an unmatched `)`
const encodePart = (value: string): string =>
  encodeURIComponent(value).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
