// Sharing bricks and dagboards through a plain shared folder: two users, each the app in a
// browser of their own, keep their workspace in the same folder on disk, in format 2,
// the workspace as a dagboard repo, as on a network share, or in two folders that a drive
// such as Dropbox or OneDrive keeps in step. One user's bricks, dagboards and snapshots reach the
// other, who joins from a browser with no workspace yet, as one with a workspace of their own is
// asked which of the two to keep, and computes the dagboards with the code its author saved;
// changes go both ways, a .py edited in the folder too, and deletes; two changes to one dagboard
// between syncs leave the newer in both workspaces and the other in conflicts/; deleting in one
// workspace what the other user deleted waits for the user's word; two syncs at the same moment
// lose nothing; and a drive that brings a dagboard before its brick lets it compute once the
// brick arrives.
import { cpSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { diskFolder } from './disk-folder.ts';
import { dagboardOf, DOUBLE, SQUARE, TRIPLE, User } from './users.ts';

let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'mq-sharing-'));
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

// A new folder on disk
function folderAt(name: string): string {
  const path = join(root, name);
  mkdirSync(path);
  return path;
}

// The files in a folder on disk, by path, in path order, but for the app's git history (history.test.ts)
function files(path: string): string[] {
  return (readdirSync(path, { recursive: true, withFileTypes: true }) as { name: string; parentPath: string; isFile(): boolean }[])
    .filter((entry) => entry.isFile()).map((entry) => join(entry.parentPath, entry.name).slice(path.length + 1))
    .filter((file) => !file.startsWith('.git/')).sort();
}

// Ana's workspace has the Doubling dagboard, its brick and its snapshot
async function anaWithDoubling(): Promise<User> {
  const ana = new User('Ana');
  await ana.saveBrick('double', DOUBLE);
  await ana.saveDagboard('Doubling', dagboardOf('double', 21));
  await ana.computeAndSave('Doubling');
  return ana;
}

// Ben's workspace has Tripling and its brick
async function benWithTripling(ben = new User('Ben')): Promise<User> {
  await ben.saveBrick('triple', TRIPLE);
  await ben.saveDagboard('Tripling', dagboardOf('triple', 2));
  return ben;
}

async function twoUsers(): Promise<{ ana: User; ben: User }> {
  return { ana: await anaWithDoubling(), ben: await benWithTripling() };
}

// Both users keep the workspace in one shared folder, Ben from a browser that had none, and each
// has the other's work
async function sharing(): Promise<{ ana: User; ben: User; shared: string }> {
  const ana = await anaWithDoubling();
  const shared = folderAt('shared');
  await ana.keepIn(diskFolder(shared));
  const ben = new User('Ben');
  await ben.keepIn(diskFolder(shared));
  await benWithTripling(ben);
  await ben.sync();
  await ana.sync();
  return { ana, ben, shared };
}

