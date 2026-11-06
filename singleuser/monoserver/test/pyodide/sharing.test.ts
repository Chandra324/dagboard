// Sharing on Pyodide: a brick one user saves, whose metadata their Pyodide host reads, and
// a dagboard that runs it after a library brick, reach another user through a shared git repo and
// through a shared folder, and compute in that user's own Pyodide host as they did in
// the author's. A change to the brick's code goes back the same way. Each user is a monoserver with
// a Pyodide host of their own, on a browser of their own (test/sharing/users.ts).

import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { JsonObject } from '@bufbuild/protobuf';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { pyodideMonoserver, type PyodideMonoserver } from '../../src/node/pyodide-monoserver.ts';
import { arc, fn, t, v } from '../engine/builders.ts';
import { diskFolder } from '../sharing/disk-folder.ts';
import { changes, commitAll, git } from '../sharing/git.ts';
import { ownBrowser, User } from '../sharing/users.ts';

const GROW = 'def handle(x: float, years: int = 3) -> float:\n    """x after `years` years at 10%."""\n    return round(x * 1.1**years, 6)\n';
const SHRINK = 'def handle(x: float, years: int = 3) -> float:\n    """x after `years` years at -10%."""\n    return round(x * 0.9**years, 6)\n';
const HALVE = 'def handle(x: float) -> float:\n    return x / 2\n';

// The library's square of x, then the workspace's brick `brick` on it
const dagboardOf = (brick: string, x: number): JsonObject => ({
  '@type': 'mq.dagboard.Dagboard',
  dag: {
    nodes: {
      1: fn('_root.lib/examples/math.square', { x: { type: t.float, fixture: v.float(x) } }, { '': t.float }),
      2: fn(`_private/${brick}`, { x: t.float }, { '': t.float }),
    },
    arcs: [arc(1, '', 2, 'x')],
  },
  tabs: [{ name: 'Main' }],
});

let root: string;
let monoservers: PyodideMonoserver[] = [];
let ana: User;
let ben: User;

beforeAll(async () => {
  root = mkdtempSync(join(tmpdir(), 'mq-sharing-'));
  monoservers = await Promise.all([pyodideMonoserver({ folder: ownBrowser() }), pyodideMonoserver({ folder: ownBrowser() })]);
  ana = new User('Ana', monoservers[0].router);
  ben = new User('Ben', monoservers[1].router);
});

afterAll(() => {
  monoservers.forEach((monoserver) => monoserver.close());
  rmSync(root, { recursive: true, force: true });
});

describe('sharing on Pyodide', () => {
  it("brings a brick and its dagboard through a shared git repo, which compute in the other user's Pyodide, and the brick's change back", async () => {
    await ana.saveBrick('grow', GROW);
    await ana.saveDagboard('Growth', dagboardOf('grow', 10));
    expect(await ana.compute('Growth')).toEqual({ 1: 100, 2: 133.1 });
    const origin = join(root, 'origin.git');
    git(root, 'init', '--quiet', '--bare', origin);
    const anas = join(root, 'ana');
    mkdirSync(anas);
    git(anas, 'init', '--quiet');
    await ana.keepIn(diskFolder(anas));
    commitAll(anas, 'Growth');
    git(anas, 'push', '--quiet', origin, 'main');

    const bens = join(root, 'ben');
    git(root, 'clone', '--quiet', origin, bens);
    await ben.keepIn(diskFolder(bens));
    expect(await ben.code('grow')).toBe(GROW);
    expect(await ben.compute('Growth')).toEqual({ 1: 100, 2: 133.1 });

    await ben.saveBrick('grow', SHRINK);
    await ben.sync();
    commitAll(bens, 'Shrink');
    git(bens, 'push', '--quiet');
    git(anas, 'pull', '--quiet', origin, 'main');
    await ana.sync();
    expect(await ana.compute('Growth')).toEqual({ 1: 100, 2: 72.9 });
    expect(changes(anas)).toEqual([]);
  });

  it("brings a brick and its dagboard through a shared folder, which compute in the other user's Pyodide", async () => {
    const shared = join(root, 'shared');
    mkdirSync(shared);
    await ben.keepIn(diskFolder(shared));
    await ana.keepIn(diskFolder(shared));
    await ben.saveBrick('halve', HALVE);
    await ben.saveDagboard('Halving', dagboardOf('halve', 3));
    expect(await ben.compute('Halving')).toEqual({ 1: 9, 2: 4.5 });
    await ben.sync();

    await ana.sync();
    expect(await ana.dagboards()).toEqual(['Growth', 'Halving']);
    expect(await ana.compute('Halving')).toEqual({ 1: 9, 2: 4.5 });
  });
});
