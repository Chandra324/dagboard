// A fake of GitHub's API and raw files, at roots of its own, for ada/sales_project: its
// main branch holds bridge-core's sales sample at its root, and release/2 the same in apps/sales,
// beside another app, each with what a project leaves out. It answers as GitHub does, 422 for a
// ref it hasn't and 404 for anything else, and records the URLs it's asked for.

import { readdirSync, readFileSync, statSync } from 'node:fs';
import type { Fetch, HostRoots } from '../../src/bundles/git-hosts.ts';
import { SAMPLES } from './fake-analyser.ts';

export const encode = (value: string) => new TextEncoder().encode(value);
export const MAIN = 'a'.repeat(40);
export const RELEASE = 'b'.repeat(40);

export const ROOTS: HostRoots = { githubApi: 'https://api.github.test', githubRaw: 'https://raw.github.test', gitlabApi: 'https://gitlab.test/api/v4' };
export const API = `${ROOTS.githubApi}/repos/ada/sales_project`;

// The sales sample's files (bridge-core's projects/sales_project), by their paths in the project
function sampleFiles(): Map<string, Uint8Array> {
  const root = new URL('projects/sales_project/', SAMPLES);
  const files = new Map<string, Uint8Array>();
  const walk = (folder: string): void => {
    for (const name of readdirSync(new URL(folder, root))) {
      const path = `${folder}${name}`;
      if (statSync(new URL(path, root)).isDirectory()) {
        walk(`${path}/`);
      } else {
        files.set(path, new Uint8Array(readFileSync(new URL(path, root))));
      }
    }
  };
  walk('');
  return files;
}

export const SAMPLE = sampleFiles();
export const KEPT = [...SAMPLE.keys()].sort();

// What a project leaves out: hidden, generated, installed and compiled files, and a link
export const LEFT_OUT = new Map<string, Uint8Array>([
  ['.gitignore', encode('.venv/\n')],
  ['.github/workflows/check.yml', encode('on: push\n')],
  ['sales/__pycache__/clean.cpython-313.pyc', encode('compiled')],
  ['env/pyvenv.cfg', encode('home = /usr/bin\n')],
  ['env/lib/site.py', encode('print(1)\n')],
  ['sales.egg-info/PKG-INFO', encode('Name: sales\n')],
  ['build/_fast.so', encode('compiled')],
  ['docs/latest', encode('../README.md')],
]);
const LINKS = new Set(['docs/latest', 'apps/sales/docs/latest']);

const within = (folder: string, files: Map<string, Uint8Array>) => new Map([...files].map(([path, bytes]) => [`${folder}/${path}`, bytes]));

// Its main branch holds the project at its root, and release/2 in apps/sales, beside another app
export type Branches = Record<string, { commit: string; files: Map<string, Uint8Array> }>;

export const BRANCHES: Branches = {
  main: { commit: MAIN, files: new Map([...SAMPLE, ...LEFT_OUT]) },
  'release/2': {
    commit: RELEASE,
    files: new Map([...within('apps/sales', new Map([...SAMPLE, ...LEFT_OUT])), ['apps/stocks/run.py', encode('print(2)\n')], ['README.md', encode('# Apps\n')]]),
  },
};

export interface FakeGitHub {
  fetch: Fetch;
  /** The URLs asked for, in order. */
  asked: string[];
}

export type Reply = { status?: number; headers?: Record<string, string>; body?: string | Uint8Array };

// GitHub's API and raw files for ada/sales_project, with these branches; anything else is missing
export function github(branches: Branches = BRANCHES, answer: (url: string) => Reply | undefined = () => undefined): FakeGitHub {
  const asked: string[] = [];
  const json = (value: unknown): Reply => ({ body: JSON.stringify(value), headers: { 'Content-Type': 'application/json' } });
  const reply = (url: string): Reply | undefined => {
    const answered = answer(url);
    if (answered !== undefined) {
      return answered;
    }
    if (url === API) {
      return json({ default_branch: 'main' });
    }
    if (url.startsWith(`${API}/commits/`)) {
      const ref = decodeURIComponent(url.slice(`${API}/commits/`.length));
      const commit = branches[ref]?.commit ?? Object.values(branches).find((branch) => branch.commit === ref)?.commit;
      return commit === undefined ? { status: 422, body: '{"message":"No commit found for SHA"}' } : { body: commit };
    }
    for (const { commit, files } of Object.values(branches)) {
      if (url === `${API}/git/trees/${commit}?recursive=1`) {
        return json({
          sha: commit, truncated: false,
          tree: [...files].map(([path, bytes]) => ({ path, type: 'blob', size: bytes.length, mode: LINKS.has(path) ? '120000' : '100644' })),
        });
      }
      const raw = `${ROOTS.githubRaw}/ada/sales_project/${commit}/`;
      const bytes = url.startsWith(raw) ? files.get(url.slice(raw.length).split('/').map(decodeURIComponent).join('/')) : undefined;
      if (bytes !== undefined) {
        return { body: bytes, headers: { 'Content-Length': String(bytes.length) } };
      }
    }
    return undefined;
  };
  const fetch: Fetch = async (url) => {
    asked.push(url);
    const { status = 200, headers, body } = reply(url) ?? { status: 404, body: '{"message":"Not Found"}' };
    // A copy, which Response takes as its own
    return new Response(typeof body === 'string' ? body : (body?.slice() ?? null), { status, headers });
  };
  return { fetch, asked };
}
