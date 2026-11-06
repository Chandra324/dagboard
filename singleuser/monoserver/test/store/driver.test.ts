// The storage driver contract (driver-contract.ts) over each driver in drivers.ts: IndexedDB's,
// which the app uses, the in-memory one, which shows that the contract tests the seam, and a
// folder's, between its syncs.

import { describeStorageDriver } from './driver-contract.ts';
import { DRIVERS } from './drivers.ts';

for (const { name, storage, status } of DRIVERS) {
  describeStorageDriver(name, () => {
    const tab = storage();
    return { driver: tab(), another: tab };
  }, status);
}
