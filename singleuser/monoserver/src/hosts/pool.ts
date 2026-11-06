// The pool: a RuntimeHost over runtime workers, such as Pyodide hosts the window
// starts (@microquant/contracts/runtime-worker). Each worker runs one brick at a time. The pool
// starts one when a brick waits and every worker is busy, up to its limit, and gives a brick an
// idle worker that already imported its module or code first, so the brick's packages are loaded.
// Bricks wait in the order they came, so with one worker they run in that order every time.
//
// A cancel or a timeout aborts the call's signal: the call rejects at once with the signal's
// reason, and the pool writes SIGINT to the worker's interrupt buffer, for the brick to stop, and
// again every 100 ms, since Pyodide can lose one. A worker in another agent cluster, such
// as the app's Pyodide hosts in their opaque-origin frame, can't share a buffer with the
// pool, which then calls Interrupt on its port instead, as often, for what relays the port to
// write SIGINT to a buffer of its own. A worker whose call ends within the grace is kept, since a
// new one takes seconds to start, and otherwise, or without a buffer, is terminated, as for code
// in C or a blocking request, which ignore the interrupt. Until then, the next brick waits for that
// worker rather than start another where the limit has room, as in WebKit, which says any machine
// with fewer than 8 cores has 4. A worker that
// stops by itself fails its call and is replaced when a brick next needs one. A brick's own error
// is a FunctionResponse like any other and keeps its worker. A worker whose runtime failed, which
// answers UNAVAILABLE, as the Pyodide host does after a WebAssembly trap in WebKit, is
// terminated, and its call runs once more, first, in another. So does a call whose worker's Start
// fails, as Pyodide's start can in WebKit, rather than the worker stopping.
//
// describe() says what each worker is doing and how long the calls have waited, for a test to say
// where a brick stalled.
//
// With seats (seats.ts), the pools of every tab of the app share a budget of workers, so many tabs
// opened together don't start more workers than the device runs: each worker holds a seat
// while it runs. A pool with no worker waits for a seat, and one with workers starts another only on
// a seat that's free. An idle worker gives up its seat, and stops, once it has been idle for
// `yieldMilliseconds` while a pool waits for a seat, so every tab gets a worker in turn. A brick's
// call says while it waits for a worker, a seat or a new worker's start (`waiting`), for the
// engine's timeout not to count the wait, so a brick that waits for another tab's seat, or for
// Pyodide to start while many tabs load, doesn't time out before it runs.
//
// The runtime's assets can change, as when a workspace runs another release of the managed Python
// environment: setAssets() has new workers start from the new assets, terminates the idle
// workers of the old ones, and each busy one once its call ends, so no call starts on the old ones.
//
// A brick's data files go to its worker before it runs, with PutDataFiles: those the worker lacks,
// or has other bytes of, by their digest, and the worker removes those the brick doesn't name, so
// a brick sees the files it names and no others, such as a draft's. A git library's pool
// gives each worker its library's files with Start, for its bricks to import.
//
// Outside RuntimeHost, since only Python has an analyser, the pool also reads code to import with
// the worker's AnalyzeCode and ReadCode, a project's zip with its AnalyzeProject,
// an Excel workbook to convert with its AnalyzeSheet, ReadSheet and SheetTables,
// and scans code from outside the workspace with its ScanCode. Each takes a worker
// as a brick does, and prefers one that read or scanned a file before, which has the analyser or
// the scan imported.

import { fromBinary, toBinary } from '@bufbuild/protobuf';
import { Client, Code, RpcError } from '@microquant/contracts/rpc';
import {
  ANALYZE_CODE, ANALYZE_PROJECT, ANALYZE_SHEET, INTERRUPT_RUNTIME_WORKER, PUT_DATA_FILES, READ_CODE, READ_SHEET, SCAN_CODE,
  SHEET_TABLES, SIGINT, START_RUNTIME_WORKER, WORKER_COMPUTE, WORKER_COMPUTE_TMP_FN, WORKER_EXTRACT_TMP_FN_METADATA,
  WORKER_VALIDATE_SYNTAX, type CodeFile, type PackageFile, type RuntimeWorker, type ScanFiles, type StartRuntimeWorker,
} from '@microquant/contracts/runtime-worker';
import {
  ComputeTmpFnRequestSchema, ComputeWorkerRequestSchema, ExtractTmpFnMetadataRequestSchema, FunctionMetadataSchema, FunctionResponseSchema,
  type ComputeTmpFnRequest, type ComputeWorkerRequest, type ExtractTmpFnMetadataRequest, type FunctionMetadata, type FunctionResponse,
} from '@microquant/contracts/shared/faasd';
import { PYPROJECT, readPyproject } from '@microquant/contracts/repo-layout';
import type { BrickFile, RuntimeHost } from './host.ts';
import type { Seat, WorkerSeats } from './seats.ts';

