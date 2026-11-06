// A project read from a public GitHub repo for its conversion, through a fake of GitHub's
// API and raw files at roots of its own: the repo's files at its default branch, or a folder's at a
// branch that holds `/`, zipped under the repo's name without what a project's zip leaves out, and
// the refusals, of a URL, a host, a repo, an empty repo, a ref or a folder, GitHub's limit and a project's.

import { EMPTY_REPO, GIT_HOSTS_ERROR_DOMAIN } from '@microquant/contracts/bundles';
import { MAX_FILE_BYTES } from '@microquant/contracts/code-import';
import { Code, RpcError } from '@microquant/contracts/rpc';
import { describe, expect, it } from 'vitest';
import { unzip } from '../../src/bundles/files.ts';
import { MAX_PROJECT_FILES, readRepoProject } from '../../src/code-import/repo.ts';
import { API, BRANCHES, encode, github, KEPT, LEFT_OUT, MAIN, RELEASE, ROOTS, SAMPLE, type FakeGitHub } from './fake-github.ts';

const MB = 1024 * 1024;

async function rejection(promise: Promise<unknown>): Promise<RpcError> {
  const err = await promise.then(() => undefined, (e: unknown) => e);
  expect(err).toBeInstanceOf(RpcError);
  return err as RpcError;
}

const read = (url: string, host = github(), signal?: AbortSignal) => readRepoProject(url, { fetch: host.fetch, roots: ROOTS }, signal);
const apiAsked = (host: FakeGitHub) => host.asked.filter((url) => url.startsWith(ROOTS.githubApi));
const rawAsked = (host: FakeGitHub) => host.asked.filter((url) => url.startsWith(ROOTS.githubRaw));

