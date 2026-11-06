// A source's brick's id in the app, and the references that name a published or git source's
// brick pinned to a version.

import { BROWSER_BUCKET, BROWSER_NAMESPACE } from './source.ts';

/** A commit's full hash: a tag, a branch or a short hash can move, or name another commit later. */
const COMMIT = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/u;

/** Whether `commit` is a commit's full hash, SHA-1's or SHA-256's, in lower case, which pins a published source's bricks. */
export const isCommit = (commit: string): boolean => COMMIT.test(commit);

/** A source's brick's id in the app: `<namespace>/<module.path>`. */
export const sourceBrickId = (namespace: string, path: string): string => `${namespace}/${path}`;

/**
 * The source and module path of a brick's id in the app, when it's a source's: the browser's
 * `_private/<name>` and `workspace/<name>`, and `<namespace>/<module.path>` for the namespaces
 * given. A module path has no `/`, so the namespace is what comes before the last one. Undefined
 * for any other id, such as a built-in library's, `_root.lib/<library>/<module.path>`.
 */
export function sourceOfBrick(id: string, namespaces: Iterable<string>): { namespace: string; path: string } | undefined {
  const slash = id.lastIndexOf('/');
  if (slash <= 0 || slash === id.length - 1) return undefined;
  const namespace = id.slice(0, slash);
  const path = id.slice(slash + 1);
  if (namespace === BROWSER_BUCKET || namespace === BROWSER_NAMESPACE) return { namespace: BROWSER_NAMESPACE, path };
  return [...namespaces].includes(namespace) ? { namespace, path } : undefined;
}

/**
 * A reference's published source, version and module path, when it names a published source's
 * brick: `<uri>@<version>/<module.path>`, where the URI is a public repo's, such as
 * `github.com/acme/rates@<sha>/fx.convert`. Only a version that's a commit's full hash pins a
 * brick (gitReference): a file with any other, such as a tag, can't be written, and reading one
 * lists it in `unresolved`.
 */
export function publishedReference(ref: string): { uri: string; version: string; path: string } | undefined {
  const match = /^((?:github\.com|gitlab\.com)(?:\/[^/@]+){2,})@([^/@]+)\/([^/@]+)$/u.exec(ref);
  return match === null ? undefined : { uri: match[1]!, version: match[2]!, path: match[3]! };
}

/** A git library's brick, pinned to a commit. */
export interface GitReference {
  /** The repo on GitHub or GitLab, `<host>/<owner>/<repo>`, such as `github.com/acme/rates`. */
  repo: string;
  /** The commit's full hash, SHA-1's or SHA-256's, in lower case. */
  commit: string;
  /** The brick's module path in the repo, whose first part is its library's in a repo of several. */
  path: string;
}

/**
 * A reference's git library, commit and module path, when it names a git library's brick pinned to
 * a commit: `<host>/<owner>/<repo>@<sha>/<module.path>`, where `<sha>` is the commit's full hash.
 */
export function gitReference(ref: string): GitReference | undefined {
  const published = publishedReference(ref);
  return published === undefined || !isCommit(published.version)
    ? undefined
    : { repo: published.uri, commit: published.version, path: published.path };
}