// What a call to the analyser or the scan imports, so the next one prefers its worker
const ANALYSER = 'module bridge_core.analysis';
const SCANNER = 'module bridge_core.scan';

/** How long a cancelled brick has to end after SIGINT before its worker is terminated. */
export const DEFAULT_GRACE_MILLISECONDS = 1_000;

/** How often SIGINT is written again while a cancelled brick runs on, since Pyodide can lose one. */
export const RESEND_MILLISECONDS = 100;

/** How long a worker is idle before it gives up its seat to a pool that waits for one. */
const DEFAULT_YIELD_MILLISECONDS = 5_000;

/** How often a pool with idle workers checks whether a pool waits for a seat. */
const SEAT_CHECK_MILLISECONDS = 1_000;

/**
 * The most workers for a device with `cores` logical cores: one less than the cores, which leaves
 * one to the page, at most 3, which fit 1.5 GB at about 401 MiB each, and at least 1.
 */
export const defaultWorkerLimit = (cores: number = globalThis.navigator?.hardwareConcurrency ?? 1): number =>
  Math.max(1, Math.min(cores - 1, 3));

export interface WorkerPoolOptions {
  /** Starts a worker of the runtime, such as RuntimeSpawner's spawn, for the runtime's assets at the URL it gets. */
  spawn: (assets: string) => RuntimeWorker;
  /** The URL of the runtime's assets, ending in `/`, which each worker gets with Start, until setAssets(). */
  assets: string;
  /** Default: defaultWorkerLimit(). */
  workerLimit?: number;
  /** Default: DEFAULT_GRACE_MILLISECONDS. */
  graceMilliseconds?: number;
  /**
   * How a cancelled brick is interrupted: `true` with a buffer each worker gets with Start, `'call'`
   * with the Interrupt call, for workers that can't share a buffer with the pool, and `false` not
   * at all, by terminating its worker. Default: a buffer where SharedArrayBuffer exists, as on a
   * cross-origin isolated page.
   */
  interrupts?: boolean | 'call';
  /**
   * The files of a brick library that each worker puts on its import path with Start, such as a
   * git library's at a commit, with its pyproject.toml, whose [tool.bricks] packages are
   * the optional packages its bricks may import. Default: none.
   */
  packages?: readonly PackageFile[];
  /**
   * Fetches ahead the packages a library declares, the runtime's library by its name or those
   * given (@microquant/pyodide-host/environment). Default: none, so nothing is fetched ahead.
   */
  prefetch?: (declared: { library: string } | { packages: readonly string[] }) => void;
  /** The seats its workers share with other pools, in this tab and others. Default: none, so it runs up to its limit. */
  seats?: WorkerSeats;
  /** How long a worker is idle before it gives up its seat to a pool that waits for one. Default: DEFAULT_YIELD_MILLISECONDS. */
  yieldMilliseconds?: number;
}

// A call waiting for a worker or running in one. Its promise settles once: at once on abort.
interface Call {
  method: string;
  // A brick's request in binary protobuf, a CodeFile, or ScanFiles
  body: Uint8Array | CodeFile | ScanFiles;
  // What the brick imports: its module or its code
  imports: string;
  // The data files a brick reads, or none for a call that isn't a brick's, which leaves the worker's
  files?: readonly BrickFile[];
  signal: AbortSignal;
  // When it came
  since: number;
  // Whether it runs again, after its worker's runtime failed
  again?: boolean;
  // Told when it starts to wait for a worker, and when it has one that has started, for the engine's timeout not to count the wait
  waiting?: (waits: boolean) => void;
  // Whether it was told it waits
  waits?: boolean;
  resolve(answer: unknown): void;
  reject(reason: unknown): void;
}

