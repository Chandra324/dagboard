// The workspace's packages, as the root's package.json lists them: dependency-cruiser.mjs
// checks their imports against their package.json files, and the monorepo's CI tooling finds what a
// change reaches through them. It imports nothing from node_modules, since CI runs that tooling
// without npm ci.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, posix } from 'node:path';

const dependencyFields = ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies'];

/**
 * @typedef {{ name: string, location: string, dependencies: string[] }} Package
 * @typedef {{ packages: Package[], excluded: string[] }} Workspace
 */

/**
 * The folders that a workspaces pattern of the root's package.json names, such as common/client/*:
 * a * matches within one folder name.
 * @param {string} root
 * @param {string} pattern
 * @returns {string[]} paths from the root
 */
function expand(root, pattern) {
  let folders = [''];
  for (const part of pattern.replace(/\/+$/, '').split('/')) {
    if (!part.includes('*')) {
      folders = folders.map((folder) => posix.join(folder, part));
      continue;
    }
    const name = new RegExp(`^${part.split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*')}$`);
    folders = folders.flatMap((folder) => {
      try {
        return readdirSync(join(root, folder), { withFileTypes: true })
          .filter((entry) => entry.isDirectory() && name.test(entry.name))
          .map((entry) => posix.join(folder, entry.name));
      } catch {
        return [];
      }
    });
  }
  return folders.filter((folder) => existsSync(join(root, folder)));
}

/**
 * The workspace's packages, from the root's package.json, with the names their package.json lists
 * in any dependency field, and the folders its patterns leave out, such as singleuser/spikes.
 * @param {string} root the repo root
 * @returns {Workspace}
 */
export function workspace(root) {
  /** @type {string[]} */
  let patterns;
  try {
    patterns = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).workspaces ?? [];
  } catch {
    return { packages: [], excluded: [] };
  }
  const excluded = patterns.filter((p) => p.startsWith('!')).flatMap((p) => expand(root, p.slice(1)));
  const folders = [...new Set(patterns.filter((p) => !p.startsWith('!')).flatMap((p) => expand(root, p)))]
    .filter((folder) => !excluded.includes(folder) && existsSync(join(root, folder, 'package.json')))
    .sort();
  const packages = folders.map((location) => {
    const manifest = JSON.parse(readFileSync(join(root, location, 'package.json'), 'utf8'));
    const dependencies = [...new Set(dependencyFields.flatMap((field) => Object.keys(manifest[field] ?? {})))].sort();
    return { name: String(manifest.name ?? location), location, dependencies };
  });
  return { packages, excluded };
}
