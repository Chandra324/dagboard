// Snapshots' contract, for a backend of the single-user edition: SimpleObjectStore's GetObject on
// mq.dag.DagResults objects, which the workspace keeps under their dagboard's id, and its GetObject
// and PutObject on the dagboards' pictures, each a google.protobuf.Struct with its SVG under
// preview/<the dagboard's id>. backend-http has no Snapshots, so describeBackendContract leaves this
// suite out.

import { Code } from '@microquant/contracts/rpc';
import type { DagResultsJson } from '@microquant/contracts/shared/dag';
import { describe, expect, it } from 'vitest';
import { harness, type Connect } from './gateway.ts';
import { expectRejection, failWith, nodeResults, STATUS } from './values.ts';

const STORE = 'mq.object_store.SimpleObjectStore';
const TYPE = 'mq.dag.DagResults';
const PREVIEW_TYPE = 'google.protobuf.Struct';
const REF = { org: '_root', bucket: '_private', id: 'Doubling' };
const SNAPSHOT: DagResultsJson = { results: [nodeResults(1, 21), nodeResults(2, 42)] };
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 100" fill="none"><polyline points="8,90 232,10"/></svg>';

export function snapshotsContract(connect: Connect): void {
  describe('Snapshots', () => {
    const setup = harness(connect);

    const connectSnapshots = () => {
      const { backend, gateway } = setup();
      expect(backend.snapshots).toBeDefined();
      return { snapshots: backend.snapshots!, gateway };
    };

    it("get reads the dagboard's mq.dag.DagResults with GetObject, and resolves with it, untyped", async () => {
      const { snapshots, gateway } = connectSnapshots();
      gateway.answer(`${STORE}/GetObject`, () => ({
        bucket: '_private', metadata: { hash: 'aGFzaA==', bytes: '64' }, object: { '@type': TYPE, ...SNAPSHOT }, tags: [],
      }));
      await expect(snapshots.get(REF)).resolves.toEqual(SNAPSHOT);
      expect(gateway.calls).toMatchObject([{
        method: `${STORE}/GetObject`,
        body: { objectRef: { bucket: { name: '_private', objectType: TYPE, org: '_root' }, ref: { objectId: 'Doubling' } } },
      }]);
    });

    it('get resolves with null when the dagboard has no snapshot', async () => {
      const { snapshots, gateway } = connectSnapshots();
      gateway.answer(`${STORE}/GetObject`, failWith({ code: Code.NOT_FOUND, message: 'No id `Doubling`', details: [] }));
      await expect(snapshots.get(REF)).resolves.toBeNull();
    });

    it('get rejects with the Response of a call that fails otherwise', async () => {
      const { snapshots, gateway } = connectSnapshots();
      const status = { ...STATUS, code: Code.UNAVAILABLE, message: 'the store is closed' };
      gateway.answer(`${STORE}/GetObject`, failWith(status));
      await expectRejection(snapshots.get(REF), status);
    });

    it("preview reads the dagboard's picture with GetObject, and resolves with its SVG", async () => {
      const { snapshots, gateway } = connectSnapshots();
      gateway.answer(`${STORE}/GetObject`, () => ({
        bucket: '_private', metadata: { hash: 'aGFzaA==', bytes: '128' }, object: { '@type': PREVIEW_TYPE, svg: SVG }, tags: [],
      }));
      await expect(snapshots.preview(REF)).resolves.toBe(SVG);
      expect(gateway.calls).toMatchObject([{
        method: `${STORE}/GetObject`,
        body: { objectRef: { bucket: { name: '_private', objectType: PREVIEW_TYPE, org: '_root' }, ref: { objectId: 'preview/Doubling' } } },
      }]);
    });

    it('preview resolves with null when the dagboard has no picture', async () => {
      const { snapshots, gateway } = connectSnapshots();
      gateway.answer(`${STORE}/GetObject`, failWith({ code: Code.NOT_FOUND, message: 'No id `preview/Doubling`', details: [] }));
      await expect(snapshots.preview(REF)).resolves.toBeNull();
    });

    it('preview rejects with the Response of a call that fails otherwise', async () => {
      const { snapshots, gateway } = connectSnapshots();
      const status = { ...STATUS, code: Code.UNAVAILABLE, message: 'the store is closed' };
      gateway.answer(`${STORE}/GetObject`, failWith(status));
      await expectRejection(snapshots.preview(REF), status);
    });

    it('keepPreview saves the picture with PutObject', async () => {
      const { snapshots, gateway } = connectSnapshots();
      gateway.answer(`${STORE}/PutObject`, () => ({ hash: 'aGFzaA==', bytes: '128' }));
      await expect(snapshots.keepPreview(REF, SVG)).resolves.toBeUndefined();
      expect(gateway.calls).toMatchObject([{
        method: `${STORE}/PutObject`,
        body: { bucket: { name: '_private', objectType: PREVIEW_TYPE, org: '_root' }, objectId: 'preview/Doubling', object: { '@type': PREVIEW_TYPE, svg: SVG } },
      }]);
    });
  });
}
