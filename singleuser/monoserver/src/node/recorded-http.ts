// Recorded HTTP answers for the bricks that call web APIs, on Pyodide in Node: urllib3,
// which requests sends through, can't reach the network there without JSPI, and the samples'
// snapshots must not change with the APIs' data. recorded_http.py answers each request a brick
// sends from these answers; with a log, a request that has none is sent once, by curl, which
// keeps to the environment's proxy, and every answer given is logged for the caller to keep.

import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** Where a Pyodide host under Node finds its recorded answers, and whether it records. */
export interface RecordedHttp {
  /** A folder of JSON files, each a map of "METHOD url" to its RecordedAnswer, as samples' answers/ holds. */
  answers: string;
  /** When given, a request with no answer is sent, and each answer given is appended here, as a JSON line { key, answer }. */
  log?: string;
}

/** An answer as it was recorded: its status, the headers a browser reads (its type and cross-origin reads), and its body. */
export interface RecordedAnswer {
  status: number;
  headers: Record<string, string>;
  /** The body as text, or as Base64 when `base64` is true, for one that isn't UTF-8. */
  body: string;
  base64?: boolean;
}

/** The origin a recording asks from, so the host's cross-origin answer is recorded with it. */
export const RECORDING_ORIGIN = 'https://recording.example';

// The headers an answer keeps: what a browser needs to read it across origins
const KEPT = ['content-type', 'access-control-allow-origin'];

/** The key of a request: its method and its URL, without a default port, as urllib3 adds one. */
export const answerKey = (method: string, url: string): string => `${method.toUpperCase()} ${new URL(url).href}`;

/** Every answer in `folder`'s JSON files, by key. */
export function readAnswers(folder: string): Map<string, RecordedAnswer> {
  const answers = new Map<string, RecordedAnswer>();
  if (!existsSync(folder)) {
    return answers;
  }
  for (const name of readdirSync(folder).filter((file) => file.endsWith('.json')).sort()) {
    for (const [key, answer] of Object.entries(JSON.parse(readFileSync(join(folder, name), 'utf8')) as Record<string, RecordedAnswer>)) {
      answers.set(key, answer);
    }
  }
  return answers;
}

// Sends a GET with curl and records its answer
function send(method: string, url: string, headers: Record<string, string>): RecordedAnswer {
  if (method.toUpperCase() !== 'GET') {
    throw new Error(`Only a GET is recorded, not ${method} ${url}`);
  }
  const dir = mkdtempSync(join(tmpdir(), 'recorded-http-'));
  try {
    const sent = Object.entries(headers).filter(([name]) => !['host', 'origin', 'accept-encoding', 'connection'].includes(name.toLowerCase()));
    execFileSync('curl', [
      '--silent', '--show-error', '--max-time', '120', '--compressed', '--dump-header', join(dir, 'head'), '--output', join(dir, 'body'),
      '--header', `Origin: ${RECORDING_ORIGIN}`, ...sent.flatMap(([name, value]) => ['--header', `${name}: ${value}`]), url,
    ], { stdio: ['ignore', 'ignore', 'pipe'] });
    // The last block of headers, after any interim answer
    const lines = readFileSync(join(dir, 'head'), 'latin1').trim().split(/\r?\n\r?\n/).pop()!.split(/\r?\n/);
    const status = Number(/^HTTP\/\S+ (\d{3})/.exec(lines[0]!)?.[1]);
    const kept: Record<string, string> = {};
    for (const line of lines.slice(1)) {
      const at = line.indexOf(':');
      const name = line.slice(0, at).trim().toLowerCase();
      if (KEPT.includes(name)) {
        kept[name] = line.slice(at + 1).trim();
      }
    }
    const bytes = readFileSync(join(dir, 'body'));
    try {
      return { status, headers: kept, body: new TextDecoder('utf-8', { fatal: true }).decode(bytes) };
    } catch {
      return { status, headers: kept, body: bytes.toString('base64'), base64: true };
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** The module recorded_http.py imports, as _recorded_http: each request's answer as JSON, or undefined when it has none. */
export function recordedHttpModule(http: RecordedHttp): { answer: (method: string, url: string, headers: string) => string | undefined } {
  const answers = readAnswers(http.answers);
  return {
    answer: (method, url, headers) => {
      const key = answerKey(method, url);
      let found = answers.get(key);
      if (found === undefined && http.log) {
        found = send(method, url, JSON.parse(headers) as Record<string, string>);
        answers.set(key, found);
      }
      if (found !== undefined && http.log) {
        appendFileSync(http.log, `${JSON.stringify({ key, answer: found })}\n`);
      }
      return found === undefined ? undefined : JSON.stringify(found);
    },
  };
}

/** recorded_http.py, which answers bricks' requests from the _recorded_http module. */
export const RECORDED_HTTP_PY = readFileSync(new URL('./recorded_http.py', import.meta.url), 'utf8');