describe('a shared folder', () => {
  it("brings one user's bricks, dagboards and snapshots to another, who computes the dagboards with the code their author saved", async () => {
    const ana = await anaWithDoubling();
    const shared = folderAt('shared');

    await expect(ana.keepIn(diskFolder(shared))).resolves.toMatchObject({ location: 'folder', folder: 'shared', conflicts: 0, skipped: 0 });
    expect(files(shared)).toEqual([
      '.dagboard/bricks/double.json', '.dagboard/lock.json', '.dagboard/snapshots/Doubling.json', '.gitignore', 'README.md', 'dagboards/Doubling.dgb',
      'pyproject.toml', 'workspace/__init__.py', 'workspace/double.py',
    ]);
    // Ben chooses the same folder, with a handle of his own, from a browser with no workspace yet,
    // and then makes his own
    const ben = new User('Ben');
    await expect(ben.keepIn(diskFolder(shared))).resolves.toMatchObject({ location: 'folder', folder: 'shared', conflicts: 0, skipped: 0 });
    await benWithTripling(ben);
    await ben.sync();
    await ana.sync();

    for (const user of [ana, ben]) {
      expect(await user.dagboards()).toEqual(['Doubling', 'Tripling']);
      expect(await user.bricks()).toEqual(['double', 'triple']);
    }
    expect(await ben.code('double')).toBe(DOUBLE);
    expect(await ben.snapshot('Doubling')).toEqual({ 1: 42 });
    expect(await ben.compute('Doubling')).toEqual({ 1: 42 });
    expect(await ana.compute('Tripling')).toEqual({ 1: 6 });
    // Each ran the other's brick from the code it was given
    expect(ben.host!.requests.filter(({ method }) => method === 'computeTmpFn').map(({ request }) => 'code' in request && request.code)).toEqual([DOUBLE]);
    expect(files(shared)).toEqual([
      '.dagboard/bricks/double.json', '.dagboard/bricks/triple.json', '.dagboard/lock.json', '.dagboard/snapshots/Doubling.json', '.gitignore', 'README.md',
      'dagboards/Doubling.dgb', 'dagboards/Tripling.dgb', 'pyproject.toml', 'workspace/__init__.py', 'workspace/double.py', 'workspace/triple.py',
    ]);
  });

  it('asks a user whose browser keeps a workspace of their own which of the two to keep, and merges nothing', async () => {
    const { ana, ben } = await twoUsers();
    const shared = folderAt('shared');
    await ana.keepIn(diskFolder(shared));
    const before = files(shared);

    const status = await ben.keepIn(diskFolder(shared));

    expect(status.review?.first).toMatchObject({
      another: true, toFolder: [{ kind: 'dagboard', name: 'Tripling' }, { kind: 'brick', name: 'triple' }],
      toBrowser: [{ kind: 'dagboard', name: 'Doubling' }, { kind: 'brick', name: 'double' }],
    });
    expect(files(shared)).toEqual(before);
    expect(await ben.dagboards()).toEqual(['Tripling']);
  });

  it("brings each user's changes to the other, a brick's code and a dagboard's input, with the snapshot that matches them", async () => {
    const { ana, ben, shared } = await sharing();

    await ben.saveBrick('double', SQUARE);
    await ben.saveDagboard('Doubling', dagboardOf('double', 5));
    await ben.sync();
    await ana.sync();
    expect(await ana.code('double')).toBe(SQUARE);
    // Ben's save deleted the snapshot, which no longer matched the dagboard, and Ana's went with it
    expect(await ana.snapshot('Doubling')).toBeUndefined();
    expect(await ana.compute('Doubling')).toEqual({ 1: 25 });

    await ana.computeAndSave('Doubling');
    await ana.sync();
    await ben.sync();
    expect(await ben.snapshot('Doubling')).toEqual({ 1: 25 });

    // Ben edits the brick's .py in the folder, in his editor, and both apps take it
    writeFileSync(join(shared, 'workspace/double.py'), TRIPLE);
    await ben.sync();
    await ana.sync();
    for (const user of [ana, ben]) {
      expect(await user.code('double')).toBe(TRIPLE);
      expect(await user.compute('Doubling')).toEqual({ 1: 15 });
    }
  });

  it('deletes both ways', async () => {
    const { ana, ben, shared } = await sharing();

    await ana.deleteDagboard('Tripling');
    await ana.deleteBrick('triple');
    await ana.sync();
    // Deleting what the other user deleted waits for the user's word
    await expect(ben.sync()).resolves.toMatchObject({ review: { deleted: [{ kind: 'dagboard', name: 'Tripling' }, { kind: 'brick', name: 'triple' }] } });
    expect(await ben.dagboards()).toEqual(['Doubling', 'Tripling']);
    await ben.confirm();
    expect(await ben.dagboards()).toEqual(['Doubling']);
    expect(await ben.bricks()).toEqual(['double']);

    await ben.deleteDagboard('Doubling');
    await ben.sync();
    await ana.sync();
    await ana.confirm();
    expect(await ana.dagboards()).toEqual([]);
    // Each confirmed sync kept a copy of what it deleted in conflicts/, a dagboard's snapshot too
    const copies = files(shared).filter((path) => path.startsWith('conflicts/'));
    expect(copies).toHaveLength(4);
    expect(copies).toEqual(expect.arrayContaining([
      expect.stringMatching(/^conflicts\/[^/]+\/dagboards\/Tripling\.dgb$/),
      expect.stringMatching(/^conflicts\/[^/]+\/workspace\/triple\.py$/),
      expect.stringMatching(/^conflicts\/[^/]+\/dagboards\/Doubling\.dgb$/),
      expect.stringMatching(/^conflicts\/[^/]+\/dagboards\/Doubling\.results\.json$/),
    ]));
    expect(files(shared).filter((path) => !path.startsWith('conflicts/'))).toEqual(['.dagboard/bricks/double.json', '.dagboard/lock.json', '.gitignore', 'README.md', 'pyproject.toml', 'workspace/__init__.py', 'workspace/double.py']);
  });

  it('keeps the newer of two changes to a dagboard between syncs in both workspaces, and the other in conflicts/, counted in both', async () => {
    const { ana, ben, shared } = await sharing();

    await ana.saveDagboard('Doubling', dagboardOf('double', 21, "Ana's"));
    await ana.sync();
    // Ben changes it before his tab syncs, so after Ana's change reached the folder
    await ben.saveDagboard('Doubling', dagboardOf('double', 21, "Ben's"));
    await expect(ben.sync()).resolves.toMatchObject({ conflicts: 1 });
    await expect(ana.sync()).resolves.toMatchObject({ conflicts: 1 });

    expect(await ana.tabs('Doubling')).toEqual(["Ben's"]);
    expect(await ben.tabs('Doubling')).toEqual(["Ben's"]);
    const copies = files(shared).filter((path) => path.startsWith('conflicts/'));
    expect(copies).toEqual([expect.stringMatching(/^conflicts\/[^/]+\/dagboards\/Doubling\.dgb$/)]);
  });

  it('loses nothing when both users sync at the same moment, and the next syncs leave both with every change', async () => {
    const { ana, ben, shared } = await sharing();

    await ana.saveBrick('square', SQUARE);
    await ana.saveDagboard('Squaring', dagboardOf('square', 4));
    await ben.saveDagboard('Tripling', dagboardOf('triple', 7));
    await ben.deleteDagboard('Doubling');
    await Promise.all([ana.sync(), ben.sync()]);
    await Promise.all([ana.sync(), ben.sync()]);
    // Ana's sync waits for her word to delete the dagboard Ben deleted, and keeps a copy of it, with
    // its snapshot, and of her Tripling, which Ben's replaces
    await expect(ana.status()).resolves.toMatchObject({ review: { deleted: [{ name: 'Doubling' }], replaced: [{ name: 'Tripling' }] } });
    await ana.confirm();
    await ben.sync();
    expect(files(shared).filter((path) => path.startsWith('conflicts/'))).toEqual([
      expect.stringMatching(/^conflicts\/[^/]+\/dagboards\/Doubling\.dgb$/),
      expect.stringMatching(/^conflicts\/[^/]+\/dagboards\/Doubling\.results\.json$/),
      expect.stringMatching(/^conflicts\/[^/]+\/dagboards\/Tripling\.dgb$/),
    ]);

    for (const user of [ana, ben]) {
      expect(await user.dagboards()).toEqual(['Squaring', 'Tripling']);
      expect(await user.bricks()).toEqual(['double', 'square', 'triple']);
      expect(await user.compute('Squaring')).toEqual({ 1: 16 });
      expect(await user.compute('Tripling')).toEqual({ 1: 21 });
      await expect(user.status()).resolves.toMatchObject({ conflicts: 3, skipped: 0 });
    }
  });
});

