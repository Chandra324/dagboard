// A project in a public GitHub repo, read for its conversion: the files of the
// repo's tree, or of a folder of it, at the commit that its branch, tag or commit resolves to, packed
// as a project's zip named after the repo, which the conversion reads as it reads a zip the user
// uploads. The repo is read with git-hosts.ts, in 2 or 3 of GitHub's API requests, and a request
// more for each ref of a URL's `/tree/` that the repo hasn't, and its files from
// raw.githubusercontent.com, which counts none. It leaves out what bridge_core's project.py leaves
// out of a zip, and refuses a project over that zip's limits before it downloads a file.

import { isRef, repoUrlOf } from '@microquant/contracts/bundles';
import { MAX_FILE_BYTES, type ConvertedRepo, type ImportFile } from '@microquant/contracts/code-import';
import { Code, RpcError } from '@microquant/contracts/rpc';
import { zip } from '../bundles/files.ts';
import { readTree, type GitHostsOptions, type GitTree, type TreeFile } from '../bundles/git-hosts.ts';

/** The most files a project holds once what it doesn't need is left out, as project.py's MAX_FILES. */
export const MAX_PROJECT_FILES = 200;
/** The most bytes those files hold, as project.py's MAX_UNPACKED. */
const MAX_PROJECT_BYTES = 100 * 1024 * 1024;
// The most refs it tries for a URL's `/tree/<ref>/<folder>`, from its first part on
const MAX_REF_PARTS = 4;
// How many files it downloads at once
const DOWNLOADS = 8;

// What project.py's left_out leaves out: folders of generated files and of installed packages,
// and compiled files, as well as hidden files and folders and links
const GENERATED_FOLDERS = new Set(['__pycache__', '__MACOSX', 'node_modules']);
const ENVIRONMENT_FOLDERS = new Set(['venv', 'virtualenv', 'site-packages', 'conda-meta']);
const COMPILED_EXTENSIONS = new Set(['.pyc', '.pyo', '.pyd', '.so', '.dll', '.dylib', '.exe', '.o', '.a', '.class', '.whl', '.egg']);

const MB = 1024 * 1024;

/** A repo's project, as a conversion reads it. */
interface RepoProject {
  /** The zip of the files a project keeps, named after the repo, `<name>.zip`. */
  code: ImportFile;
  source: ConvertedRepo;
  /** How many files of the repo, or of its folder, it left out. */
  leftOut: number;
}

/**
 * The project at a public GitHub repo's URL, a repo's own or a folder's at a branch, tag or commit
 * (repoUrlOf). Rejects, saying why, with INVALID_ARGUMENT for a URL that isn't a GitHub repo's, or a
 * project over a zip's limits, and as readTree does for a repo that's private or missing, a ref or
 * a folder it hasn't, and GitHub's limit of requests without an account.
 */
export async function readRepoProject(url: string, options: GitHostsOptions = {}, signal?: AbortSignal): Promise<RepoProject> {
  const named = repoUrlOf(url);
  if (named === undefined) {
    throw new RpcError(
      Code.INVALID_ARGUMENT,
      `${url.trim() || 'That'} isn't a GitHub repo's URL, such as https://github.com/<owner>/<repo>, or a folder's, …/tree/<branch>/<folder>`,
    );
  }
  const { repo } = named;
  const name = `${repo.host}/${repo.path}`;
  if (repo.host !== 'github.com') {
    throw new RpcError(Code.INVALID_ARGUMENT, `Only repos on GitHub convert, not ${name}`);
  }
  const { tree, folder } = await treeAt(named.tree, (ref) => readTree(repo, ref, options));
  signal?.throwIfAborted();
  const where = folder === undefined ? name : `${name}'s folder ${folder}`;
  const prefix = folder === undefined ? '' : `${folder}/`;
  const inFolder = tree.files.filter(({ path }) => path.startsWith(prefix)).map((file) => ({ ...file, path: file.path.slice(prefix.length) }));
  if (inFolder.length === 0) {
    throw new RpcError(Code.NOT_FOUND, folder === undefined ? `${name} has no files at ${tree.ref}` : `${name} has no folder ${folder} at ${tree.ref}`);
  }
  const kept = keptFiles(inFolder);
  if (kept.length === 0) {
    throw new RpcError(Code.INVALID_ARGUMENT, `${where} holds no file a project keeps, leaving out hidden, generated and compiled ones`);
  }
  const narrow = folder === undefined ? `the URL of the folder that holds the project, such as https://github.com/${repo.path}/tree/${tree.ref}/<folder>` : 'a folder inside it';
  if (kept.length > MAX_PROJECT_FILES) {
    throw new RpcError(
      Code.INVALID_ARGUMENT,
      `${where} holds ${kept.length} files, leaving out hidden, generated and compiled ones, over the ${MAX_PROJECT_FILES} a project can hold: give ${narrow}`,
    );
  }
  const large = kept.find(({ size = 0 }) => size > MAX_FILE_BYTES);
  if (large !== undefined) {
    throw new RpcError(Code.INVALID_ARGUMENT, `${where}'s ${large.path} is ${mb(large.size!)}, over the ${MAX_FILE_BYTES / MB} MB a project can be: give ${narrow}`);
  }
  const total = kept.reduce((sum, { size = 0 }) => sum + size, 0);
  if (total > MAX_PROJECT_BYTES) {
    throw new RpcError(Code.INVALID_ARGUMENT, `${where}'s files hold ${mb(total)}, over the ${MAX_PROJECT_BYTES / MB} MB a project can: give ${narrow}`);
  }
  const files = await download(tree, folder, kept, signal);
  const bytes = zip(files);
  if (bytes.byteLength > MAX_FILE_BYTES) {
    throw new RpcError(Code.INVALID_ARGUMENT, `Zipped, ${where} is ${mb(bytes.byteLength)}, over the ${MAX_FILE_BYTES / MB} MB a project can be: give ${narrow}`);
  }
  return {
    code: { name: `${repo.path.slice(repo.path.lastIndexOf('/') + 1)}.zip`, data: bytes },
    source: { repo, ref: tree.ref, commit: tree.commit, ...(folder !== undefined && { folder }) },
    leftOut: inFolder.length - kept.length,
  };
}

