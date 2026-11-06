// A Pyodide host in a worker thread under Node, which the caller's window starts for the pool
// (pyodide-monoserver.ts), started from the host's assets as a browser starts it. Every fetch fails, so nothing
// comes from anywhere else, but the bricks' requests get the recorded answers that the worker's
// data names, if any (recorded-http.ts). Pyodide's script and WebAssembly come from the npm
// package, whose copies the assets hold, since Node reads the script as CommonJS only there.
// Nothing sets the zone: the thread keeps the process's.

import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import { parentPort, workerData } from 'node:worker_threads';
import { blockFetch } from '@microquant/bridge-core-pyodide';
import { loadFromAssets, pyodideHost, serveConnections, type Scope } from '@microquant/pyodide-host';
import { loadPyodide } from 'pyodide';
import { RECORDED_HTTP_PY, recordedHttpModule, type RecordedHttp } from './recorded-http.ts';

const core = `${dirname(createRequire(import.meta.url).resolve('pyodide/package.json'))}/`;

const http = (workerData as { http?: RecordedHttp } | undefined)?.http;

blockFetch();
serveConnections(parentPort as unknown as Scope, pyodideHost({
  load: async ({ assets }) => {
    const py = await loadFromAssets(loadPyodide, assets, core);
    if (http) {
      py.registerJsModule('_recorded_http', recordedHttpModule(http));
      py.runPython(RECORDED_HTTP_PY);
    }
    return py;
  },
}));
