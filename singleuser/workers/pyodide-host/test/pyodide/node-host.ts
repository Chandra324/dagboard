// The host in a worker thread under Node, as the browser runs it in a Web Worker, which Node
// runs from this file with its types stripped. Pyodide comes from the npm package and
// bridge-core's packages from bridge-core-pyodide's folder (common/workers/pyodide/.pyodide/). bridge_core, the
// *_pb2 modules, the host's module and bridge-core's fixture library are mounted from this
// machine, where a browser gets them as wheels. It loads urllib3 too, for a brick that
// imports it at run time: the host would load the optional packages that urllib3's modules import
// for a brick whose code imports it, which the folder lacks. With an environment.json's text as its
// workerData's environment, its module keeps the managed Python environment, as the
// assets' wheel makes it, on Pyodide's whole lock; without, nothing bounds what a brick imports.
// Nothing sets the zone: the thread keeps the process's.

import { fileURLToPath } from 'node:url';
import { parentPort, workerData } from 'node:worker_threads';
import { BRIDGE_CORE_PACKAGES, BRIDGE_CORE_PATH, COMMON, PACKAGE_DIR } from '@microquant/bridge-core-pyodide';
import { loadPyodide } from 'pyodide';
import { pyodideHost, serveConnections, type Scope } from '../../src/host.ts';

const HOST = fileURLToPath(new URL('../../py', import.meta.url));
const LIBRARY = `${COMMON}/workers/py/tests/library`;

serveConnections(parentPort as unknown as Scope, pyodideHost({
  load: async () => {
    const py = await loadPyodide({ packageBaseUrl: PACKAGE_DIR, env: { PYTHONDONTWRITEBYTECODE: '1' }, stdout: () => {}, stderr: () => {} });
    await py.loadPackage([...BRIDGE_CORE_PACKAGES, 'urllib3'], { messageCallback: () => {} });
    for (const dir of [COMMON, HOST]) {
      py.FS.mkdirTree(dir);
      py.mountNodeFS(dir, dir);
    }
    py.runPython(`import sys; sys.path[:0] = ${JSON.stringify([...BRIDGE_CORE_PATH, HOST, LIBRARY])}`);
    const environment = (workerData as { environment?: string } | null)?.environment;
    if (environment !== undefined) {
      (py.pyimport('pyodide_host') as unknown as { use_environment(text: string): void }).use_environment(environment);
    }
    return py;
  },
}));
