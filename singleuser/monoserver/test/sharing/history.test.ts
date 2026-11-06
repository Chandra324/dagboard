// The folder's own git history: a new folder the workspace is kept in is a git repo too,
// with a commit per sync that changes it, which the git command line reads as its own: `git log`
// lists the saves, `git status` finds the folder clean, and `git fsck` finds the repo sound. A
// folder with a `.git` of the user's own, or one chosen without the history, is left alone. The
// user turns the history on and off for the folder kept.

import { existsSync, mkdirSync, mkdtempSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Code } from '@microquant/contracts/rpc';
import { STORAGE_FOLDER_HISTORY, STORAGE_SHARE } from '@microquant/contracts/storage';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { gitignore } from '../../src/store/folder/history.ts';
import { diskFolder } from './disk-folder.ts';
import { changes, commitAll, git } from './git.ts';
import { dagboardOf, DOUBLE, TRIPLE, User } from './users.ts';

let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'mq-history-'));
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

function folderAt(name: string): string {
  const path = join(root, name);
  mkdirSync(path);
  return path;
}

// The commits' messages, newest first
const log = (tree: string): string[] => git(tree, 'log', '--format=%s').split('\n').filter(Boolean);
const tracked = (tree: string): string[] => git(tree, 'ls-files').split('\n').filter(Boolean);

// Ana's workspace, with the Doubling dagboard and its brick, kept in a new folder
async function ana(): Promise<{ user: User; tree: string }> {
  const user = new User('Ana');
  await user.saveBrick('double', DOUBLE);
  await user.saveDagboard('Doubling', dagboardOf('double', 21));
  const tree = folderAt('ana');
  await expect(user.keepIn(diskFolder(tree))).resolves.toMatchObject({ location: 'folder', history: true });
  return { user, tree };
}

