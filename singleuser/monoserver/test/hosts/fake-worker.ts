// A fake runtime worker on worker_threads, which Node runs from this file with its types
// stripped, so it imports only what Node resolves: no generated code, whose imports have no
// extension. It serves the worker protocol on the port CONNECT brings, as the Pyodide host does,
// and blocks its thread while a brick runs, as Python does, reading SIGINT from the interrupt
// buffer as Pyodide does. Its library bricks, by `<package>.<module.path>`:
// - fake.ok answers at once, and fake.sleep after 100 ms;
// - fake.wait runs until it is interrupted, fake.lossy until its second interrupt, as if Pyodide
//   lost the first, fake.deaf until its worker is terminated, reading each interrupt without
//   stopping, and fake.hang until its worker is terminated, reading none;
// - fake.crash throws an uncaught error, which stops the worker;
// - fake.trap fails UNAVAILABLE in w1, as the Pyodide host does once Pyodide has failed, and
//   answers in other workers, while fake.traps fails UNAVAILABLE in every worker;
// - fake.fail fails as a brick does, in the FunctionResponse, and fake.missing isn't there;
// - fake.files logs the data files it has, `<path>=<bytes>`, which PutDataFiles gave it, and
//   which it posts `running put <paths> remove <paths>` for, with `-` for none. PutDataFiles
//   removes, then writes in order, and fails INTERNAL at fail.csv.
// Each answer logs `<worker> call <n> <brick>`: the worker's name and how many calls it has answered.
// It posts `running <brick>` to its parent when a brick starts. With `failStart`, Start fails, and
// with `failStart` 'trap', Start fails UNAVAILABLE in w1, as the Pyodide host's does when Pyodide
// fails while starting.
// The analyser's methods answer JSON naming the method, the worker, the file and its size, with
// the steps ReadCode asks for and the ranges ReadSheet does. They post `running code <file>` when
// they start: wait.py runs until it is interrupted, and refused.txt fails with INVALID_ARGUMENT.
// ScanCode answers JSON naming the method, the worker, the files' paths and the modules added.

import { parentPort, workerData } from 'node:worker_threads';
import { BinaryReader, BinaryWriter, WireType } from '@bufbuild/protobuf/wire';
import { Code, CONNECT, RpcError, serve, type Endpoint } from '@microquant/contracts/rpc';
import {
  ANALYZE_CODE, ANALYZE_PROJECT, ANALYZE_SHEET, PUT_DATA_FILES, READ_CODE, READ_SHEET, SCAN_CODE, SHEET_TABLES, SIGINT, START_RUNTIME_WORKER,
  WORKER_COMPUTE, WORKER_COMPUTE_TMP_FN, type CodeFile, type DataFiles, type ScanFiles, type StartRuntimeWorker,
} from '@microquant/contracts/runtime-worker';

const { name, failStart } = workerData as { name: string; failStart?: boolean | 'trap' };
let interrupt: Uint8Array | undefined;
let answered = 0;
// The data files PutDataFiles gave it, by path
const files = new Map<string, Uint8Array>();

// The length-delimited fields of a message, by number
function fields(bytes: Uint8Array): Map<number, Uint8Array> {
  const reader = new BinaryReader(bytes);
  const found = new Map<number, Uint8Array>();
  while (reader.pos < reader.len) {
    const [no, type] = reader.tag();
    if (type === WireType.LengthDelimited) {
      found.set(no, reader.bytes());
    } else {
      reader.skip(type);
    }
  }
  return found;
}

const text = (bytes: Uint8Array | undefined): string => new TextDecoder().decode(bytes);

// A FunctionResponse with one log entry, and the brick's error if it has one
function response(log: string, error?: { code: string; message: string }): Uint8Array {
  const writer = new BinaryWriter();
  writer.tag(2, WireType.LengthDelimited).bytes(new BinaryWriter().tag(3, WireType.LengthDelimited).string(log).finish());
  if (error !== undefined) {
    const value = new BinaryWriter().tag(1, WireType.LengthDelimited).string(error.code).tag(2, WireType.LengthDelimited).string(error.message);
    writer.tag(4, WireType.LengthDelimited).bytes(value.finish());
  }
  return writer.finish();
}

// Blocks the thread for `ms`, or until SIGINT if `interruptible`, as Python's eval loop does,
// after clearing the first `lost` SIGINTs without stopping, as Pyodide can lose one
function block(ms: number, interruptible = true, lost = 0): void {
  const sleeper = new Int32Array(new SharedArrayBuffer(4));
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (interruptible && interrupt !== undefined && Atomics.load(interrupt, 0) === SIGINT) {
      Atomics.store(interrupt, 0, 0);
      if (lost-- <= 0) {
        throw new RpcError(Code.INTERNAL, 'KeyboardInterrupt');
      }
    }
    Atomics.wait(sleeper, 0, 0, 5);
  }
}