// A worker and what the pool knows of it
interface Slot {
  worker: RuntimeWorker;
  // The assets it started from
  assets: string;
  client: Client;
  // Its interrupt buffer, or the Interrupt call's
  interrupt?: Uint8Array | 'call';
  // The seat it holds, with seats
  seat?: Seat;
  // Settles when Start answers
  started: Promise<unknown>;
  // Whether Start has answered
  ready?: boolean;
  // Why the worker stopped, by itself or terminated, once it has
  stopped?: RpcError;
  // Called when it stops, by the calls in it
  onStop: Set<(reason: RpcError) => void>;
  imported: Set<string>;
  // The digest of each data file it has, by path, or '' for a file it may have, after a failed PutDataFiles
  files: Map<string, string>;
  busy: boolean;
  // Whether its brick was cancelled and hasn't ended yet, so it may soon take the next
  interrupting: boolean;
  // What it's doing, and since when, which describe() says
  doing: string;
  since: number;
}

export class WorkerPool implements RuntimeHost {
  readonly workerLimit: number;
  private readonly options: WorkerPoolOptions;
  private readonly grace: number;
  private readonly interrupts: boolean | 'call';
  // In the order they started, which is the order idle ones are picked in
  private readonly slots: Slot[] = [];
  private readonly waiting: Call[] = [];
  private assets: string;
  // The request for a seat for a new worker, while one is out
  private seating?: AbortController;
  // The check whether its idle workers should give up their seats, while it has workers
  private seatCheck?: ReturnType<typeof setInterval>;
  private closed = false;

  constructor(options: WorkerPoolOptions) {
    this.options = options;
    this.assets = options.assets;
    this.workerLimit = Math.max(1, options.workerLimit ?? defaultWorkerLimit());
    this.grace = options.graceMilliseconds ?? DEFAULT_GRACE_MILLISECONDS;
    this.interrupts = options.interrupts ?? typeof SharedArrayBuffer === 'function';
  }

  /** The URL of the assets new workers start from. */
  get runningAssets(): string {
    return this.assets;
  }

  /**
   * Has new workers start from the assets at `assets`, ending in `/`, and terminates the workers of
   * any other: the idle ones now, and each busy one once its call ends.
   */
  setAssets(assets: string): void {
    if (assets === this.assets) {
      return;
    }
    this.assets = assets;
    const reason = new RpcError(Code.CANCELLED, 'the runtime moved to other assets');
    this.slots.filter((slot) => !slot.busy && slot.assets !== assets).forEach((slot) => this.stop(slot, reason));
  }

  /**
   * Fetches ahead what the bricks of `library`, the runtime's library by its package's name, import,
   * or without it, what the library that Start's packages bring declares, if any.
   */
  prefetch(library?: string): void {
    if (library !== undefined) {
      this.options.prefetch?.({ library });
      return;
    }
    const pyproject = this.options.packages?.find(({ path }) => path === PYPROJECT);
    if (pyproject !== undefined) {
      try {
        this.options.prefetch?.({ packages: readPyproject(new TextDecoder().decode(pyproject.data)).packages });
      } catch {
        // Start refuses it
      }
    }
  }

  async compute(request: ComputeWorkerRequest, signal: AbortSignal, files: readonly BrickFile[] = [], waiting?: (waits: boolean) => void): Promise<FunctionResponse> {
    const body = toBinary(ComputeWorkerRequestSchema, request);
    return fromBinary(FunctionResponseSchema, await this.bytes(WORKER_COMPUTE, body, `module ${request.request?.functionId ?? ''}`, signal, files, waiting));
  }

  async computeTmpFn(request: ComputeTmpFnRequest, signal: AbortSignal, files: readonly BrickFile[] = [], waiting?: (waits: boolean) => void): Promise<FunctionResponse> {
    const body = toBinary(ComputeTmpFnRequestSchema, request);
    return fromBinary(FunctionResponseSchema, await this.bytes(WORKER_COMPUTE_TMP_FN, body, `code ${request.code}`, signal, files, waiting));
  }

