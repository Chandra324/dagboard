// Sources from outside from the window's side, with the contracts' fake gateway as the
// monoserver: a repo and a zip go to ReadSource as they are, and a folder the picker gives, to read
// only, as its handle. Without a picker there's no folder. The two ends pass messages as they are,
// since a real handle survives postMessage and a test's can't.

import { FakeGateway } from '@microquant/api-core/contract';
import { READ_SOURCE, type SourceRead } from '@microquant/contracts/bundles';
import { serve, type Endpoint } from '@microquant/contracts/rpc';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createWorkerBackend, type FolderPicker, type PickedFolder, type WorkerBackend } from '../src/index.ts';
import { Device } from './storage.ts';

// Two ends that deliver each other's messages as they are, a task later, as a MessagePort would
function pair(): [Endpoint, Endpoint] {
  const targets = [new EventTarget(), new EventTarget()];
  const end = (own: EventTarget, other: EventTarget): Endpoint => ({
    postMessage: (data) => setTimeout(() => other.dispatchEvent(Object.assign(new Event('message'), { data }))),
    addEventListener: (type, listener) => own.addEventListener(type, listener),
    removeEventListener: (type, listener) => own.removeEventListener(type, listener),
  });
  return [end(targets[0], targets[1]), end(targets[1], targets[0])];
}

let closing: (() => void)[] = [];
afterEach(() => {
  closing.forEach((close) => close());
  closing = [];
});

function connect(gateway: FakeGateway, picker: FolderPicker | null = null): WorkerBackend {
  const [window, monoserver] = pair();
  const stop = serve(monoserver, gateway);
  const backend = createWorkerBackend(window, { keyStorage: new Device().tab(), storageManager: null, folderPicker: picker, page: null });
  closing.push(() => {
    backend.close();
    stop();
  });
  return backend;
}

const READ: SourceRead = { origin: { kind: 'folder', name: 'dagboards' }, bundle: new Uint8Array([1, 2, 3]), skipped: ['data/big.csv'] };
const REPO = { host: 'github.com', path: 'ada/dagboards' } as const;

describe('sources from outside, from the window', () => {
  it('reads a repo, at its default branch or a ref, and since a commit for an update, with ReadSource, and no zip', async () => {
    const gateway = new FakeGateway().answer(READ_SOURCE, () => READ);
    const backend = connect(gateway);

    await expect(backend.sources.readRepo(REPO)).resolves.toEqual(READ);
    await backend.sources.readRepo(REPO, 'v1');
    await backend.sources.readRepo(REPO, 'main', 'c'.repeat(40));

    expect(gateway.callsTo(READ_SOURCE).map(({ body }) => body)).toEqual([
      { kind: 'git', repo: REPO }, { kind: 'git', repo: REPO, ref: 'v1' }, { kind: 'git', repo: REPO, ref: 'main', since: 'c'.repeat(40) },
    ]);
    expect(Object.keys(backend.sources)).not.toContain('readZip');
  });

  it('picks a folder to read only, and hands its handle to ReadSource, or reads nothing once the user closes the picker', async () => {
    const folder: PickedFolder = { kind: 'directory', name: 'dagboards' };
    const picker = vi.fn<FolderPicker>(async () => folder);
    const gateway = new FakeGateway().answer(READ_SOURCE, () => READ);

    await expect(connect(gateway, picker).sources.pickFolder!()).resolves.toEqual(READ);
    expect(picker).toHaveBeenCalledWith({ id: 'microquant-source', mode: 'read' });
    expect((gateway.callsTo(READ_SOURCE)[0]!.body as { kind: string; folder: unknown })).toEqual({ kind: 'folder', folder });
    expect((gateway.callsTo(READ_SOURCE)[0]!.body as { folder: unknown }).folder).toBe(folder);

    const closed = connect(gateway, async () => Promise.reject(new DOMException('The user aborted a request.', 'AbortError')));
    await expect(closed.sources.pickFolder!()).resolves.toBeUndefined();
    expect(gateway.callsTo(READ_SOURCE)).toHaveLength(1);
  });

  it('has no folder without a picker', () => {
    expect(connect(new FakeGateway()).sources.pickFolder).toBeUndefined();
  });
});
