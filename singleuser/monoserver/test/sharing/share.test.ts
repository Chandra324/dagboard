// Where a dagboard lives, for Share, with a user's own git on the folder their workspace is
// kept in: the browser alone, a folder, or a repo's working tree, whose commit pins the link once
// the dagboard's files are committed and pushed. Its unsaved, uncommitted and unpushed changes are
// named, and other dagboards' don't count.

import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { hostedRepo } from '@microquant/contracts/bundles';
import { STORAGE_SHARE, type GitShare, type ShareCheck } from '@microquant/contracts/storage';
import { Code } from '@microquant/contracts/rpc';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { checkShare } from '../../src/store/folder/share.ts';
import { diskFolder } from './disk-folder.ts';
import { commitAll, git, tryGit } from './git.ts';
import { dagboardOf, DOUBLE, TRIPLE, User } from './users.ts';

let root: string;
let origin: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'mq-share-'));
  origin = join(root, 'origin.git');
  git(root, 'init', '--quiet', '--bare', origin);
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

const share = (user: User, dagboard: string) => user.call(STORAGE_SHARE, { dagboard }) as Promise<ShareCheck>;
const rev = (tree: string, spec: string) => git(tree, 'rev-parse', spec).trim();

// Ana's workspace, with the Doubling and Tripling dagboards and their bricks, kept in a folder
// without the app's own git history (history.test.ts), so git there is hers alone
async function ana(): Promise<{ user: User; tree: string }> {
  const user = new User('Ana');
  await user.saveBrick('double', DOUBLE);
  await user.saveBrick('triple', TRIPLE);
  await user.saveDagboard('Doubling', dagboardOf('double', 21));
  await user.saveDagboard('Tripling', dagboardOf('triple', 2));
  const tree = join(root, 'ana');
  mkdirSync(tree);
  await user.keepIn(diskFolder(tree), { history: false });
  return { user, tree };
}

// Ana's workspace, committed in a repo of the folder, and pushed to the remote, whose URL is GitHub's
async function pushed(): Promise<{ user: User; tree: string }> {
  const it = await ana();
  git(it.tree, 'init', '--quiet');
  git(it.tree, 'remote', 'add', 'origin', 'https://github.com/ana/dagboards.git');
  git(it.tree, 'config', 'remote.origin.pushurl', origin);
  commitAll(it.tree, "Ana's workspace");
  git(it.tree, 'push', '--quiet', '--set-upstream', 'origin', 'main');
  return it;
}

