// SettingsRepository's contract. The user settings are SimpleObjectStore's methods on the user's
// mq.settings.UserSettings, the bucket's studio.settings object. Each edition keeps the appearance
// in the object store as it chooses: studio inside the org's settings object, and the single-user
// edition as an mq.settings.Appearance. So the suite keeps the objects that PutObject stores, and
// checks that the appearance comes back as it was saved.

import { Code, RpcError, type RpcStatus } from '@microquant/contracts/rpc';
import { describe, expect, it } from 'vitest';
import { harness, type Connect, type FakeGateway } from './gateway.ts';
import { expectRejection, failWith, STATUS } from './values.ts';

const STORE = 'mq.object_store.SimpleObjectStore';
const USER_SETTINGS = 'mq.settings.UserSettings';
const SETTINGS = { theme: 'dark', favourites: ['_private/Doubling'], language: 'en', siteAppearance: { primaryColor: 'teal' } };
const APPEARANCE = { primaryColor: 'teal', styles: { name: 'Test', graphColors: ['#111111', '#222222'] } };
const OTHER_APPEARANCE = { styles: { name: 'Other' } };

// A failure other than NOT_FOUND, which the single-user edition's getUserSettings reads as no
// settings yet
const FAILED: RpcStatus = {
  code: Code.UNAVAILABLE,
  message: 'object store unavailable',
  details: [{ '@type': 'type.googleapis.com/google.rpc.ErrorInfo', reason: 'UNAVAILABLE', domain: 'microquant.io', metadata: {} }],
};

const userBucket = { name: '_private', objectType: USER_SETTINGS, org: '_root' };
const ref = { objectId: 'studio.settings' };

interface Bucket {
  name?: string;
  objectType?: string;
  org?: string;
}

/**
 * Answers SimpleObjectStore's GetObject, PutObject and DeleteObject from the objects PutObject
 * stored, by type, org, bucket and id. GetObject fails with `STATUS`, a NOT_FOUND, for an object
 * that isn't there, as the server's object store does.
 */
function keepObjects(gateway: FakeGateway): void {
  const objects = new Map<string, unknown>();
  const key = (bucket: Bucket | undefined, objectId: string | undefined) =>
    JSON.stringify([bucket?.objectType, bucket?.org, bucket?.name, objectId]);
  gateway.answer(`${STORE}/PutObject`, ({ body }) => {
    const { bucket, objectId, object } = body as { bucket?: Bucket; objectId?: string; object?: unknown };
    objects.set(key(bucket, objectId), object);
    return {};
  });
  gateway.answer(`${STORE}/GetObject`, ({ body }) => {
    const { objectRef } = body as { objectRef?: { bucket?: Bucket; ref?: { objectId?: string } } };
    const object = objects.get(key(objectRef?.bucket, objectRef?.ref?.objectId));
    if (object === undefined) {
      throw new RpcError(STATUS.code, STATUS.message, STATUS.details);
    }
    return { bucket: objectRef?.bucket?.name, object };
  });
  gateway.answer(`${STORE}/DeleteObject`, ({ body }) => {
    const { bucket, ref } = body as { bucket?: Bucket; ref?: { objectId?: string } };
    objects.delete(key(bucket, ref?.objectId));
    return {};
  });
}

export function settingsRepositoryContract(connect: Connect): void {
  describe('SettingsRepository', () => {
    const setup = harness(connect);

    it('getUserSettings reads the user settings in the bucket', async () => {
      const { backend, gateway } = setup();
      gateway.answer(`${STORE}/GetObject`, () => ({ bucket: '_private', object: { '@type': USER_SETTINGS, ...SETTINGS } }));
      await expect(backend.settingsRepository.getUserSettings('_root', '_private')).resolves.toMatchObject(SETTINGS);
      expect(gateway.calls).toMatchObject([{ method: `${STORE}/GetObject`, body: { objectRef: { bucket: userBucket, ref } } }]);
    });

    it('saveUserSettings stores them, typed', async () => {
      const { backend, gateway } = setup();
      gateway.answer(`${STORE}/PutObject`, () => ({}));
      await expect(backend.settingsRepository.saveUserSettings('_root', '_private', SETTINGS)).resolves.toBeUndefined();
      expect(gateway.calls).toMatchObject([{
        method: `${STORE}/PutObject`,
        body: { bucket: userBucket, objectId: 'studio.settings', object: { '@type': USER_SETTINGS, ...SETTINGS } },
      }]);
    });

    it('getAppearance rejects with NOT_FOUND when no appearance is stored', async () => {
      const { backend, gateway } = setup();
      keepObjects(gateway);
      await expectRejection(backend.settingsRepository.getAppearance('_root'), STATUS);
    });

    it('saveAppearance stores the appearance, and getAppearance gives it back', async () => {
      const { backend, gateway } = setup();
      keepObjects(gateway);
      const repository = backend.settingsRepository;
      await expect(repository.saveAppearance('_root', APPEARANCE)).resolves.toBeUndefined();
      await expect(repository.getAppearance('_root')).resolves.toMatchObject(APPEARANCE);
      await expect(repository.saveAppearance('_root', OTHER_APPEARANCE)).resolves.toBeUndefined();
      const replaced = await repository.getAppearance('_root');
      expect(replaced).toMatchObject(OTHER_APPEARANCE);
      expect(replaced).not.toHaveProperty('primaryColor');
    });

    it('deleteAppearance deletes it, so getAppearance rejects with NOT_FOUND', async () => {
      const { backend, gateway } = setup();
      keepObjects(gateway);
      const repository = backend.settingsRepository;
      await repository.saveAppearance('_root', APPEARANCE);
      await expect(repository.deleteAppearance('_root')).resolves.toBeUndefined();
      await expectRejection(repository.getAppearance('_root'), STATUS);
    });

    it("keeps the appearance in the object store's objects", async () => {
      const { backend, gateway } = setup();
      keepObjects(gateway);
      const repository = backend.settingsRepository;
      await repository.saveAppearance('_root', APPEARANCE);
      await repository.getAppearance('_root');
      await repository.deleteAppearance('_root');
      // studio reads the org's settings before it saves or deletes the appearance in them, to keep their other fields
      expect(new Set(gateway.calls.map(({ method }) => method))).toEqual(new Set([`${STORE}/PutObject`, `${STORE}/GetObject`, `${STORE}/DeleteObject`]));
    });

    it('every method rejects with the Response of a failed call', async () => {
      const { backend, gateway } = setup();
      for (const method of ['GetObject', 'PutObject', 'DeleteObject']) {
        gateway.answer(`${STORE}/${method}`, failWith(FAILED));
      }
      const repository = backend.settingsRepository;
      await expectRejection(repository.getUserSettings('_root', '_private'), FAILED);
      await expectRejection(repository.saveUserSettings('_root', '_private', SETTINGS), FAILED);
      await expectRejection(repository.getAppearance('_root'), FAILED);
      await expectRejection(repository.saveAppearance('_root', APPEARANCE), FAILED);
      await expectRejection(repository.deleteAppearance('_root'), FAILED);
    });
  });
}