describe("a folder's git history", () => {
  it('makes a new folder a git repo, with a commit per sync that changes it, which git reads as its own', async () => {
    const { user, tree } = await ana();
    // The app's marker, and no config, which Chromium refuses a page's writes to
    expect(existsSync(join(tree, '.git', 'dagboard'))).toBe(true);
    expect(existsSync(join(tree, '.git', 'config'))).toBe(false);
    expect(git(tree, 'branch', '--show-current').trim()).toBe('main');
    expect(log(tree)).toEqual(['Save dagboard "Doubling" and brick "double"']);
    expect(git(tree, 'log', '--format=%an <%ae>').trim()).toBe('dagboard.ai <noreply@dagboard.ai>');
    expect(changes(tree)).toEqual([]);
    expect(tracked(tree)).toEqual([
      '.dagboard/bricks/double.json', '.dagboard/lock.json', '.gitignore', 'README.md', 'dagboards/Doubling.dgb', 'pyproject.toml',
      'workspace/__init__.py', 'workspace/double.py',
    ]);

    await user.saveBrick('triple', TRIPLE);
    await user.sync();
    // A sync that changes nothing commits nothing
    await user.sync();
    expect(log(tree)).toEqual(['Save brick "triple"', 'Save dagboard "Doubling" and brick "double"']);
    expect(git(tree, 'show', 'HEAD:workspace/triple.py')).toBe(TRIPLE);
    expect(changes(tree)).toEqual([]);

    await user.deleteBrick('triple');
    await user.sync();
    expect(log(tree)[0]).toBe('Remove brick "triple"');
    expect(tracked(tree)).not.toContain('workspace/triple.py');
    expect(changes(tree)).toEqual([]);
    git(tree, 'fsck', '--strict', '--no-dangling');
  });

  it('shares as a folder while the repo has no remote, and as a repo once the user adds one', async () => {
    const { user, tree } = await ana();
    await expect(user.call(STORAGE_SHARE, { dagboard: 'Doubling' })).resolves.toEqual({ where: 'folder', folder: 'ana', access: 'granted', saved: true });
    git(tree, 'remote', 'add', 'origin', 'https://github.com/ana/dagboards.git');
    await expect(user.call(STORAGE_SHARE, { dagboard: 'Doubling' })).resolves.toMatchObject({
      where: 'git', branch: 'main', head: git(tree, 'rev-parse', 'HEAD').trim(), uncommitted: [], headPushed: false,
    });
  });

  it("commits the folder's own changes too, after the user's own commits", async () => {
    const { user, tree } = await ana();
    writeFileSync(join(tree, 'notes.txt'), 'the folder\'s own\n');
    commitAll(tree, "Ana's notes");
    writeFileSync(join(tree, 'workspace', 'double.py'), `${DOUBLE}# twice\n`);
    writeFileSync(join(tree, 'notes.txt'), 'changed\n');
    await user.sync();
    expect(log(tree)).toEqual(['Save brick "double"', "Ana's notes", 'Save dagboard "Doubling" and brick "double"']);
    expect(await user.code('double')).toBe(`${DOUBLE}# twice\n`);
    expect(git(tree, 'show', 'HEAD:notes.txt')).toBe('changed\n');
    expect(changes(tree)).toEqual([]);
    git(tree, 'fsck', '--strict', '--no-dangling');
  });

  it("leaves out what .gitignore does, the snapshots and conflict copies, and the system's files", async () => {
    const { user, tree } = await ana();
    await user.computeAndSave('Doubling');
    writeFileSync(join(tree, '.gitignore'), `${git(tree, 'show', 'HEAD:.gitignore')}*.tmp\n!keep.tmp\nout/\n`);
    writeFileSync(join(tree, 'scratch.tmp'), 'x');
    writeFileSync(join(tree, 'keep.tmp'), 'x');
    mkdirSync(join(tree, 'data', 'out'), { recursive: true });
    writeFileSync(join(tree, 'data', 'out', 'big.csv'), 'x');
    writeFileSync(join(tree, '.DS_Store'), 'x');
    await user.sync();
    const files = tracked(tree);
    expect(existsSync(join(tree, '.dagboard', 'snapshots', 'Doubling.json'))).toBe(true);
    expect(files).not.toContain('.dagboard/snapshots/Doubling.json');
    expect(files).toContain('keep.tmp');
    expect(files.filter((file) => file.endsWith('.tmp') && file !== 'keep.tmp' || file.startsWith('data/out/') || file === '.DS_Store')).toEqual([]);
    expect(changes(tree).filter((line) => !line.endsWith('.DS_Store'))).toEqual([]);
  });

  it('waits while git holds the index, and commits at the next sync', async () => {
    const { user, tree } = await ana();
    writeFileSync(join(tree, '.git', 'index.lock'), '');
    await user.saveBrick('triple', TRIPLE);
    await user.sync();
    expect(log(tree)).toHaveLength(1);
    unlinkSync(join(tree, '.git', 'index.lock'));
    await user.sync();
    expect(log(tree)[0]).toBe('Save brick "triple"');
  });

  it('keeps the history of a repo the app made with its config, as it did before Chromium refused that', async () => {
    const { user, tree } = await ana();
    unlinkSync(join(tree, '.git', 'dagboard'));
    git(tree, 'config', 'dagboard.history', 'true');
    await expect(user.status()).resolves.toMatchObject({ history: true });
    await user.saveBrick('triple', TRIPLE);
    await user.sync();
    expect(log(tree)[0]).toBe('Save brick "triple"');
    expect(changes(tree)).toEqual([]);
  });

  it("finishes a repo whose config Chromium refused, as a sync before the fix left it", async () => {
    const user = new User('Ana');
    await user.saveBrick('double', DOUBLE);
    const tree = folderAt('refused');
    mkdirSync(join(tree, '.git'));
    await user.keepIn(diskFolder(tree));
    expect(log(tree)).toEqual(['Save brick "double"']);
    expect(changes(tree)).toEqual([]);
    git(tree, 'fsck', '--strict', '--no-dangling');
  });

  it("leaves a folder whose .git is the user's own alone", async () => {
    const user = new User('Ana');
    await user.saveBrick('double', DOUBLE);
    const tree = folderAt('own');
    git(tree, 'init', '--quiet');
    writeFileSync(join(tree, 'README.md'), '# Mine\n');
    commitAll(tree, 'Mine');
    const status = await user.keepIn(diskFolder(tree));
    expect(status).not.toHaveProperty('history');
    await user.saveBrick('triple', TRIPLE);
    await user.sync();
    expect(log(tree)).toEqual(['Mine']);
    expect(git(tree, 'config', '--list')).not.toContain('dagboard');
  });

  it('makes no repo in a folder chosen without the history', async () => {
    const user = new User('Ana');
    await user.saveBrick('double', DOUBLE);
    const tree = folderAt('plain');
    await expect(user.keepIn(diskFolder(tree), { history: false })).resolves.not.toHaveProperty('history');
    await user.saveBrick('triple', TRIPLE);
    await user.sync();
    expect(existsSync(join(tree, '.git'))).toBe(false);
  });

  it('starts the history of a folder chosen without it at the next sync, once turned on', async () => {
    const user = new User('Ana');
    await user.saveBrick('double', DOUBLE);
    const tree = folderAt('plain');
    await user.keepIn(diskFolder(tree), { history: false });

    await expect(user.call(STORAGE_FOLDER_HISTORY, { history: true })).resolves.toMatchObject({ location: 'folder', history: true });
    expect(existsSync(join(tree, '.git'))).toBe(false);
    await user.sync();
    expect(log(tree)).toEqual(['Save brick "double"']);
    expect(changes(tree)).toEqual([]);
  });

  it("stops the commits once turned off, and leaves the folder's .git as it is", async () => {
    const { user, tree } = await ana();
    await expect(user.call(STORAGE_FOLDER_HISTORY, { history: false })).resolves.not.toHaveProperty('history');
    await user.saveBrick('triple', TRIPLE);
    await user.sync();
    expect(log(tree)).toEqual(['Save dagboard "Doubling" and brick "double"']);
    expect(existsSync(join(tree, '.git', 'dagboard'))).toBe(true);
    await expect(user.status()).resolves.not.toHaveProperty('ownGit');

    // On again, the next sync commits what changed meanwhile
    await user.call(STORAGE_FOLDER_HISTORY, { history: true });
    await user.sync();
    expect(log(tree)[0]).toBe('Save brick "triple"');
    git(tree, 'fsck', '--strict', '--no-dangling');
  });

  it("says a folder's .git is the user's own, and won't turn the history on there", async () => {
    const user = new User('Ana');
    const tree = folderAt('own');
    git(tree, 'init', '--quiet');
    writeFileSync(join(tree, 'README.md'), '# Mine\n');
    commitAll(tree, 'Mine');
    await expect(user.keepIn(diskFolder(tree))).resolves.toMatchObject({ ownGit: true });

    await expect(user.call(STORAGE_FOLDER_HISTORY, { history: true })).rejects.toMatchObject({ code: Code.FAILED_PRECONDITION });
    await expect(user.status()).resolves.not.toHaveProperty('history');
    await expect(user.call(STORAGE_FOLDER_HISTORY, { history: 'yes' })).rejects.toMatchObject({ code: Code.INVALID_ARGUMENT });
    expect(log(tree)).toEqual(['Mine']);
  });

  it('turns nothing on or off while the workspace is in the browser alone', async () => {
    const user = new User('Ana');
    await expect(user.call(STORAGE_FOLDER_HISTORY, { history: true })).rejects.toMatchObject({ code: Code.FAILED_PRECONDITION });
  });
});