/**
 * The tree at what a URL's `/tree/` names, `<ref>[/<folder>]`, with the folder, or the default
 * branch's without one. A ref may hold `/`, so it's split at the first ref the repo has, from the
 * first part on, as git lets no branch or tag be a folder of another. For none, it rejects as the
 * first try did.
 */
async function treeAt(path: string | undefined, read: (ref: string | undefined) => Promise<GitTree>): Promise<{ tree: GitTree; folder?: string }> {
  if (path === undefined) {
    return { tree: await read(undefined) };
  }
  const parts = path.split('/');
  let first: unknown;
  for (let i = 1; i <= Math.min(parts.length, MAX_REF_PARTS); i++) {
    const ref = parts.slice(0, i).join('/');
    if (!isRef(ref)) continue;
    try {
      const tree = await read(ref);
      const folder = parts.slice(i).join('/');
      return { tree, ...(folder !== '' && { folder }) };
    } catch (err) {
      if (!(err instanceof RpcError) || err.code !== Code.NOT_FOUND) {
        throw err;
      }
      first ??= err;
    }
  }
  throw first ?? new RpcError(Code.INVALID_ARGUMENT, `${parts[0]} isn't a branch, tag or commit that git takes`);
}

// The files that project.py keeps of a zip that holds these, in the same order
function keptFiles(files: TreeFile[]): TreeFile[] {
  // The folders of virtual environments, which hold pyvenv.cfg
  const environments = new Set(files.filter(({ path }) => basename(path) === 'pyvenv.cfg').map(({ path }) => dirname(path)));
  return files.filter((file) => !leftOut(file, environments));
}

function leftOut({ path, link }: TreeFile, environments: Set<string>): boolean {
  const parts = path.split('/');
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i]!;
    const folder = i < parts.length - 1;
    if (part.startsWith('.')) return true;
    if (folder && (GENERATED_FOLDERS.has(part) || part.endsWith('.egg-info'))) return true;
    if (folder && (ENVIRONMENT_FOLDERS.has(part) || environments.has(parts.slice(0, i + 1).join('/')))) return true;
  }
  const dot = parts[parts.length - 1]!.lastIndexOf('.');
  return link === true || (dot > 0 && COMPILED_EXTENSIONS.has(parts[parts.length - 1]!.slice(dot).toLowerCase()));
}

// The files' bytes at the tree's commit, a few at a time, by their paths in the folder
async function download(tree: GitTree, folder: string | undefined, files: TreeFile[], signal?: AbortSignal): Promise<Map<string, Uint8Array>> {
  const read = new Map<string, Uint8Array>();
  const todo = [...files];
  const next = async (): Promise<void> => {
    for (let file = todo.shift(); file !== undefined; file = todo.shift()) {
      signal?.throwIfAborted();
      const path = folder === undefined ? file.path : `${folder}/${file.path}`;
      const bytes = await tree.read(path, MAX_FILE_BYTES);
      if (bytes === undefined) {
        throw new RpcError(Code.INVALID_ARGUMENT, `${path} is over the ${MAX_FILE_BYTES / MB} MB a project can be`);
      }
      read.set(file.path, bytes);
    }
  };
  await Promise.all(Array.from({ length: Math.min(DOWNLOADS, files.length) }, next));
  return read;
}

const basename = (path: string): string => path.slice(path.lastIndexOf('/') + 1);
const dirname = (path: string): string => (path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '');
const mb = (bytes: number): string => `${(bytes / MB).toFixed(1)} MB`;