  async extractTmpFnMetadata(request: ExtractTmpFnMetadataRequest, signal: AbortSignal): Promise<FunctionMetadata> {
    const body = toBinary(ExtractTmpFnMetadataRequestSchema, request);
    return fromBinary(FunctionMetadataSchema, await this.bytes(WORKER_EXTRACT_TMP_FN_METADATA, body, `code ${request.code}`, signal));
  }

  async validateSyntax(request: ExtractTmpFnMetadataRequest, signal: AbortSignal): Promise<void> {
    // google.protobuf.Empty, which has nothing to read
    await this.bytes(WORKER_VALIDATE_SYNTAX, toBinary(ExtractTmpFnMetadataRequestSchema, request), `code ${request.code}`, signal);
  }

  /**
   * A notebook's or a Python module's analysis, as JSON text valid against contracts/ai/code-analysis.json.
   * A file the analyser refuses rejects with INVALID_ARGUMENT, whose message says why for the user.
   */
  analyzeCode(file: CodeFile, signal: AbortSignal): Promise<string> {
    return this.text(ANALYZE_CODE, file, signal);
  }

  /** The source of a file's steps, as JSON text: CodeSteps (@microquant/contracts/runtime-worker). */
  readCode(file: CodeFile, signal: AbortSignal): Promise<string> {
    return this.text(READ_CODE, file, signal);
  }

  /**
   * A project's overview, from its zip, as JSON text valid against contracts/ai/project-analysis.json.
   * A zip the analyser can't read, or over its caps, rejects with INVALID_ARGUMENT, as for the two above.
   */
  analyzeProject(file: CodeFile, signal: AbortSignal): Promise<string> {
    return this.text(ANALYZE_PROJECT, file, signal);
  }

  /**
   * An Excel workbook's analysis, as JSON text valid against contracts/ai/sheet-analysis.json. A
   * file the analyser can't read rejects with INVALID_ARGUMENT, as for the two below.
   */
  analyzeSheet(file: CodeFile, signal: AbortSignal): Promise<string> {
    return this.text(ANALYZE_SHEET, file, signal);
  }

  /** The cells of a workbook's ranges, `file.ranges`, as JSON text: SheetCells (@microquant/contracts/runtime-worker). */
  readSheet(file: CodeFile, signal: AbortSignal): Promise<string> {
    return this.text(READ_SHEET, file, signal);
  }

  /** A workbook's tables, as JSON text: the SheetTable of each data file its analysis names. */
  sheetTables(file: CodeFile, signal: AbortSignal): Promise<string> {
    return this.text(SHEET_TABLES, file, signal);
  }

  /**
   * The static findings in Python files from outside the workspace, as JSON text valid against
   * contracts/ai/code-scan.json, with their imports checked against the runtime's lock.
   */
  scanCode(files: ScanFiles, signal: AbortSignal): Promise<string> {
    return this.text(SCAN_CODE, files, signal, SCANNER);
  }

  /**
   * What each worker is doing, and for how long, and the calls that wait for one, such as `2 of 3
   * workers: running mq.faasd.RuntimeWorker/Compute for 95 s, starting for 120 s; 1 call waiting,
   * for 95 s`.
   */
  describe(): string {
    const now = Date.now();
    const seconds = (since: number): string => `${Math.round((now - since) / 1000)} s`;
    const workers = this.slots.map((slot) => `${slot.doing}${slot.interrupting ? ', cancelled,' : ''} for ${seconds(slot.since)}`);
    const waiting = this.waiting.length === 0 ? 'no call waiting' : `${this.waiting.length} waiting, the first for ${seconds(this.waiting[0].since)}`;
    return `${this.slots.length} of ${this.workerLimit} workers${workers.length > 0 ? `: ${workers.join(', ')}` : ''}; ${waiting}`;
  }

  /** Terminates every worker and fails every call, waiting or running, with CANCELLED. */
  close(): void {
    this.closed = true;
    this.seating?.abort();
    const reason = new RpcError(Code.CANCELLED, 'the pool closed');
    this.waiting.splice(0).forEach((call) => call.reject(reason));
    [...this.slots].forEach((slot) => this.stop(slot, reason));
  }

