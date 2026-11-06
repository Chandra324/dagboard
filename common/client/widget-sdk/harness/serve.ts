// The harness, which frames a widget package on this machine as the app does:
//   npm run harness --workspace @microquant/widget-sdk -- <package folder> [--port 5180]
// The folder is a built package: widget.json, with the script and stylesheet it names, such as
// examples/text-input/dist/ after npm run build:example. Vite serves the harness's page, which
// frames the package with the app's host (src/host.ts), in the frame's document with the frame's
// CSP, on a page that is cross-origin isolated as the app's is. The page reads the package's files
// again on Reload, so a rebuilt package needs no restart.
import { readFileSync, statSync } from 'node:fs';
import type { ServerResponse } from 'node:http';
import { extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { createServer, type Connect } from 'vite';
import { FRAME_DOCUMENT, FRAME_FILE, FRAME_HEADERS } from '../src/frame-document.ts';

/** The harness's page and its script. */
const ROOT = fileURLToPath(new URL('.', import.meta.url));

/** Where the page reads the package's files. */
const PACKAGE_PATH = '/package/';

/** Cross-origin isolation, on every response, as the single-user app sends it. */
const ISOLATION: Readonly<Record<string, string>> = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
  'Cross-Origin-Resource-Policy': 'same-origin',
};

/** The page's CSP, like the app's: its own files, and Vite's socket. */
const PAGE_POLICY = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'";

const TYPES: Readonly<Record<string, string>> = {
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

export interface Harness {
  url: string;
  close: () => Promise<void>;
}

/** Serves the harness for the package in `folder`, on `port`, or any free one with 0. */
export async function serveHarness(folder: string, port = 5180): Promise<Harness> {
  const files = resolve(folder);
  const send = (res: ServerResponse, status: number, type: string, body: string | Buffer, headers: Record<string, string> = {}) => {
    res.writeHead(status, { ...ISOLATION, 'Content-Type': type, 'Cache-Control': 'no-store', ...headers });
    res.end(body);
  };
  const serve: Connect.NextHandleFunction = (req, res, next) => {
    const path = decodeURIComponent(new URL(req.url ?? '/', 'http://harness').pathname);
    if (path === `/${FRAME_FILE}`) {
      send(res, 200, 'text/html; charset=utf-8', FRAME_DOCUMENT, FRAME_HEADERS);
      return;
    }
    if (path.startsWith(PACKAGE_PATH)) {
      const file = resolve(files, path.slice(PACKAGE_PATH.length));
      const inside = !relative(files, file).startsWith('..') && file.startsWith(files + sep);
      if (!inside || !statSync(file, { throwIfNoEntry: false })?.isFile()) {
        send(res, 404, 'text/plain; charset=utf-8', `No ${path} in ${files}`);
        return;
      }
      send(res, 200, TYPES[extname(file)] ?? 'application/octet-stream', readFileSync(file));
      return;
    }
    for (const [name, value] of Object.entries({ ...ISOLATION, 'Content-Security-Policy': PAGE_POLICY })) {
      res.setHeader(name, value);
    }
    next();
  };
  const server = await createServer({
    root: ROOT,
    configFile: false,
    logLevel: 'warn',
    server: { port, strictPort: port !== 0, host: '127.0.0.1' },
    // The page imports only the workspace's own modules, which need no prebundling
    optimizeDeps: { noDiscovery: true, include: [] },
    plugins: [{ name: 'harness', configureServer: (vite) => void vite.middlewares.use(serve) }],
  });
  await server.listen();
  const address = server.httpServer?.address();
  const url = typeof address === 'object' && address ? `http://127.0.0.1:${address.port}/` : `http://127.0.0.1:${port}/`;
  return { url, close: () => server.close() };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { port: { type: 'string' } } });
  const cwd = process.env.INIT_CWD ?? process.cwd();
  if (positionals.length !== 1) {
    console.error('Usage: npm run harness --workspace @microquant/widget-sdk -- <package folder> [--port 5180]');
    process.exitCode = 1;
  } else {
    const folder = resolve(cwd, positionals[0]!);
    if (!statSync(join(folder, 'widget.json'), { throwIfNoEntry: false })?.isFile()) {
      console.error(`${folder} has no widget.json: give a built package, such as examples/text-input/dist/ after npm run build:example`);
      process.exitCode = 1;
    } else {
      const harness = await serveHarness(folder, values.port === undefined ? undefined : Number(values.port));
      console.log(`The harness frames ${folder} at ${harness.url}`);
    }
  }
}
