// The host in a worker thread under Node, started from the assets that build/assets.ts writes, as
// a browser starts it (src/worker.ts): the standard library, Pyodide's packages, bridge-core, the
// host's module and the libraries load from that folder and its lock only. Every fetch fails, so
// nothing comes from anywhere else. Pyodide's script and WebAssembly come from the npm package,
// whose copies the assets hold, since Node reads the script as CommonJS only there. Nothing sets
// the zone: the thread keeps the process's.

import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import { parentPort } from 'node:worker_threads';
import { blockFetch } from '@microquant/bridge-core-pyodide';
import { loadPyodide } from 'pyodide';
import { loadFromAssets } from '../../src/assets.ts';
import { pyodideHost, serveConnections, type Scope } from '../../src/host.ts';

const core = `${dirname(createRequire(import.meta.url).resolve('pyodide/package.json'))}/`;

blockFetch();
serveConnections(parentPort as unknown as Scope, pyodideHost({ load: ({ assets }) => loadFromAssets(loadPyodide, assets, core) }));