  // A brick's call, which a worker answers in bytes
  private async bytes(method: string, body: Uint8Array, imports: string, signal: AbortSignal, files?: readonly BrickFile[], waiting?: (waits: boolean) => void): Promise<Uint8Array> {
    const answer = await this.call(method, body, imports, signal, files, waiting);
    if (!(answer instanceof Uint8Array)) {
      throw new RpcError(Code.INTERNAL, `the runtime worker answered ${method} with no bytes`);
    }
    return answer;
  }

  // The analyser's or the scan's call, which a worker answers in text
  private async text(method: string, body: CodeFile | ScanFiles, signal: AbortSignal, imports = ANALYSER): Promise<string> {
    const answer = await this.call(method, body, imports, signal);
    if (typeof answer !== 'string') {
      throw new RpcError(Code.INTERNAL, `the runtime worker answered ${method} with no text`);
    }
    return answer;
  }

  private async call(method: string, body: Call['body'], imports: string, signal: AbortSignal, files?: readonly BrickFile[], waiting?: (waits: boolean) => void): Promise<unknown> {
    signal.throwIfAborted();
    let call!: Call;
    const answer = new Promise<unknown>((resolve, reject) => {
      call = { method, body, imports, files, signal, since: Date.now(), waiting, resolve, reject };
    });
    // A waiting call leaves the queue, and a running one is interrupted by run()
    const abort = (): void => {
      const i = this.waiting.indexOf(call);
      if (i >= 0) {
        this.waiting.splice(i, 1);
      }
      call.reject(signal.reason);
    };
    signal.addEventListener('abort', abort, { once: true });
    this.waiting.push(call);
    this.dispatch();
    // Every worker is busy, or every seat held: it waits, which the engine's timeout doesn't count
    if (this.waiting.includes(call)) {
      call.waits = true;
      call.waiting?.(true);
    }
    try {
      return await answer;
    } finally {
      signal.removeEventListener('abort', abort);
    }
  }

  // Gives waiting calls, first come first served, an idle worker, preferring one that imported
  // what the call imports, or a new worker while there are fewer than the limit and none is
  // ending a cancelled brick.
  private dispatch(): void {
    while (this.waiting.length > 0) {
      const call = this.waiting[0];
      const idle = this.slots.filter((slot) => !slot.busy);
      const room = this.slots.length < this.workerLimit && !this.slots.some((slot) => slot.interrupting);
      const slot = idle.find((s) => s.imported.has(call.imports)) ?? idle[0] ?? (room && this.options.seats === undefined ? this.start() : undefined);
      if (slot === undefined) {
        if (room && this.options.seats !== undefined) {
          this.seat(this.options.seats);
        }
        return;
      }
      this.waiting.shift();
      slot.busy = true;
      void this.run(slot, call);
    }
  }

  // Asks for a seat for a new worker, waiting for one when it has no worker, and starts the worker
  // for the first waiting call once it has one, unless it no longer needs it
  private seat(seats: WorkerSeats): void {
    if (this.seating !== undefined) {
      return;
    }
    const seating = new AbortController();
    this.seating = seating;
    const asked = this.slots.length === 0 ? seats.wait(seating.signal) : seats.take();
    const done = (): void => {
      if (this.seating === seating) {
        this.seating = undefined;
      }
    };
    asked.then((seat) => {
      done();
      if (seat === undefined) {
        // Every seat is held: its own workers take the calls as they end
        return;
      }
      const needed = !this.closed && this.waiting.length > 0 && this.slots.length < this.workerLimit && this.slots.every((slot) => slot.busy);
      if (!needed) {
        seat.release();
        this.dispatch();
        return;
      }
      const slot = this.start(seat);
      void this.run(slot, this.waiting.shift()!);
      this.dispatch();
    }, done);
  }

  // Stops the longest idle worker, once idle for the yield, while a pool waits for a seat
  private async yieldSeat(): Promise<void> {
    const yieldAfter = this.options.yieldMilliseconds ?? DEFAULT_YIELD_MILLISECONDS;
    const idle = this.slots.filter((slot) => !slot.busy && Date.now() - slot.since >= yieldAfter).sort((a, b) => a.since - b.since);
    if (idle.length === 0 || !(await this.options.seats!.wanted().catch(() => false))) {
      return;
    }
    const [longest] = idle;
    if (longest !== undefined && !longest.busy && longest.stopped === undefined) {
      this.stop(longest, new RpcError(Code.CANCELLED, 'the worker gave its seat to another pool'));
    }
  }

