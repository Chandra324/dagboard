// Writes dist/sw.js, the Service Worker as one classic script (build/bundle.ts):
//   npm run build --workspace @microquant/release

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, relative } from 'node:path';
import { SERVICE_WORKER, serviceWorkerScript } from './bundle.ts';

mkdirSync(dirname(SERVICE_WORKER), { recursive: true });
writeFileSync(SERVICE_WORKER, serviceWorkerScript());
console.log(`Wrote ${relative(process.cwd(), SERVICE_WORKER)}`);
