// The server's bundle, dist/server.mjs, which Node runs with nothing else: the server and the
// contracts it reads, the AI files among them, in one file. It's the npm package's command, so it
// starts with a shebang, and Claude Desktop's extension carries it too (build/mcpb.ts).
import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    ssr: 'src/main.ts',
    outDir: 'dist',
    target: 'node20',
    minify: false,
    rolldownOptions: { output: { entryFileNames: 'server.mjs', banner: '#!/usr/bin/env node' } },
  },
  ssr: { noExternal: true, target: 'node' },
});
