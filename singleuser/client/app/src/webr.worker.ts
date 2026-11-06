// A webR host's module worker: workers.ts starts one each time the monoserver's R pool
// asks for one, which is when the first R brick runs, and Vite bundles this file with webR's
// host. Start gives it the assets to start webR from.
import '@microquant/webr-host/worker';
