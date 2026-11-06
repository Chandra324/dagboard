// A git server on the device for the browser tests: git's own `git http-backend`, as CGI
// behind Node's HTTP server on 127.0.0.1, as a web server in front of it serves it, with CORS for
// the app's origin alone, and a token as basic auth's password. Its bare repos are in a temporary
// folder, and it records each request it answers, so a test sees what reached it. Only the
// monoserver's worker may call it: the page's own CSP names no such server. It answers with what
// the CGI wrote, as a web server does, when the CGI refuses a request before reading its body, and
// it closes once the answers under way are done, so a push at the test's end doesn't fail it.
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

// git with no user or system config, so the runner's own, signing and all, stays out of its repos
const GIT_ENV = { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' };

function git(args: string[]): string {
  const run = spawnSync('git', args, { env: GIT_ENV, encoding: 'utf8' });
  if (run.status !== 0) {
    throw new Error(`git ${args.join(' ')}: ${run.stderr}`);
  }
  return run.stdout;
}

/** A git server on 127.0.0.1, which only `appOrigin` may call across origins. */
export class LocalGitServer {
  /** Its origin, such as http://127.0.0.1:41234. */
  origin = '';
  /** The token it asks for, or none. */
  token?: string;
  /** Each request it answered, as `<method> <path>`, preflights too. */
  readonly requests: string[] = [];
  private readonly root = mkdtempSync(join(tmpdir(), 'git-server-'));
  private readonly server: Server;
  private readonly appOrigin: string;
  // The answers under way, which close() waits for before it removes the repos
  private readonly answering = new Set<Promise<void>>();
  private closed = false;

  private constructor(appOrigin: string, token?: string) {
    this.appOrigin = appOrigin;
    this.token = token;
    this.server = createServer((request, response) => {
      // Closing cuts the requests still arriving, which is no failure of the test's
      const answer = this.answer(request, response)
        .catch((error: unknown) => {
          if (!this.closed) throw error;
        })
        .finally(() => this.answering.delete(answer));
      this.answering.add(answer);
    });
  }

  /** Starts one, on a port of its own. */
  static async start(appOrigin: string, token?: string): Promise<LocalGitServer> {
    const server = new LocalGitServer(appOrigin, token);
    await new Promise<void>((listening) => server.server.listen(0, '127.0.0.1', listening));
    server.origin = `http://127.0.0.1:${(server.server.address() as AddressInfo).port}`;
    return server;
  }

  /** A new, empty bare repo at `path`, such as `ada/dagboards.git`, whose first push makes `main`, and its URL. */
  repo(path: string): string {
    const dir = join(this.root, path);
    mkdirSync(dir, { recursive: true });
    git(['init', '--quiet', '--bare', '--initial-branch=main', dir]);
    git(['--git-dir', dir, 'config', 'http.receivepack', 'true']);
    return `${this.origin}/${path}`;
  }

  /** Commits `files` on the repo's branch, as a clone of it pushes them, and answers the commit. */
  commit(path: string, files: Record<string, string>, message: string, branch = 'main'): string {
    const work = mkdtempSync(join(tmpdir(), 'git-work-'));
    try {
      git(['clone', '--quiet', join(this.root, path), work]);
      git(['-C', work, 'checkout', '--quiet', '-B', branch]);
      for (const [name, text] of Object.entries(files)) {
        mkdirSync(dirname(join(work, name)), { recursive: true });
        writeFileSync(join(work, name), text);
      }
      git(['-C', work, 'add', '--all']);
      git(['-C', work, '-c', 'user.name=Ada', '-c', 'user.email=ada@example.com', 'commit', '--quiet', '-m', message]);
      git(['-C', work, 'push', '--quiet', 'origin', branch]);
      return git(['-C', work, 'rev-parse', 'HEAD']).trim();
    } finally {
      rmSync(work, { recursive: true, force: true });
    }
  }

  /** The files on the repo's branch, sorted. */
  paths(path: string, branch = 'main'): string[] {
    return git(['--git-dir', join(this.root, path), 'ls-tree', '-r', '--name-only', branch]).split('\n').filter(Boolean).sort();
  }

  /** The branch's commits' subjects, newest first, or none before the first push. */
  log(path: string, branch = 'main'): string[] {
    const run = spawnSync('git', ['--git-dir', join(this.root, path), 'log', '--format=%s', branch], { env: GIT_ENV, encoding: 'utf8' });
    return run.status === 0 ? run.stdout.split('\n').filter(Boolean) : [];
  }

  /** Stops it, once the answers under way are done, and removes its repos. */
  async close(): Promise<void> {
    this.closed = true;
    this.server.closeAllConnections();
    await new Promise((closed) => this.server.close(closed));
    await Promise.allSettled([...this.answering]);
    rmSync(this.root, { recursive: true, force: true });
  }

  private async answer(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const url = new URL(request.url ?? '/', this.origin);
    this.requests.push(`${request.method} ${url.pathname}${url.search}`);
    // CORS for the app's origin alone, as the server's own setting gives it
    if (request.headers.origin === this.appOrigin) {
      response.setHeader('Access-Control-Allow-Origin', this.appOrigin);
      response.setHeader('Vary', 'Origin');
    }
    if (request.method === 'OPTIONS') {
      response.writeHead(204, {
        'Access-Control-Allow-Methods': 'GET, POST',
        'Access-Control-Allow-Headers': 'Authorization, Content-Type, Accept, Git-Protocol',
        'Access-Control-Max-Age': '600',
      }).end();
      return;
    }
    const sent: Buffer[] = [];
    for await (const chunk of request) sent.push(chunk as Buffer);
    if (this.closed) {
      response.writeHead(503, { 'Content-Type': 'text/plain' }).end('Closed');
      return;
    }
    if (this.token !== undefined && password(request) !== this.token) {
      response.writeHead(401, { 'Content-Type': 'text/plain' }).end('Unauthorized');
      return;
    }
    const cgi = spawn('git', ['http-backend'], {
      env: {
        ...GIT_ENV,
        GIT_PROJECT_ROOT: this.root,
        GIT_HTTP_EXPORT_ALL: '1',
        REQUEST_METHOD: request.method ?? 'GET',
        PATH_INFO: decodeURIComponent(url.pathname),
        QUERY_STRING: url.search.slice(1),
        CONTENT_TYPE: request.headers['content-type'] ?? '',
        CONTENT_LENGTH: String(Buffer.concat(sent).length),
        ...(request.headers['git-protocol'] !== undefined && { GIT_PROTOCOL: String(request.headers['git-protocol']) }),
      },
    });
    const out: Buffer[] = [];
    cgi.stdout.on('data', (chunk: Buffer) => out.push(chunk));
    // http-backend refuses a request, a repo that isn't there say, without reading its body, so the
    // rest of it meets a closed pipe (EPIPE): its answer is what it wrote
    cgi.stdin.on('error', () => {});
    cgi.stdin.end(Buffer.concat(sent));
    await new Promise((exited) => cgi.on('close', exited));
    // CGI's answer: its headers, a blank line, then the body
    const answer = Buffer.concat(out);
    const end = answer.indexOf('\r\n\r\n');
    const headers = answer.subarray(0, end).toString().split('\r\n');
    let status = 200;
    for (const line of headers) {
      const [name, ...value] = line.split(':');
      if (name?.toLowerCase() === 'status') {
        status = Number.parseInt(value.join(':').trim(), 10);
      } else if (name !== undefined && name !== '') {
        response.setHeader(name, value.join(':').trim());
      }
    }
    response.writeHead(status).end(answer.subarray(end + 4));
  }
}

// Basic auth's password, which the app sends its token as
function password(request: IncomingMessage): string | undefined {
  const auth = request.headers.authorization ?? '';
  return auth.startsWith('Basic ') ? Buffer.from(auth.slice('Basic '.length), 'base64').toString().split(':').slice(1).join(':') : undefined;
}
