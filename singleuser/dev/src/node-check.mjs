// npm run su runs this first, as plain JavaScript: a Node older than 22.6 stops at main.ts's
// --experimental-strip-types, with "bad option", before it reads a line. It checks that this Node
// is 22.13 or later, as the workspace's engines say, and says what to do when it isn't.
import { pathToFileURL } from 'node:url';

/** The oldest Node the workspace runs on, as the root package.json's engines say. */
export const MIN_NODE = '22.13';

/**
 * Why npm run su can't run on Node `version`, such as 18.19.0, or undefined when it can.
 * @param {string} version
 * @returns {string | undefined}
 */
export function nodeRefusal(version) {
  const [major = 0, minor = 0] = version.replace(/^v/, '').split('.').map(Number);
  const [minMajor = 0, minMinor = 0] = MIN_NODE.split('.').map(Number);
  if (major > minMajor || (major === minMajor && minor >= minMinor)) {
    return undefined;
  }
  return `npm run su needs Node ${MIN_NODE} or later, and this is Node ${version}: install a newer one, such as with \`nvm install 22\`.`;
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const refusal = nodeRefusal(process.versions.node);
  if (refusal !== undefined) {
    console.error(refusal);
    process.exitCode = 2;
  }
}