  private start(seat?: Seat): Slot {
    const assets = this.assets;
    const worker = this.options.spawn(assets);
    const client = new Client(worker.port);
    const interrupt = this.interrupts === 'call' ? 'call' : this.interrupts ? new Uint8Array(new SharedArrayBuffer(1)) : undefined;
    const slot: Slot = {
      worker, assets, client, interrupt, started: Promise.resolve(), onStop: new Set(), imported: new Set(), files: new Map(), busy: true, interrupting: false,
      doing: 'starting', since: Date.now(), ...(seat !== undefined && { seat }),
    };
    if (seat !== undefined && this.seatCheck === undefined) {
      this.seatCheck = setInterval(() => void this.yieldSeat(), SEAT_CHECK_MILLISECONDS);
    }
    const { packages } = this.options;
    const start: StartRuntimeWorker = {
      assets, ...(interrupt instanceof Uint8Array && { interrupt }), ...(packages !== undefined && packages.length > 0 && { packages: [...packages] }),
    };
    // run(), which a new worker always gets a call for, stops it if Start fails
    slot.started = this.until(slot, client.unary(START_RUNTIME_WORKER, start));
    slot.started.then(() => (slot.ready = true), () => {});
    void worker.exited.then((message) => this.stop(slot, new RpcError(Code.INTERNAL, `the runtime worker stopped: ${message}`)));
    this.slots.push(slot);
    return slot;
  }

  // Terminates the worker, unless it has stopped, failing its call with `reason`
  private stop(slot: Slot, reason: RpcError): void {
    if (slot.stopped !== undefined) {
      return;
    }
    slot.stopped = reason;
    this.slots.splice(this.slots.indexOf(slot), 1);
    slot.worker.terminate();
    slot.client.close();
    slot.seat?.release();
    if (this.slots.length === 0 && this.seatCheck !== undefined) {
      clearInterval(this.seatCheck);
      this.seatCheck = undefined;
    }
    slot.onStop.forEach((onStop) => onStop(reason));
    slot.onStop.clear();
    this.dispatch();
  }