describe('two folders that a drive keeps in step', () => {
  it("bring a dagboard that arrives before its brick, which computes once the brick arrives too", async () => {
    const { ana, ben } = await twoUsers();
    const anas = folderAt('ana');
    const bens = folderAt('ben');
    await ana.keepIn(diskFolder(anas));
    await ben.keepIn(diskFolder(bens));

    // The drive copies the dagboard to Ben's folder first, keeping its time
    cpSync(join(anas, 'dagboards/Doubling.dgb'), join(bens, 'dagboards/Doubling.dgb'), { preserveTimestamps: true });
    await ben.sync();
    expect(await ben.dagboards()).toEqual(['Doubling', 'Tripling']);
    expect(await ben.bricks()).toEqual(['triple']);
    expect(await ben.compute('Doubling')).toEqual({ 1: expect.stringMatching(/No id `double`/) });

    for (const path of ['workspace/double.py', '.dagboard/bricks/double.json']) {
      cpSync(join(anas, path), join(bens, path), { preserveTimestamps: true });
    }
    await ben.sync();
    expect(await ben.code('double')).toBe(DOUBLE);
    expect(await ben.compute('Doubling')).toEqual({ 1: 42 });
    expect(await ben.tabs('Tripling')).toEqual(['Main']);
  });
});
