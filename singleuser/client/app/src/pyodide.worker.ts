// A Pyodide host's module worker: workers.ts starts one each time the monoserver's
// pool asks for one, and Vite bundles this file with Pyodide's loader. Start gives it the assets
// to load Pyodide from.
import '@microquant/pyodide-host/worker';