  // Settles as `promise` does, or rejects with why the worker stopped, if it stops first
  private until<T>(slot: Slot, promise: Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      if (slot.stopped !== undefined) {
        reject(slot.stopped);
        return;
      }
      slot.onStop.add(reject);
      promise.then(resolve, reject).finally(() => slot.onStop.delete(reject));
    });
  }

  private async run(slot: Slot, call: Call): Promise<void> {
    // A new worker's start, which takes seconds and, while many tabs load, minutes, is waiting too
    if (!slot.ready && !call.waits) {
      call.waits = true;
      call.waiting?.(true);
    }
    try {
      await slot.started;
    } catch (err) {
      // Start failed, rather than the worker stopping: the call runs once more, first, in another
      const failed = err instanceof RpcError && slot.stopped === undefined ? err : undefined;
      if (failed === undefined || !this.runAgain(call, failed)) {
        call.reject(err);
      }
      this.stop(slot, err instanceof RpcError ? err : new RpcError(Code.INTERNAL, String(err)));
      return;
    }
    if (call.waits) {
      call.waits = false;
      call.waiting?.(false);
    }
    if (!call.signal.aborted) {
      slot.doing = `running ${call.method}`;
      slot.since = Date.now();
      const running = this.until(slot, this.send(slot, call));
      const interrupt = (): void => this.interrupt(slot, running);
      call.signal.addEventListener('abort', interrupt, { once: true });
      try {
        const answer = await running;
        slot.imported.add(call.imports);
        call.resolve(answer);
      } catch (err) {
        // Its runtime failed: the worker goes, and the call runs once more, first, in another
        const failed = err instanceof RpcError && err.code === Code.UNAVAILABLE && slot.stopped === undefined ? err : undefined;
        if (failed === undefined || !this.runAgain(call, failed)) {
          call.reject(err);
        }
        if (failed !== undefined) {
          this.stop(slot, failed);
        }
      } finally {
        call.signal.removeEventListener('abort', interrupt);
        slot.interrupting = false;
      }
    }
    if (slot.stopped === undefined && slot.assets !== this.assets) {
      this.stop(slot, new RpcError(Code.CANCELLED, 'the runtime moved to other assets'));
      return;
    }
    if (slot.stopped === undefined) {
      // A SIGINT the brick ended before reading would stop the next one. What answers Interrupt
      // clears its own buffer before the brick's answer
      if (slot.interrupt instanceof Uint8Array) {
        Atomics.store(slot.interrupt, 0, 0);
      }
      slot.busy = false;
      slot.doing = `idle after ${call.method}`;
      slot.since = Date.now();
      this.dispatch();
    }
  }

  // Puts a call whose worker's runtime failed first in the queue, unless it ran again before or was
  // cancelled, and says whether it did
  private runAgain(call: Call, failed: RpcError): boolean {
    if (call.again || call.signal.aborted) {
      return false;
    }
    console.warn(`${failed.message}, so the brick runs again in another worker`);
    call.again = true;
    this.waiting.unshift(call);
    call.waits = true;
    call.waiting?.(true);
    return true;
  }

  // The call in its worker, after giving it the brick's data files it lacks and removing the others
  private async send(slot: Slot, call: Call): Promise<unknown> {
    if (call.files !== undefined) {
      const named = new Set(call.files.map(({ path }) => path));
      const lacking = call.files.filter(({ path, digest }) => slot.files.get(path) !== digest);
      const remove = [...slot.files.keys()].filter((path) => !named.has(path));
      if (lacking.length > 0 || remove.length > 0) {
        // Until the worker answers, it may or may not have them, so a failure leaves them to send or remove again
        [...lacking.map(({ path }) => path), ...remove].forEach((path) => slot.files.set(path, ''));
        await slot.client.unary(PUT_DATA_FILES, { files: lacking.map(({ path, bytes }) => ({ path, data: bytes })), remove });
        remove.forEach((path) => slot.files.delete(path));
        lacking.forEach(({ path, digest }) => slot.files.set(path, digest));
        // A call cancelled meanwhile has rejected, and its brick doesn't start
        if (call.signal.aborted) {
          return undefined;
        }
      }
    }
    return slot.client.unary(call.method, call.body);
  }

  // Asks the brick to stop, and terminates its worker if it hasn't within the grace
  private interrupt(slot: Slot, running: Promise<unknown>): void {
    const reason = new RpcError(Code.CANCELLED, 'the brick was cancelled');
    if (slot.interrupt === undefined) {
      this.stop(slot, reason);
      return;
    }
    slot.interrupting = true;
    // Pyodide reads the buffer and then sets it to 0, so a SIGINT written between the two is
    // lost: it's written again until the brick ends. A write that finds 0 counts a read.
    // Interrupt fails where its relay has no buffer, and the worker is then terminated at once
    const buffer = slot.interrupt;
    let ended = false;
    let sent = 0;
    let read = 0;
    const send = (): void => {
      if (buffer === 'call') {
        slot.client.unary(INTERRUPT_RUNTIME_WORKER, {}).catch((err: unknown) => {
          // Unless the brick ended first, and the worker may run the next one
          if (!ended && err instanceof RpcError && err.code === Code.UNIMPLEMENTED) {
            this.stop(slot, reason);
          }
        });
      } else if (Atomics.exchange(buffer, 0, SIGINT) === 0 && sent > 0) {
        read++;
      }
      sent++;
    };
    send();
    const again = setInterval(send, RESEND_MILLISECONDS);
    const timer = setTimeout(() => {
      // Whether Python read it tells a brick that ignores SIGINT from one that doesn't see it, as
      // in WebKit's cancels that end in a new worker
      const reads = buffer === 'call' ? `sent by ${sent} Interrupt calls` : `which Python read ${read} times of ${sent}`;
      console.warn(`A cancelled brick didn't stop within ${this.grace} ms of SIGINT, ${reads}, so its worker is terminated`);
      this.stop(slot, reason);
    }, this.grace);
    const clear = (): void => {
      ended = true;
      clearInterval(again);
      clearTimeout(timer);
    };
    running.then(clear, clear);
  }
}