describe('Share', () => {
  it('finds a dagboard of a workspace in the browser alone there', async () => {
    const user = new User('Ana');
    await user.saveDagboard('Doubling', dagboardOf('double', 21));
    await expect(share(user, 'Doubling')).resolves.toEqual({ where: 'browser' });
  });

  it("answers for the workspace's own bucket as without one, and refuses a bucket that names no source", async () => {
    const { user } = await ana();
    for (const bucket of ['_private', 'workspace']) {
      await expect(user.call(STORAGE_SHARE, { dagboard: 'Doubling', bucket })).resolves.toEqual({ where: 'folder', folder: 'ana', access: 'granted', saved: true });
    }
    await expect(user.call(STORAGE_SHARE, { dagboard: 'Doubling', bucket: 'rates' }).catch((e: unknown) => e)).resolves.toMatchObject({ code: Code.NOT_FOUND });
    await expect(user.call(STORAGE_SHARE, { dagboard: 'Doubling', bucket: '' }).catch((e: unknown) => e)).resolves.toMatchObject({ code: Code.INVALID_ARGUMENT });
  });

  it("finds one in a folder that isn't a repo there, and says whether the folder has it", async () => {
    const { user } = await ana();
    await expect(share(user, 'Doubling')).resolves.toEqual({ where: 'folder', folder: 'ana', access: 'granted', saved: true });
    await expect(share(user, 'Nowhere')).resolves.toMatchObject({ where: 'folder', saved: false });
  });

  it('finds one committed and pushed at the commit HEAD and the remote are at, with nothing to commit', async () => {
    const { user, tree } = await pushed();
    const head = rev(tree, 'HEAD');
    await expect(share(user, 'Doubling')).resolves.toEqual({
      where: 'git', folder: 'ana', branch: 'main', head, remote: 'https://github.com/ana/dagboards.git', pushed: head, upstream: true,
      headPushed: true, inPushed: true, saved: true, uncommitted: [],
    } satisfies GitShare);
  });

  it('syncs the folder first, and names the changes to the dagboard and its library that HEAD lacks, but not those to another dagboard', async () => {
    const { user, tree } = await pushed();
    await user.saveDagboard('Doubling', dagboardOf('double', 22));
    await user.saveBrick('double', `${DOUBLE}# twice\n`);
    await user.saveDagboard('Tripling', dagboardOf('triple', 3));
    writeFileSync(join(tree, 'workspace', 'helpers.py'), 'X = 1\n');
    mkdirSync(join(tree, 'workspace', '__pycache__'));
    writeFileSync(join(tree, 'workspace', '__pycache__', 'helpers.cpython-313.pyc'), 'cache');

    const check = (await share(user, 'Doubling')) as GitShare;
    expect(check.uncommitted).toEqual(['dagboards/Doubling.dgb', 'workspace/double.py', 'workspace/helpers.py']);
    expect(check).toMatchObject({ headPushed: true, inPushed: true });

    commitAll(tree, 'Doubling on 22');
    await expect(share(user, 'Doubling')).resolves.toMatchObject({ uncommitted: [], headPushed: false, inPushed: true, pushed: rev(tree, 'HEAD~1') });
    git(tree, 'push', '--quiet');
    await expect(share(user, 'Doubling')).resolves.toMatchObject({ uncommitted: [], headPushed: true, head: rev(tree, 'HEAD') });
  });

  it("names a brick removed since HEAD's commit", async () => {
    const { user, tree } = await pushed();
    await user.deleteBrick('triple');
    await expect(share(user, 'Doubling')).resolves.toMatchObject({ uncommitted: ['workspace/triple.py'] });
    expect(readFileSync(join(tree, 'dagboards', 'Doubling.dgb'), 'utf8')).toContain('double');
  });

  it("says whether the pushed commit holds a dagboard committed since, or saved since", async () => {
    const { user, tree } = await pushed();
    await user.saveDagboard('Squaring', dagboardOf('double', 4));
    await expect(share(user, 'Squaring')).resolves.toMatchObject({ saved: true, inPushed: false, uncommitted: ['dagboards/Squaring.dgb'] });
    commitAll(tree, 'Squaring');
    await expect(share(user, 'Squaring')).resolves.toMatchObject({ inPushed: false, headPushed: false, uncommitted: [] });
  });

  it('counts HEAD as pushed when the remote has commits after it', async () => {
    const { user, tree } = await pushed();
    const other = join(root, 'other');
    git(root, 'clone', '--quiet', origin, other);
    writeFileSync(join(other, 'NOTES.txt'), 'more\n');
    commitAll(other, 'More');
    git(other, 'push', '--quiet');
    git(tree, 'fetch', '--quiet', origin, 'main:refs/remotes/origin/main');

    const check = (await share(user, 'Doubling')) as GitShare;
    expect(check.pushed).toBe(rev(other, 'HEAD'));
    expect(check).toMatchObject({ head: rev(tree, 'HEAD'), headPushed: true });
  });

  it('says the branch has no upstream after a push without -u, where a bare git push fails, until a push with -u sets one', async () => {
    const { user, tree } = await ana();
    git(tree, 'init', '--quiet');
    git(tree, 'remote', 'add', 'origin', 'https://github.com/ana/dagboards.git');
    git(tree, 'config', 'remote.origin.pushurl', origin);
    commitAll(tree, "Ana's workspace");
    git(tree, 'push', '--quiet', 'origin', 'main');
    await user.saveDagboard('Doubling', dagboardOf('double', 22));

    await expect(share(user, 'Doubling')).resolves.toMatchObject({
      pushed: rev(tree, 'HEAD'), headPushed: true, upstream: false, uncommitted: ['dagboards/Doubling.dgb'],
    });
    commitAll(tree, 'Update Doubling');
    expect(tryGit(tree, 'push', '--quiet')).toMatchObject({ ok: false, output: expect.stringContaining('no upstream branch') });
    // What the dialog says to run without an upstream
    git(tree, 'push', '--quiet', '-u', 'origin', 'main');

    await expect(share(user, 'Doubling')).resolves.toMatchObject({ pushed: rev(tree, 'HEAD'), headPushed: true, upstream: true, uncommitted: [] });
    await user.saveDagboard('Doubling', dagboardOf('double', 23));
    await expect(share(user, 'Doubling')).resolves.toMatchObject({ upstream: true, uncommitted: ['dagboards/Doubling.dgb'] });
    commitAll(tree, 'Update Doubling again');
    expect(tryGit(tree, 'push', '--quiet')).toMatchObject({ ok: true });
  });

  it("names the remote without the token its URL carries, which still names the repo on GitHub", async () => {
    const { user, tree } = await pushed();
    git(tree, 'remote', 'set-url', 'origin', 'https://ana:secret-token@github.com/ana/dagboards.git');
    git(tree, 'config', 'remote.origin.pushurl', origin);
    const check = (await share(user, 'Doubling')) as GitShare;
    expect(check).toMatchObject({ remote: 'https://github.com/ana/dagboards.git', head: rev(tree, 'HEAD'), headPushed: true, inPushed: true });
    expect(hostedRepo(check.remote!)).toEqual({ host: 'github.com', path: 'ana/dagboards' });
  });

  it('finds a repo with no commit, or no remote, as such', async () => {
    const { user, tree } = await ana();
    git(tree, 'init', '--quiet');
    await expect(share(user, 'Doubling')).resolves.toEqual({
      where: 'git', folder: 'ana', branch: 'main', upstream: false, headPushed: false, inPushed: false, saved: true,
      uncommitted: ['dagboards/Doubling.dgb', 'workspace/__init__.py', 'workspace/double.py', 'workspace/triple.py'],
    } satisfies GitShare);
    commitAll(tree, 'First');
    await expect(share(user, 'Doubling')).resolves.toEqual({
      where: 'git', folder: 'ana', branch: 'main', head: rev(tree, 'HEAD'), upstream: false, headPushed: false, inPushed: false, saved: true, uncommitted: [],
    } satisfies GitShare);
  });

  it("takes a file whose lines end in CRLF, as git's autocrlf checks it out, as the blob with LF", async () => {
    const { tree } = await pushed();
    const path = join(tree, 'workspace', 'double.py');
    writeFileSync(path, readFileSync(path, 'utf8').replace(/\n/g, '\r\n'));
    await expect(checkShare(diskFolder(tree), 'Doubling')).resolves.toMatchObject({ uncommitted: [] });
    writeFileSync(path, `${readFileSync(path, 'utf8')}# more\r\n`);
    await expect(checkShare(diskFolder(tree), 'Doubling')).resolves.toMatchObject({ uncommitted: ['workspace/double.py'] });
  });

  it("refuses a request without the dagboard's title", async () => {
    const user = new User('Ana');
    await expect(user.call(STORAGE_SHARE, {})).rejects.toMatchObject({ code: Code.INVALID_ARGUMENT });
  });
});