describe('.gitignore', () => {
  const ignored = (text: string, path: string, dir = false) => {
    let out = false;
    for (const { pattern, negate, dirOnly, anchored } of gitignore(text)) {
      if ((!dirOnly || dir) && pattern.test(anchored ? path : path.slice(path.lastIndexOf('/') + 1))) {
        out = !negate;
      }
    }
    return out;
  };

  it("reads git's patterns", () => {
    expect(ignored('*.log', 'a/b/x.log')).toBe(true);
    expect(ignored('/build', 'build')).toBe(true);
    expect(ignored('/build', 'src/build')).toBe(false);
    expect(ignored('docs/*.md', 'docs/a.md')).toBe(true);
    expect(ignored('docs/*.md', 'docs/x/a.md')).toBe(false);
    expect(ignored('**/cache', 'a/b/cache', true)).toBe(true);
    expect(ignored('a/**/z', 'a/z')).toBe(true);
    expect(ignored('a/**/z', 'a/b/c/z')).toBe(true);
    expect(ignored('out/', 'out', false)).toBe(false);
    expect(ignored('out/', 'x/out', true)).toBe(true);
    expect(ignored('*.tmp\n!keep.tmp', 'keep.tmp')).toBe(false);
    expect(ignored('file?.[ch]', 'file1.c')).toBe(true);
    expect(ignored('# comment\n\\#hash', '#hash')).toBe(true);
  });
});
