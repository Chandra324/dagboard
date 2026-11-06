import Dexie, { type Table } from 'dexie';

import type { FixtureEntry } from './input-fixture-db.types.ts';

class FixtureDB extends Dexie {
  fixtures!: Table<FixtureEntry, [string, string]>;
  // primary key is [functionId, hash]

  constructor() {
    super('fnInputFixtureCacheDb');
    this.version(1).stores({
      // compound primary key, plus an index on timestamp to allow stale cleanup
      fixtures: '[functionId+hash], timestamp',
    });
  }
}

export const db = new FixtureDB();