describe("a GitHub repo's project", () => {
  it('at its default branch, takes three API requests, and zips the files a project keeps, under the repo\'s name', async () => {
    const host = github();
    const project = await read('https://github.com/ada/sales_project', host);
    expect(project.code.name).toBe('sales_project.zip');
    expect(project.source).toEqual({ repo: { host: 'github.com', path: 'ada/sales_project' }, ref: 'main', commit: MAIN });
    expect(project.leftOut).toBe(LEFT_OUT.size);
    const files = unzip(project.code.data);
    expect([...files.keys()].sort()).toEqual(KEPT);
    expect(files.get('sales/metrics.py')).toEqual(SAMPLE.get('sales/metrics.py'));
    expect(apiAsked(host)).toEqual([API, `${API}/commits/main`, `${API}/git/trees/${MAIN}?recursive=1`]);
    expect(rawAsked(host).sort()).toEqual(KEPT.map((path) => `${ROOTS.githubRaw}/ada/sales_project/${MAIN}/${path}`).sort());
  });

  it("of a folder at a branch that holds `/`, finds the branch, and zips the folder's files as the project's", async () => {
    const host = github();
    const project = await read('https://github.com/ada/sales_project/tree/release/2/apps/sales/', host);
    expect(project.code.name).toBe('sales_project.zip');
    expect(project.source).toEqual({ repo: { host: 'github.com', path: 'ada/sales_project' }, ref: 'release/2', commit: RELEASE, folder: 'apps/sales' });
    expect(project.leftOut).toBe(LEFT_OUT.size);
    expect([...unzip(project.code.data).keys()].sort()).toEqual(KEPT);
    // `release` first, which isn't a branch, and no request for the default one
    expect(apiAsked(host)).toEqual([`${API}/commits/release`, `${API}/commits/release/2`, `${API}/git/trees/${RELEASE}?recursive=1`]);
    expect(rawAsked(host)).toContain(`${ROOTS.githubRaw}/ada/sales_project/${RELEASE}/apps/sales/report.ipynb`);
  });

  it("at a commit, keeps it as the ref", async () => {
    const project = await read(`https://github.com/ada/sales_project/tree/${RELEASE}/apps/stocks`);
    expect(project.source).toEqual({ repo: { host: 'github.com', path: 'ada/sales_project' }, ref: RELEASE, commit: RELEASE, folder: 'apps/stocks' });
    expect([...unzip(project.code.data).keys()]).toEqual(['run.py']);
  });

  it("refuses a URL that isn't a GitHub repo's, or another host's repo, before asking GitHub", async () => {
    const host = github();
    for (const url of ['', 'https://example.com/ada/sales_project', 'https://github.com/ada/sales_project/blob/main/run_report.py']) {
      const err = await rejection(read(url, host));
      expect(err.code).toBe(Code.INVALID_ARGUMENT);
      expect(err.message).toContain("isn't a GitHub repo's URL, such as https://github.com/<owner>/<repo>");
    }
    const gitlab = await rejection(read('https://gitlab.com/team/sales_project', host));
    expect(gitlab.code).toBe(Code.INVALID_ARGUMENT);
    expect(gitlab.message).toBe('Only repos on GitHub convert, not gitlab.com/team/sales_project');
    expect(host.asked).toEqual([]);
  });

  it('refuses a repo that is private or missing, a ref or a folder it hasn\'t, saying which', async () => {
    const missing = await rejection(read('https://github.com/ada/nothing'));
    expect(missing.code).toBe(Code.NOT_FOUND);
    expect(missing.message).toContain("There's no public repo github.com/ada/nothing");
    const ref = await rejection(read('https://github.com/ada/sales_project/tree/v9/apps'));
    expect(ref.code).toBe(Code.NOT_FOUND);
    expect(ref.message).toContain('has no branch, tag or commit "v9"');
    const folder = await rejection(read('https://github.com/ada/sales_project/tree/release/2/apps/bonds'));
    expect(folder.code).toBe(Code.NOT_FOUND);
    expect(folder.message).toBe('github.com/ada/sales_project has no folder apps/bonds at release/2');
  });

  it('refuses an empty repo as empty, which GitHub answers with 409 for any ref, without trying longer refs', async () => {
    const empty = () => github({}, (url) => (url.startsWith(`${API}/commits/`) ? { status: 409, body: '{"message":"Git Repository is empty."}' } : undefined));
    for (const [url, asked] of [
      ['https://github.com/ada/sales_project', [API, `${API}/commits/main`]],
      ['https://github.com/ada/sales_project/tree/main/apps/sales', [`${API}/commits/main`]],
    ] as const) {
      const host = empty();
      const err = await rejection(read(url, host));
      expect(err.code).toBe(Code.FAILED_PRECONDITION);
      expect(err.message).toBe('The repo github.com/ada/sales_project is empty: it has no commit yet.');
      expect(err.details).toEqual([
        { '@type': 'type.googleapis.com/google.rpc.ErrorInfo', reason: EMPTY_REPO, domain: GIT_HOSTS_ERROR_DOMAIN, metadata: { repo: 'github.com/ada/sales_project' } },
      ]);
      expect(apiAsked(host)).toEqual(asked);
    }
  });

  it("refuses once GitHub's requests without an account are used up, or its tree is too large to list", async () => {
    const limited = github(BRANCHES, (url) => (url === API ? { status: 403, headers: { 'X-RateLimit-Remaining': '0' }, body: '{"message":"API rate limit exceeded"}' } : undefined));
    const rate = await rejection(read('https://github.com/ada/sales_project', limited));
    expect(rate.code).toBe(Code.RESOURCE_EXHAUSTED);
    expect(rate.message).toContain('without an account');
    const truncated = github(BRANCHES, (url) => (url === `${API}/git/trees/${MAIN}?recursive=1` ? { body: '{"truncated":true,"tree":[]}' } : undefined));
    expect((await rejection(read('https://github.com/ada/sales_project', truncated))).code).toBe(Code.RESOURCE_EXHAUSTED);
  });

  it("refuses a project of none of the files a project keeps, or over a project's limits, before downloading a file", async () => {
    const cases: [files: Map<string, Uint8Array>, message: string][] = [
      [LEFT_OUT, 'github.com/ada/sales_project holds no file a project keeps, leaving out hidden, generated and compiled ones'],
      [
        new Map(Array.from({ length: MAX_PROJECT_FILES + 1 }, (_, i) => [`steps/step_${i}.py`, encode('')])),
        `github.com/ada/sales_project holds ${MAX_PROJECT_FILES + 1} files, leaving out hidden, generated and compiled ones, over the 200 a project can hold`,
      ],
      [new Map([...SAMPLE, ['data/ticks.csv', new Uint8Array(MAX_FILE_BYTES + 1)]]), "github.com/ada/sales_project's data/ticks.csv is 20.0 MB, over the 20 MB a project can be"],
      [new Map(Array.from({ length: 6 }, (_, i) => [`data/day_${i}.csv`, new Uint8Array(18 * MB)])), "github.com/ada/sales_project's files hold 108.0 MB, over the 100 MB a project can"],
    ];
    for (const [files, message] of cases) {
      const host = github({ main: { commit: MAIN, files } });
      const err = await rejection(read('https://github.com/ada/sales_project', host));
      expect(err.code).toBe(Code.INVALID_ARGUMENT);
      expect(err.message).toContain(message);
      expect(rawAsked(host)).toEqual([]);
    }
    // A folder's refusal asks for a folder inside it, and the repo's for a folder's URL
    const folder = await rejection(read('https://github.com/ada/sales_project/tree/main/steps', github({ main: { commit: MAIN, files: cases[1]![0] } })));
    expect(folder.message).toContain("github.com/ada/sales_project's folder steps holds 201 files");
    expect(folder.message).toContain('give a folder inside it');
    expect((await rejection(read('https://github.com/ada/sales_project', github({ main: { commit: MAIN, files: cases[1]![0] } })))).message)
      .toContain('give the URL of the folder that holds the project, such as https://github.com/ada/sales_project/tree/main/<folder>');
  });

  // Zipping 22 MB takes 1 to 3 s
  it('refuses a project whose zip is over 20 MB', { timeout: 20_000 }, async () => {
    // Bytes that don't compress
    const noise = (size: number) => {
      const bytes = new Uint8Array(size);
      for (let at = 0; at < size; at += 65536) crypto.getRandomValues(bytes.subarray(at, at + 65536));
      return bytes;
    };
    const host = github({ main: { commit: MAIN, files: new Map([['data/a.bin', noise(11 * MB)], ['data/b.bin', noise(11 * MB)], ['run.py', encode('')]]) } });
    const err = await rejection(read('https://github.com/ada/sales_project', host));
    expect(err.code).toBe(Code.INVALID_ARGUMENT);
    expect(err.message).toMatch(/^Zipped, github\.com\/ada\/sales_project is 22\.\d MB, over the 20 MB a project can be/);
  });

  it('stops once its signal aborts', async () => {
    const abort = new AbortController();
    abort.abort(new DOMException('Stopped', 'AbortError'));
    const host = github();
    await expect(read('https://github.com/ada/sales_project', host, abort.signal)).rejects.toThrow('Stopped');
    expect(rawAsked(host)).toEqual([]);
  });
});
