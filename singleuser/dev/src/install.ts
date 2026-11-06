// Whether the workspace's install is the one package-lock.json records. npm writes what it
// installed to node_modules/.package-lock.json, its hidden lockfile, so a pull that changed the
// lockfile or added a workspace package, or an npm install of another version, shows as a
// difference between the two. main.ts reads them; this compares, so the tests need no install.

/** One package of a lockfile, by its path from the root, as npm writes it. */
interface LockEntry {
  version?: string;
  resolved?: string;
  link?: boolean;
  optional?: boolean;
  devOptional?: boolean;
}

/** A lockfile, package-lock.json or the hidden one. */
export interface Lockfile {
  packages?: Record<string, LockEntry>;
}

// What a package is: its version, or the folder it links to
const shownEntry = (entry: LockEntry) => (entry.link ? `a link to ${entry.resolved}` : (entry.version ?? 'unversioned'));

/**
 * How the install differs from package-lock.json, empty when they agree: a package that isn't
 * installed, one at another version, one package-lock.json doesn't have, and a workspace package
 * whose link isn't there. `linked` says whether a link's path, such as
 * node_modules/@microquant/app, is there. An optional package may be missing, since npm leaves out
 * another platform's.
 */
export function installChanges(lock: Lockfile, installed: Lockfile, linked: (path: string) => boolean): string[] {
  const recorded = lock.packages ?? {};
  const have = installed.packages ?? {};
  const changes: string[] = [];
  for (const [path, entry] of Object.entries(recorded)) {
    // The root, which the hidden lockfile leaves out
    if (path === '') {
      continue;
    }
    const got = have[path];
    if (got === undefined) {
      if (!entry.optional && !entry.devOptional) {
        changes.push(`${path} isn't installed`);
      }
    } else if (got.version !== entry.version || Boolean(got.link) !== Boolean(entry.link) || (entry.link && got.resolved !== entry.resolved)) {
      changes.push(`${path} is ${shownEntry(got)}, and package-lock.json has ${shownEntry(entry)}`);
    } else if (entry.link && !linked(path)) {
      changes.push(`${path} isn't linked to ${entry.resolved}`);
    }
  }
  for (const path of Object.keys(have)) {
    if (!(path in recorded)) {
      changes.push(`${path} is installed, and package-lock.json doesn't have it`);
    }
  }
  return changes;
}
