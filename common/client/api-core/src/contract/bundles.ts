// Bundles' contract, for a backend of the single-user edition: singleuser.Bundles' Export, of the
// workspace as a repo to share too, Preview and Import, with the bundle crossing as bytes both
// ways, Source and Trust, ListSources and UpdateSource, OpenSandbox and
// CloseSandbox, whose sandbox's ports call the workspace's methods with its id in their metadata,
// and PushRepo, whose token hostTokensContract checks. backend-http has no
// Bundles, so describeBackendContract leaves this suite out.

import {
  CLOSE_SANDBOX, DAGBOARD_SOURCE, EXPORT_BUNDLE, IMPORT_BUNDLE, LIST_SOURCES, OPEN_SANDBOX, PREVIEW_BUNDLE, PUSH_REPO, SANDBOX_METADATA, TRUST_DAGBOARD,
  UPDATE_SOURCE, type BundleImport, type BundleOrigin, type BundlePreview, type DagboardSource, type HostedRepo, type RepoPush, type SourceUpdate,
} from '@microquant/contracts/bundles';
import { Code } from '@microquant/contracts/rpc';
import { describe, expect, it } from 'vitest';
import { harness, type Connect } from './gateway.ts';
import { COMPUTE_REQUEST, DAG, expectRejection, failWith, STATUS } from './values.ts';

const STORE = 'mq.object_store.SimpleObjectStore';

const BUNDLE = new Uint8Array([0x50, 0x4b, 0x05, 0x06, 0, 0, 0, 0]);

const PREVIEW: BundlePreview = {
  formatVersion: 1, readable: true, edition: 'single-user', build: 'test', backup: false,
  runtimes: [{ id: { org: '_root', bucket: 'lib', name: 'pyodide' }, language: 'python', languageVersion: '3.14.2' }],
  dagboards: [{ id: 'Doubling', searchMetadata: null, snapshot: false, exists: true }],
  functions: [{ id: '_private/double', exists: false }],
  data: [],
  settings: [{ type: 'mq.settings.UserSettings', id: 'studio.settings', exists: true }],
  missingRuntimes: [],
  missingBricks: ['_root.lib/examples/math.sqrt'],
};

const IMPORTED: BundleImport = {
  imported: { dagboards: [], functions: ['_private/double'], data: [], settings: [] },
  skipped: { dagboards: ['Doubling'], functions: [], data: [], settings: ['mq.settings.UserSettings'] },
  missingRuntimes: [],
  missingBricks: [],
};

const SOURCE: DagboardSource = {
  dagboard: 'Doubling', file: 'doubling.zip', trusted: '2026-10-20T08:00:00.000Z', bricks: { '_private/double': 'hash' }, changed: ['_private/double'],
};

const ORIGIN: BundleOrigin = { kind: 'git', repo: { host: 'github.com', path: 'ada/dagboards' }, ref: 'main', commit: 'a'.repeat(40) };

const UPDATE: SourceUpdate = {
  origin: ORIGIN,
  files: [{ path: 'workspace/double.py', kind: 'brick', id: '_private/double', change: 'changed', kept: false, text: 'def handle(x):\n    return 2 * x\n', diff: '--- a/workspace/double.py\n' }],
  modules: ['workspace'],
};

const ADA: HostedRepo = { host: 'github.com', path: 'ada/dagboards' };
const MOVED: RepoPush = { kind: 'moved', branch: 'main', head: 'b'.repeat(40), last: 'a'.repeat(40), commits: ['Fix the README'] };

