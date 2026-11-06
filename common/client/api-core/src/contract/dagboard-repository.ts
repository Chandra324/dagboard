// DagboardRepository's contract: SimpleObjectStore's methods on mq.dagboard.Dagboard objects.

import { describe, expect, it } from 'vitest';
import { harness, type Connect } from './gateway.ts';
import { CLEAN_DAGBOARD, expectRejection, failWith, SEARCH_METADATA, STALE_DAGBOARD, STATUS } from './values.ts';

const STORE = 'mq.object_store.SimpleObjectStore';
const TYPE = 'mq.dagboard.Dagboard';
const REF = { org: '_root', bucket: '_private', id: 'Doubling' };
const BUCKET = { name: '_private', objectType: TYPE, org: '_root' };

export function dagboardRepositoryContract(connect: Connect): void {
  describe('DagboardRepository', () => {
    const setup = harness(connect);

    it('get reads the object with GetObject, and resolves with the dagboard cleaned, its search metadata and its version', async () => {
      const { backend, gateway } = setup();
      gateway.answer(`${STORE}/GetObject`, () => ({
        bucket: '_private',
        metadata: { hash: 'aGFzaA==', bytes: '120', searchMetadata: SEARCH_METADATA },
        object: { '@type': TYPE, ...STALE_DAGBOARD },
        tags: [],
      }));
      const { dagboard, searchMetadata, version } = await backend.dagboardRepository.get(REF);
      expect(dagboard).toEqual({ '@type': TYPE, ...CLEAN_DAGBOARD });
      expect(searchMetadata).toEqual(SEARCH_METADATA);
      // The stored object's hash, which a save checks the page's dagboard against
      expect(version).toBe('aGFzaA==');
      expect(gateway.calls).toMatchObject([{ method: `${STORE}/GetObject`, body: { objectRef: { bucket: BUCKET, ref: { objectId: 'Doubling' } } } }]);
    });

    it('put stores the dagboard with PutObject, typed and with its search metadata, and resolves with the version saved', async () => {
      const { backend, gateway } = setup();
      gateway.answer(`${STORE}/PutObject`, () => ({ hash: 'aGFzaA==', bytes: '120' }));
      await expect(backend.dagboardRepository.put(REF, CLEAN_DAGBOARD, SEARCH_METADATA)).resolves.toEqual({ version: 'aGFzaA==' });
      expect(gateway.calls).toMatchObject([{
        method: `${STORE}/PutObject`,
        body: { bucket: BUCKET, objectId: 'Doubling', object: { '@type': TYPE, ...CLEAN_DAGBOARD }, searchMetadata: SEARCH_METADATA },
      }]);
    });

    it('put asks PutObject not to replace a dagboard there, with disallowOverwrite, as a new dagboard is saved', async () => {
      const { backend, gateway } = setup();
      gateway.answer(`${STORE}/PutObject`, () => ({ hash: 'aGFzaA==', bytes: '120' }));
      await backend.dagboardRepository.put(REF, CLEAN_DAGBOARD, SEARCH_METADATA, { disallowOverwrite: true });
      expect(gateway.calls).toMatchObject([{ method: `${STORE}/PutObject`, body: { bucket: BUCKET, objectId: 'Doubling', disallowOverwrite: true } }]);
    });

    it('delete calls DeleteObject', async () => {
      const { backend, gateway } = setup();
      gateway.answer(`${STORE}/DeleteObject`, () => ({}));
      await expect(backend.dagboardRepository.delete(REF)).resolves.toBeUndefined();
      expect(gateway.calls).toMatchObject([{ method: `${STORE}/DeleteObject`, body: { bucket: BUCKET, ref: { objectId: 'Doubling' } } }]);
    });

    it('listSummaries lists the metadata of every dagboard in the org, private buckets included', async () => {
      const { backend, gateway } = setup();
      const items = [{ name: 'Doubling', bucket: '_private', org: '_root', value: { searchMetadata: SEARCH_METADATA } }];
      gateway.answer(`${STORE}/ListObjects`, () => ({ items }));
      await expect(backend.dagboardRepository.listSummaries('_root')).resolves.toEqual(items);
      expect(gateway.calls).toMatchObject([{
        method: `${STORE}/ListObjects`,
        body: { bucket: { name: '*', objectType: TYPE, org: '_root' }, includePrivateBuckets: true },
      }]);
    });

    it('listSummaries resolves with an empty list when there are none', async () => {
      const { backend, gateway } = setup();
      gateway.answer(`${STORE}/ListObjects`, () => ({}));
      await expect(backend.dagboardRepository.listSummaries('_root')).resolves.toEqual([]);
    });

    it('every method rejects with the Response of a failed call', async () => {
      const { backend, gateway } = setup();
      for (const method of ['GetObject', 'PutObject', 'DeleteObject', 'ListObjects']) {
        gateway.answer(`${STORE}/${method}`, failWith(STATUS));
      }
      const repository = backend.dagboardRepository;
      await expectRejection(repository.get(REF), STATUS);
      await expectRejection(repository.put(REF, CLEAN_DAGBOARD, SEARCH_METADATA), STATUS);
      await expectRejection(repository.delete(REF), STATUS);
      await expectRejection(repository.listSummaries('_root'), STATUS);
    });
  });
}
