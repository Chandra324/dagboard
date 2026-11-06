// What the app's build and tests resolve differently from npm: `@iconify/react` is the
// app's offline module, so ui-kit's icons draw from the app's own files, and the bundle has no
// Iconify API code. Only the bare name is aliased, so that module still imports
// `@iconify/react/offline`.
import { fileURLToPath } from 'node:url';
import type { Alias } from 'vite';

export const ALIASES: Alias[] = [
  { find: /^@iconify\/react$/, replacement: fileURLToPath(new URL('../src/icons/iconify.tsx', import.meta.url)) },
];