export function bundlesContract(connect: Connect): void {
  describe('Bundles', () => {
    const setup = harness(connect);

    const connectBundles = () => {
      const { backend, gateway } = setup();
      expect(backend.bundles).toBeDefined();
      return { bundles: backend.bundles!, gateway };
    };

    it('export exports the whole workspace without a list, and resolves with the bundle as bytes', async () => {
      const { bundles, gateway } = connectBundles();
      gateway.answer(EXPORT_BUNDLE, () => BUNDLE);
      const bytes = await bundles.export();
      expect(bytes).toBeInstanceOf(Uint8Array);
      expect([...bytes]).toEqual([...BUNDLE]);
      expect(gateway.calls).toMatchObject([{ method: EXPORT_BUNDLE, body: {} }]);
    });

    it('export names the chosen dagboards', async () => {
      const { bundles, gateway } = connectBundles();
      gateway.answer(EXPORT_BUNDLE, () => BUNDLE);
      await bundles.export(['Doubling']);
      expect(gateway.calls).toMatchObject([{ method: EXPORT_BUNDLE, body: { dagboards: ['Doubling'] } }]);
    });

    it('exportRepo exports the whole workspace as a repo to share, and resolves with its zip as bytes', async () => {
      const { bundles, gateway } = connectBundles();
      gateway.answer(EXPORT_BUNDLE, () => BUNDLE);
      expect([...(await bundles.exportRepo())]).toEqual([...BUNDLE]);
      expect(gateway.calls).toMatchObject([{ method: EXPORT_BUNDLE, body: { share: true } }]);
    });

    it('preview sends the bundle as bytes, and resolves with the preview', async () => {
      const { bundles, gateway } = connectBundles();
      gateway.answer(PREVIEW_BUNDLE, () => PREVIEW);
      await expect(bundles.preview(BUNDLE)).resolves.toEqual(PREVIEW);
      const { method, body } = gateway.calls[0]!;
      expect(method).toBe(PREVIEW_BUNDLE);
      expect((body as { bundle: unknown }).bundle).toBeInstanceOf(Uint8Array);
      expect([...(body as { bundle: Uint8Array }).bundle]).toEqual([...BUNDLE]);
    });

    it('import sends the bundle as bytes and what to do with ids that exist, and resolves with what it wrote', async () => {
      const { bundles, gateway } = connectBundles();
      gateway.answer(IMPORT_BUNDLE, () => IMPORTED);
      await expect(bundles.import(BUNDLE, 'skip')).resolves.toEqual(IMPORTED);
      const { method, body } = gateway.calls[0]!;
      expect(method).toBe(IMPORT_BUNDLE);
      expect(body).toMatchObject({ conflicts: 'skip' });
      expect((body as { bundle: unknown }).bundle).toBeInstanceOf(Uint8Array);
    });

    it('import sends whether the bundle is untrusted, and the file it came from', async () => {
      const { bundles, gateway } = connectBundles();
      gateway.answer(IMPORT_BUNDLE, () => IMPORTED);
      await bundles.import(BUNDLE, 'replace', { untrusted: true });
      await bundles.import(BUNDLE, 'replace', { source: 'doubling.zip' });
      expect(gateway.calls).toMatchObject([
        { method: IMPORT_BUNDLE, body: { conflicts: 'replace', untrusted: true } },
        { method: IMPORT_BUNDLE, body: { conflicts: 'replace', source: 'doubling.zip' } },
      ]);
    });

    it("source and trust name the dagboard, and resolve with where it came from, or null", async () => {
      const { bundles, gateway } = connectBundles();
      gateway.answer(DAGBOARD_SOURCE, ({ body }) => ((body as { dagboard: string }).dagboard === 'Doubling' ? SOURCE : null));
      gateway.answer(TRUST_DAGBOARD, () => ({ ...SOURCE, changed: [] }));
      await expect(bundles.source('Doubling')).resolves.toEqual(SOURCE);
      await expect(bundles.source('Own')).resolves.toBeNull();
      await expect(bundles.trust('Doubling')).resolves.toEqual({ ...SOURCE, changed: [] });
      expect(gateway.calls).toMatchObject([
        { method: DAGBOARD_SOURCE, body: { dagboard: 'Doubling' } }, { method: DAGBOARD_SOURCE, body: { dagboard: 'Own' } },
        { method: TRUST_DAGBOARD, body: { dagboard: 'Doubling' } },
      ]);
    });

    it('listSources resolves with where each dagboard from outside came from', async () => {
      const { bundles, gateway } = connectBundles();
      gateway.answer(LIST_SOURCES, () => [{ ...SOURCE, origin: ORIGIN }]);
      await expect(bundles.listSources()).resolves.toEqual([{ ...SOURCE, origin: ORIGIN }]);
      expect(gateway.calls).toMatchObject([{ method: LIST_SOURCES, body: {} }]);
    });

    it('update sends the dagboards, the source as read again, as bytes, and whether to write, and resolves with what it changes', async () => {
      const { bundles, gateway } = connectBundles();
      gateway.answer(UPDATE_SOURCE, () => UPDATE);
      await expect(bundles.update({ dagboards: ['Doubling'], origin: ORIGIN, bundle: BUNDLE, untrusted: true })).resolves.toEqual(UPDATE);
      const { method, body } = gateway.calls[0]!;
      expect(method).toBe(UPDATE_SOURCE);
      expect(body).toMatchObject({ dagboards: ['Doubling'], origin: ORIGIN, untrusted: true });
      expect((body as { bundle: unknown }).bundle).toBeInstanceOf(Uint8Array);
    });

    it("openSandbox sends the bundle as bytes, and its sandbox's ports call the workspace's methods with the sandbox's id", async () => {
      const { backend, gateway } = setup();
      gateway
        .answer(OPEN_SANDBOX, () => ({ sandbox: 'box-1' }))
        .answer(`${STORE}/ListObjects`, () => ({ items: [] }))
        .answer(`${STORE}/GetObject`, failWith({ code: Code.NOT_FOUND, message: 'No id', details: [] }))
        .answer('mq.faasd.FunctionService/GetFunction', () => ({ functionId: '_private/double', code: 'def handle(): ...' }))
        .answer('mq.dag.DagService/Validate', () => ({}))
        .answerStream('mq.dag.DagService/ComputeAsync', async function* () {
          yield { computationUuid: 'c-1' };
        });

      const sandbox = await backend.bundles!.openSandbox(BUNDLE);
      await sandbox.dagboardRepository.listSummaries('_root');
      await sandbox.functionCatalog.get('_private/double');
      await sandbox.dagCompute.validate(DAG);
      for await (const item of sandbox.dagCompute.computeStream(COMPUTE_REQUEST)) {
        expect(item).toEqual({ computationUuid: 'c-1' });
      }
      await expect(sandbox.snapshots.get({ org: '_root', bucket: '_private', id: 'Doubling' })).resolves.toBeNull();
      await backend.dagboardRepository.listSummaries('_root');

      const inside = { [SANDBOX_METADATA]: 'box-1' };
      const [open, ...calls] = gateway.calls;
      expect(open!.method).toBe(OPEN_SANDBOX);
      expect([...(open!.body as { bundle: Uint8Array }).bundle]).toEqual([...BUNDLE]);
      expect(open!.metadata[SANDBOX_METADATA]).toBeUndefined();
      expect(calls.map(({ method, metadata }) => [method, metadata[SANDBOX_METADATA]])).toEqual([
        [`${STORE}/ListObjects`, 'box-1'], ['mq.faasd.FunctionService/GetFunction', 'box-1'], ['mq.dag.DagService/Validate', 'box-1'],
        ['mq.dag.DagService/ComputeAsync', 'box-1'], [`${STORE}/GetObject`, 'box-1'],
        // The workspace's own ports name no sandbox
        [`${STORE}/ListObjects`, undefined],
      ]);
      expect(calls[0]!.metadata).toMatchObject(inside);
    });

    it("a sandbox's close closes it, and its ports then reject as their calls do", async () => {
      const { bundles, gateway } = connectBundles();
      gateway
        .answer(OPEN_SANDBOX, () => ({ sandbox: 'box-1' }))
        .answer(CLOSE_SANDBOX, () => null)
        .answer(`${STORE}/ListObjects`, failWith({ code: Code.NOT_FOUND, message: 'The sandbox is closed', details: [] }));
      const sandbox = await bundles.openSandbox(BUNDLE);
      await expect(sandbox.close()).resolves.toBeUndefined();
      await expectRejection(sandbox.dagboardRepository.listSummaries('_root'), { code: Code.NOT_FOUND, message: 'The sandbox is closed', details: [] });
      expect(gateway.callsTo(CLOSE_SANDBOX)).toMatchObject([{ body: { sandbox: 'box-1' } }]);
      expect(gateway.callsTo(CLOSE_SANDBOX)[0]!.metadata[SANDBOX_METADATA]).toBeUndefined();
    });

    it('pushRepo sends the repo, the message and whether to push on top, and resolves with how it went', async () => {
      const { bundles, gateway } = connectBundles();
      gateway.answer(PUSH_REPO, () => MOVED);
      await expect(bundles.pushRepo({ repo: ADA, message: 'Share the workspace' })).resolves.toEqual(MOVED);
      await bundles.pushRepo({ repo: ADA, message: 'Share the workspace', onTop: true });
      expect(gateway.calls).toMatchObject([
        { method: PUSH_REPO, body: { repo: ADA, message: 'Share the workspace' } },
        { method: PUSH_REPO, body: { repo: ADA, message: 'Share the workspace', onTop: true } },
      ]);
    });

    it('every method rejects with the Response of a failed call', async () => {
      const { bundles, gateway } = connectBundles();
      for (const method of [EXPORT_BUNDLE, PREVIEW_BUNDLE, IMPORT_BUNDLE, DAGBOARD_SOURCE, TRUST_DAGBOARD, LIST_SOURCES, UPDATE_SOURCE, OPEN_SANDBOX, PUSH_REPO]) {
        gateway.answer(method, failWith(STATUS));
      }
      await expectRejection(bundles.export(), STATUS);
      await expectRejection(bundles.exportRepo(), STATUS);
      await expectRejection(bundles.preview(BUNDLE), STATUS);
      await expectRejection(bundles.import(BUNDLE, 'replace'), STATUS);
      await expectRejection(bundles.source('Doubling'), STATUS);
      await expectRejection(bundles.trust('Doubling'), STATUS);
      await expectRejection(bundles.listSources(), STATUS);
      await expectRejection(bundles.update({ dagboards: ['Doubling'], origin: ORIGIN, bundle: BUNDLE }), STATUS);
      await expectRejection(bundles.openSandbox(BUNDLE), STATUS);
      await expectRejection(bundles.pushRepo({ repo: ADA, message: 'Share the workspace' }), STATUS);
    });
  });
}
