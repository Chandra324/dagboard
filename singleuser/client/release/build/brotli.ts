// Writes a .br beside each file of a folder that Brotli makes smaller, for a host to
// serve with Content-Encoding: br. Each file is compressed on a thread of its own, as many at
// once as there are cores.

import { availableParallelism } from 'node:os';
import { readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Worker } from 'node:worker_threads';
import { listFiles } from './release.ts';

export interface CompressOptions {
  /** Brotli's quality, from 0 to 11. Default: 11, the smallest files. */
  quality?: number;
  /** How many files are compressed at once. Default: one per core. */
  threads?: number;
}

/** A file of the folder, and the size of its .br, or null when Brotli doesn't make it smaller. */
export interface Compressed {
  path: string;
  size: number;
  brotli: number | null;
}

// A thread that compresses the files it's sent, one at a time
const THREAD = `
const { parentPort } = require('node:worker_threads');
const { brotliCompressSync, constants } = require('node:zlib');
parentPort.on('message', ({ body, quality }) => {
  parentPort.postMessage(brotliCompressSync(body, {
    params: { [constants.BROTLI_PARAM_QUALITY]: quality, [constants.BROTLI_PARAM_SIZE_HINT]: body.length },
  }));
});
`;

/**
 * Compresses every file in `dir` but the .br files, writing `<file>.br` where it's smaller and
 * removing one left from before where it isn't. Gives the files, sorted by path.
 */
export async function compressFolder(dir: string, { quality = 11, threads = availableParallelism() }: CompressOptions = {}): Promise<Compressed[]> {
  if (!Number.isInteger(quality) || quality < 0 || quality > 11) {
    throw new Error(`Brotli's quality is from 0 to 11, not ${quality}`);
  }
  const paths = (await listFiles(dir)).filter((path) => !path.endsWith('.br'));
  const results: Compressed[] = [];
  let next = 0;
  const run = async (): Promise<void> => {
    const thread = new Worker(THREAD, { eval: true });
    try {
      while (next < paths.length) {
        const path = paths[next++];
        const body = await readFile(join(dir, path));
        const compressed = await compress(thread, body, quality);
        const smaller = compressed.length < body.length;
        if (smaller) {
          await writeFile(join(dir, `${path}.br`), compressed);
        } else {
          await rm(join(dir, `${path}.br`), { force: true });
        }
        results.push({ path, size: body.length, brotli: smaller ? compressed.length : null });
      }
    } finally {
      await thread.terminate();
    }
  };
  await Promise.all(Array.from({ length: Math.min(Math.max(1, threads), paths.length) }, run));
  return results.sort((a, b) => (a.path < b.path ? -1 : 1));
}

function compress(thread: Worker, body: Uint8Array, quality: number): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const done = (): void => {
      thread.off('message', onMessage);
      thread.off('error', onError);
    };
    const onMessage = (compressed: Uint8Array): void => {
      done();
      resolve(compressed);
    };
    const onError = (error: Error): void => {
      done();
      reject(error);
    };
    thread.on('message', onMessage);
    thread.on('error', onError);
    thread.postMessage({ body, quality });
  });
}