function run(brick: string): Uint8Array | Promise<Uint8Array> {
  parentPort!.postMessage(`running ${brick}`);
  switch (brick) {
    case 'fake.sleep':
      block(100);
      break;
    case 'fake.wait':
      block(60_000);
      break;
    case 'fake.lossy':
      block(60_000, true, 1);
      break;
    case 'fake.deaf':
      block(60_000, true, Infinity);
      break;
    case 'fake.hang':
      block(60_000, false);
      break;
    case 'fake.crash':
      setTimeout(() => {
        throw new Error(`${name} crashed`);
      });
      return new Promise(() => {});
    case 'fake.trap':
    case 'fake.traps':
      if (name === 'w1' || brick === 'fake.traps') {
        throw new RpcError(Code.UNAVAILABLE, `Pyodide failed: ${name} trapped`);
      }
      break;
    case 'fake.missing':
      throw new RpcError(Code.NOT_FOUND, `Missing function '${brick}'`);
    case 'fake.files': {
      const held = [...files].sort(([a], [b]) => (a < b ? -1 : 1)).map(([path, bytes]) => `${path}=${bytes.join('')}`);
      return response([`${name} call ${++answered} ${brick}`, ...held].join(' '));
    }
  }
  const log = `${name} call ${++answered} ${brick}`;
  return brick === 'fake.fail' ? response(log, { code: 'ValueError', message: 'bad input' }) : response(log);
}

function read(method: string, { name: file, data, steps, member, ranges }: CodeFile): string {
  parentPort!.postMessage(`running code ${file}`);
  if (file === 'wait.py') {
    block(60_000);
  } else if (file === 'refused.txt') {
    throw new RpcError(Code.INVALID_ARGUMENT, "refused.txt isn't a Jupyter notebook (.ipynb) or a Python module (.py)");
  }
  return JSON.stringify({
    method, worker: name, file, size: data.length, ...(method === READ_CODE ? { steps: steps ?? null } : {}),
    ...(member === undefined ? {} : { member }), ...(method === READ_SHEET ? { ranges: ranges ?? null } : {}),
  });
}

parentPort!.addEventListener('message', (event) => {
  const { data, ports } = event as MessageEvent;
  if (data !== CONNECT || ports.length !== 1) {
    return;
  }
  serve(ports[0] as unknown as Endpoint, {
    unary: async (method, body) => {
      const bytes = body as Uint8Array;
      switch (method) {
        case START_RUNTIME_WORKER:
          if (failStart === 'trap' && name === 'w1') {
            throw new RpcError(Code.UNAVAILABLE, `Pyodide failed while starting: ${name} trapped`);
          }
          if (failStart === true) {
            throw new RpcError(Code.INTERNAL, 'could not load the runtime');
          }
          interrupt = (body as StartRuntimeWorker).interrupt;
          return {};
        case WORKER_COMPUTE:
          // ComputeWorkerRequest.request.function_id
          return run(text(fields(fields(bytes).get(1) ?? new Uint8Array()).get(1)));
        case WORKER_COMPUTE_TMP_FN:
          // ComputeTmpFnRequest.function_name
          return run(text(fields(bytes).get(3)));
        case ANALYZE_CODE:
        case READ_CODE:
        case ANALYZE_PROJECT:
        case ANALYZE_SHEET:
        case READ_SHEET:
        case SHEET_TABLES:
          return read(method, body as CodeFile);
        case PUT_DATA_FILES: {
          const { files: given, remove = [] } = body as DataFiles;
          const paths = (list: string[]): string => list.join(' ') || '-';
          parentPort!.postMessage(`running put ${paths(given.map(({ path }) => path))} remove ${paths(remove)}`);
          remove.forEach((path) => files.delete(path));
          for (const { path, data } of given) {
            if (path === 'fail.csv') {
              throw new RpcError(Code.INTERNAL, 'could not write a data file: fail.csv');
            }
            files.set(path, data);
          }
          return {};
        }
        case SCAN_CODE: {
          const { files: scanned, modules } = body as ScanFiles;
          return JSON.stringify({ method, worker: name, files: scanned.map(({ path }) => path), modules: modules ?? null });
        }
        default:
          // ExtractTmpFnMetadata answers an empty FunctionMetadata, and ValidateSyntax google.protobuf.Empty
          return new Uint8Array();
      }
    },
    stream: (method) => {
      throw new RpcError(Code.UNIMPLEMENTED, `${method} is not served`);
    },
  });
});
