// The samples' snapshots on Pyodide in Node: each sample's dagboard computed on the
// monoserver's Pyodide harness (@microquant/monoserver/node), as the app's first run computes it,
// must give its committed snapshot to the byte. npm run record writes them instead (RECORD=1), and
// each sample's .dgb file again as the app writes it.
// One Pyodide host runs every brick, in order. Bricks that call web APIs get the answers recorded
// in the library's answers/; when recording, a request with no answer is sent, and
// each sample's file keeps the answers its bricks were given.

import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { IDBFactory } from 'fake-indexeddb';
import type { JsonValue } from '@bufbuild/protobuf';
import { pyodideMonoserver, type PyodideMonoserver, type RecordedAnswer } from '@microquant/monoserver/node';
import { ObjectStore } from '@microquant/monoserver/store';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SAMPLES } from '../../src/index.ts';
import { answersFile, answersFolder, dagboardFile, dagboardText, readDagboard, snapshotFile } from '../../src/pack.ts';
import { recordSnapshot } from '../../src/record.ts';

const RECORD = process.env.RECORD === '1';

let monoserver: PyodideMonoserver;
let store: ObjectStore;
const logs = mkdtempSync(join(tmpdir(), 'sample-answers-'));
const log = join(logs, 'answers.jsonl');

beforeAll(async () => {
  store = new ObjectStore({ indexedDB: new IDBFactory(), persist: async () => true });
  monoserver = await pyodideMonoserver({ store }, [], { answers: answersFolder(), ...(RECORD && { log }) });
});

afterAll(() => {
  monoserver?.close();
  store?.close();
  rmSync(logs, { recursive: true, force: true });
});

// The answers logged since the log was emptied, by key, in key order
function logged(): Record<string, RecordedAnswer> {
  const lines = readFileSync(log, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line) as { key: string; answer: RecordedAnswer });
  return Object.fromEntries(lines.map(({ key, answer }) => [key, answer] as const).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

// The first line where the two texts differ, or undefined when they're the same
function firstDifference(recorded: string, committed: string): string | undefined {
  if (recorded === committed) {
    return undefined;
  }
  const a = recorded.split('\n');
  const b = committed.split('\n');
  const line = a.findIndex((text, i) => text !== b[i]);
  const at = line === -1 ? a.length : line;
  return `line ${at + 1} is ${JSON.stringify(a[at] ?? '(the end)')}, and the committed file has ${JSON.stringify(b[at] ?? '(the end)')}`;
}

describe(RECORD ? 'record the samples\' snapshots' : "the samples' snapshots", () => {
  for (const sample of SAMPLES) {
    it(sample.id, async () => {
      if (RECORD) {
        writeFileSync(log, '');
      }
      const dagboard = readDagboard(sample);
      const recorded = new TextDecoder().decode(await recordSnapshot(monoserver.client, dagboard as JsonValue));
      if (RECORD) {
        writeFileSync(dagboardFile(sample), dagboardText(sample, dagboard));
        writeFileSync(snapshotFile(sample), recorded);
        const answers = logged();
        if (Object.keys(answers).length > 0) {
          mkdirSync(answersFolder(), { recursive: true });
          writeFileSync(answersFile(sample), `${JSON.stringify(answers, null, 2)}\n`);
        } else {
          rmSync(answersFile(sample), { force: true });
        }
        return;
      }
      const difference = firstDifference(recorded, readFileSync(snapshotFile(sample), 'utf8'));
      expect(difference, `${snapshotFile(sample)} differs from this run: run npm run record --workspace @microquant/samples, and check the change`)
        .toBeUndefined();
    });
  }
});
