// Runs the tool calls that reach the app in an AI client's frame: the call the client
// shows the app for, and those a client sends to the app's own tools. Each runs as its AI operation
// on the monoserver (backend-worker's `operations`), once the user confirms a write, since the call
// reached the endpoint before the frame showed it, and then the app opens the page of what it ran.
// For the call it was shown for, the app hands the model the operation's output, or that the user
// declined it, with ui/update-model-context, and starts the model's next turn with ui/message. A
// call of the app's own tools answers its output as the tool's result instead. A call the app ran
// before, as when the client shows the conversation again, doesn't run again, unless the user asks.
//
// start_import takes the files the user picks, or the model passes, once the user confirms
// that the data files of the model's go in the workspace, and the app keeps them for the import's
// operations, which send them with each call. While a workbook's or a CSV file's import is under
// way, call_function and compute_dag ask the monoserver to withhold its rows from the model.
//
// The user's own app tab runs the calls that the local server's relay passes it the same way
// (`relayed`): a write once the user confirms it in the tab, and each answers what the model
// gets, as a call of the app's own tools does: the output, cut as the shown call's is. The server
// can stop one, which drops its prompt.
// A call the frame is shown for that already ran in the tab runs nothing there.
//
// Where the client's frame can't run bricks (support.ts), the app runs nothing: the model
// gets why, and the link that opens the call's page at dagboard.ai (`cantRun`), which the
// frame shows in place of the app, and the app's own tools answer the same.
//
// The hosted endpoint's calls keep the user's dagboard.ai account too (account.ts): a
// save_dagboard the user confirmed goes to the account once the frame saved it, a rename or a
// delete the user confirmed goes to the account alone, and a dagboard opened from the account
// loads into the frame's workspace, with its bricks, and shows.
import type { OperationRunner } from '@microquant/backend-worker';
import type { ImportFile } from '@microquant/contracts/code-import';
import { ACCOUNT_TOOLS, accountOperation } from '@microquant/contracts/mcp-account';
import {
  appOperation, confirmedInApp, IMPORT_FILE_OPERATIONS, START_IMPORT, WITHHOLDING_OPERATIONS, type RunOperationResult,
} from '@microquant/contracts/mcp-app';
import { createStore, type StoreApi } from 'zustand';
import { appBaseUrl } from '../app-origin.ts';
import { messageOf } from '../errors.ts';
import { applyToAccount, loadOpened, saveToAccount, type AccountSide } from './account.ts';
import { textOf, type AppTools, type CallToolResult, type HostBridge } from './bridge.ts';
import {
  APP_TOOLS, appLink, cantRunContext, cut, declinedContext, followUp, pageOf, ranCalls, ranContext, toolCallOf, type RanCalls, type ToolCall,
} from './calls.ts';
import { filesOfPick, filesOfText, keptFiles, startImport, type KeptFiles } from './import-files.ts';

/** Where a call is. */
type CallStep =
  /** The client has yet to give the call. */
  | { step: 'waiting' }
  /** A write, or start_import's data files from the model, which wait for the user to confirm them. */
  | { step: 'confirm' }
  /** start_import, which waits for the user to pick the files. */
  | { step: 'pick' }
  | { step: 'running' }
  | { step: 'done'; result: RunOperationResult }
  | { step: 'declined' }
  /** The app ran it before, or the user declined it, so it doesn't run again unless the user asks. */
  | { step: 'ran-before' }
  /**
   * It went to the user's own app tab, through the local server's relay, so the frame runs nothing,
   * with the tab's `answer` when it's an error: the user declined it, it failed, or the tab dropped it.
   */
  | { step: 'ran-in-tab'; answer?: string }
  /** The relay stopped it: the AI client cancelled it, it took too long (`timeout`), or the tab disconnected (`disconnected`). */
  | { step: 'cancelled'; why?: 'timeout' | 'disconnected' }
  /** What the client showed the app for isn't a call the app can run. */
  | { step: 'not-a-call'; reason: string }
  /** The client's frame can't run bricks, since `reason`, so it ran nothing, and `link` opens the call in the app. */
  | { step: 'cant-run'; reason: string; link: string };

export interface CallEntry {
  key: number;
  /** Whether it's the call the client shows the app for, rather than one of the app's own tools'. */
  shown: boolean;
  call?: ToolCall;
  state: CallStep;
  /** Whether the model has the outcome, or why the client refused it. Only for the shown call. */
  told?: { ok: true } | { ok: false; reason: string };
}

interface CallsState {
  entries: CallEntry[];
}

export interface Calls {
  store: StoreApi<CallsState>;
  /** The app's own tools, for a client that calls them. */
  tools: AppTools;
  /** Runs the call that `bridge`'s client shows the app for, and hands the model its outcome. */
  runShown(bridge: HostBridge): Promise<void>;
  /** Answers the confirmation that the entry `key` asks for. */
  answer(key: number, confirmed: boolean): void;
  /** Answers the pick that the entry `key` asks for with the files picked, the code file first, or undefined when the user declined. */
  pick(key: number, files: readonly File[] | undefined): void;
  /**
   * Runs nothing from now on, since the frame can't run bricks, as `reason` says: hands the model
   * why, with the link that opens the shown call in the app, and has the app's own tools answer so.
   */
  cantRun(bridge: HostBridge, reason: string): Promise<void>;
  /** Runs the shown call again, as the user asks for a call that ran before. */
  again(key: number): Promise<void>;
  /**
   * Runs a call that the local server's relay passes the user's tab, once the user confirms
   * it if it writes, or `confirm` asks, and answers what the model gets, as the app's own tools do.
   * Once `signal` aborts, it drops its prompt, stops the operation, and the answer doesn't count.
   */
  relayed(name: string, args: Record<string, unknown>, options?: { confirm?: boolean; signal?: AbortSignal }): Promise<RelayedResult>;
}

/** What the model gets of a relayed call. */
interface RelayedResult {
  text: string;
  isError: boolean;
}

interface CallsOptions {
  operations: OperationRunner;
  /** Opens the app's page at `path`. */
  navigate(path: string): void;
  /** Default: the frame's origin's. */
  ran?: RanCalls;
  /** The import's files. Default: the frame's origin's. */
  kept?: KeptFiles;
  /** The app's files, where the links to open a call go. Default: the app's base (app-origin.ts). */
  appBase?: string;
  /** The user's account, through the hosted endpoint's app-only tools, and the frame's bricks, for the hosted endpoint's calls. Default: none. */
  account?: Omit<AccountSide, 'operations'>;
}

// How a call runs: confirmed by the user even if it doesn't write, when the relay asks, and
// stopped once `signal` aborts
interface RunOptions {
  confirm?: boolean;
  signal?: AbortSignal;
}

// start_import's files, and whether the model passed them as text, or why it has none
type Starting = { files: ImportFile[]; text: boolean } | { problem: string };

/**
 * The most calls the panel keeps that are over. A tab that an AI app uses for a long session gets
 * a call each time, so the oldest ones that are over go, with their outputs, and the panel stays
 * on the screen; the shown call, and a call that runs or waits for the user, always stay.
 */
export const KEPT_CALLS = 20;

const over = ({ shown, state: { step } }: CallEntry) => !shown && step !== 'waiting' && step !== 'confirm' && step !== 'pick' && step !== 'running';

// `entries` without the oldest calls that are over, past KEPT_CALLS of them
function trimmed(entries: CallEntry[]): CallEntry[] {
  let extra = entries.filter(over).length - KEPT_CALLS;
  if (extra <= 0) {
    return entries;
  }
  return entries.filter((entry) => {
    if (extra > 0 && over(entry)) {
      extra -= 1;
      return false;
    }
    return true;
  });
}

// A call that went to the user's tab, with the tab's answer when it's an error
const inTab = (answer: CallToolResult): CallStep => (answer.isError ? { step: 'ran-in-tab', answer: textOf(answer) } : { step: 'ran-in-tab' });

export function createCalls({ operations, navigate, ran = ranCalls(), kept = keptFiles(), appBase = appBaseUrl(), account }: CallsOptions): Calls {
  const side: AccountSide | undefined = account === undefined ? undefined : { ...account, operations };
  const store = createStore<CallsState>(() => ({ entries: [] }));
  const confirmations = new Map<number, (confirmed: boolean) => void>();
  const picks = new Map<number, (files: readonly File[] | undefined) => void>();
  let nextKey = 1;
  let shownBridge: HostBridge | undefined;
  // Why the frame can't run bricks, once it's found it can't
  let cantRunReason: string | undefined;

  const add = (entry: Omit<CallEntry, 'key'>): number => {
    const key = nextKey++;
    store.setState(({ entries }) => ({ entries: trimmed([...entries, { key, ...entry }]) }));
    return key;
  };
  const update = (key: number, change: Partial<Omit<CallEntry, 'key'>>) =>
    store.setState(({ entries }) => ({ entries: entries.map((entry) => (entry.key === key ? { ...entry, ...change } : entry)) }));
  const entry = (key: number) => store.getState().entries.find((it) => it.key === key);

  const declined = (key: number, call: ToolCall): undefined => {
    if (call.id !== undefined) {
      ran.add(call.id);
    }
    update(key, { state: { step: 'declined' } });
    return undefined;
  };

  const confirmed = (key: number, call: ToolCall): Promise<boolean> => {
    update(key, { call, state: { step: 'confirm' } });
    return new Promise<boolean>((resolve) => confirmations.set(key, resolve));
  };

  // start_import's files: the model's text, once the user confirms its data files go in the
  // workspace, or else the user's pick, or why there are none. Undefined when the user declined it.
  const filesToStart = async (key: number, call: ToolCall): Promise<Starting | undefined> => {
    try {
      const given = filesOfText(call.arguments);
      if (given !== undefined) {
        return given.length < 2 || (await confirmed(key, call)) ? { files: given, text: true } : undefined;
      }
      update(key, { call, state: { step: 'pick' } });
      const picked = await new Promise<readonly File[] | undefined>((resolve) => picks.set(key, resolve));
      return picked === undefined ? undefined : { files: await filesOfPick(picked), text: false };
    } catch (error) {
      return { problem: messageOf(error) };
    }
  };

  // The relay stopped the call, as `signal`'s reason says: it doesn't count
  const stopped = (key: number, signal?: AbortSignal): undefined => {
    const why: unknown = signal?.reason;
    update(key, { state: { step: 'cancelled', ...((why === 'timeout' || why === 'disconnected') && { why }) } });
    return undefined;
  };

  // Confirms a write, or takes start_import's files, runs the call, and opens its page. Undefined
  // when the user declined it, or `signal` stopped it, which drops its prompt as the user's Don't does.
  const run = async (key: number, call: ToolCall, { confirm = false, signal }: RunOptions = {}): Promise<RunOperationResult | undefined> => {
    if (signal?.aborted) {
      return stopped(key, signal);
    }
    const stop = () => {
      confirmations.get(key)?.(false);
      confirmations.delete(key);
      picks.get(key)?.(undefined);
      picks.delete(key);
    };
    signal?.addEventListener('abort', stop, { once: true });
    try {
      return await runOnce(key, call, confirm, signal);
    } finally {
      signal?.removeEventListener('abort', stop);
    }
  };

  const runOnce = async (key: number, call: ToolCall, confirm: boolean, signal?: AbortSignal): Promise<RunOperationResult | undefined> => {
    const { name } = call.operation;
    let starting: Starting | undefined;
    if (confirm || confirmedInApp(call.operation)) {
      if (!(await confirmed(key, call))) {
        return signal?.aborted ? stopped(key, signal) : declined(key, call);
      }
    } else if (name === START_IMPORT) {
      starting = await filesToStart(key, call);
      if (starting === undefined) {
        return signal?.aborted ? stopped(key, signal) : declined(key, call);
      }
    }
    if (signal?.aborted) {
      return stopped(key, signal);
    }
    // Before it runs, so a frame torn down meanwhile doesn't run it again
    if (call.id !== undefined) {
      ran.add(call.id);
    }
    update(key, { call, state: { step: 'running' } });
    const stoppedBy = signal === undefined ? {} : { signal };
    let result: RunOperationResult;
    try {
      if (call.account !== undefined && accountOperation(name) !== undefined) {
        result = side === undefined
          ? { output: `${name} failed: this app can't reach the user's dagboard.ai account`, isError: true }
          : name === ACCOUNT_TOOLS.open
            ? await loadOpened(call.account.opened!, side)
            : await applyToAccount(name, call.arguments, side);
      } else if (starting !== undefined) {
        result = 'problem' in starting
          ? { output: `${name} failed: ${starting.problem}`, isError: true }
          : await startImport(starting.files, { text: starting.text }, operations, kept);
      } else if (IMPORT_FILE_OPERATIONS.includes(name)) {
        const files = await kept.get();
        result = await operations.run(name, call.arguments, { ...(files !== undefined && { files }), ...stoppedBy });
        if (name === 'import_bundle' && !result.isError) {
          await kept.bundled();
        }
      } else if (WITHHOLDING_OPERATIONS.includes(name) && (await kept.withholding())) {
        result = await operations.run(name, call.arguments, { withhold: true, ...stoppedBy });
      } else if (signal !== undefined) {
        result = await operations.run(name, call.arguments, { signal });
      } else {
        result = await operations.run(name, call.arguments);
      }
      // A save from the hosted endpoint goes to the user's account too
      if (call.account !== undefined && name === 'save_dagboard' && !result.isError) {
        result = side === undefined
          ? { ...result, output: `${result.output}\nIt's saved in this conversation's app, but this app can't reach the user's dagboard.ai account.`, isError: true }
          : await saveToAccount(call.arguments, result, side);
      }
    } catch (error) {
      result = { output: `${name} failed: ${messageOf(error)}`, isError: true };
    }
    if (signal?.aborted) {
      return stopped(key, signal);
    }
    update(key, { state: { step: 'done', result } });
    const page = pageOf(call, result);
    if (page !== undefined) {
      navigate(page);
    }
    return result;
  };

  // Runs the shown call, and hands the model what came of it
  const runAndTell = async (key: number, call: ToolCall, bridge: HostBridge) => {
    const result = await run(key, call);
    try {
      if (result === undefined) {
        await bridge.updateModelContext({ text: declinedContext(call) });
        await bridge.sendMessage(followUp(call, 'declined'));
      } else {
        await bridge.updateModelContext({ text: ranContext(call, result) });
        await bridge.sendMessage(followUp(call, result.isError ? 'failed' : 'ran'));
      }
      update(key, { told: { ok: true } });
    } catch (error) {
      update(key, { told: { ok: false, reason: messageOf(error) } });
    }
  };

  return {
    store,
    tools: {
      list: () => APP_TOOLS,
      call: async (name, args) => {
        const operation = appOperation(name);
        if (operation === undefined) {
          throw new Error(`dagboard.ai has no tool ${name}`);
        }
        const call: ToolCall = { operation, arguments: args };
        if (cantRunReason !== undefined) {
          return { content: [{ type: 'text', text: cantRunContext(call, cantRunReason, appLink(call, appBase)) }], isError: true };
        }
        const result = await run(add({ shown: false, call, state: { step: 'running' } }), call);
        return result === undefined
          ? { content: [{ type: 'text', text: declinedContext(call) }], isError: true }
          : { content: [{ type: 'text', text: cut(result.output) }], isError: result.isError };
      },
    },
    runShown: async (bridge) => {
      shownBridge = bridge;
      const key = add({ shown: true, state: { step: 'waiting' } });
      let call: ToolCall;
      let answer: CallToolResult;
      try {
        const [args, result] = await Promise.all([bridge.toolArguments, bridge.toolResult]);
        answer = result;
        call = toolCallOf(args, result, bridge.context());
      } catch (error) {
        update(key, { state: { step: 'not-a-call', reason: messageOf(error) } });
        return;
      }
      if (call.ranInTab) {
        // The model has its outcome, and the frame's workspace isn't the one it ran on
        update(key, { call, state: inTab(answer) });
        return;
      }
      if (call.id !== undefined && ran.has(call.id)) {
        update(key, { call, state: { step: 'ran-before' } });
        const page = pageOf(call);
        if (page !== undefined) {
          navigate(page);
        }
        return;
      }
      await runAndTell(key, call, bridge);
    },
    cantRun: async (bridge, reason) => {
      cantRunReason = reason;
      const key = add({ shown: true, state: { step: 'cant-run', reason, link: appLink(undefined, appBase) } });
      let call: ToolCall;
      let answer: CallToolResult;
      try {
        const [args, result] = await Promise.all([bridge.toolArguments, bridge.toolResult]);
        answer = result;
        call = toolCallOf(args, result, bridge.context());
      } catch (error) {
        update(key, { state: { step: 'not-a-call', reason: messageOf(error) } });
        return;
      }
      if (call.ranInTab) {
        update(key, { call, state: inTab(answer) });
        return;
      }
      const link = appLink(call, appBase);
      update(key, { call, state: { step: 'cant-run', reason, link } });
      try {
        await bridge.updateModelContext({ text: cantRunContext(call, reason, link) });
        await bridge.sendMessage(followUp(call, 'cant-run', link));
        update(key, { told: { ok: true } });
      } catch (error) {
        update(key, { told: { ok: false, reason: messageOf(error) } });
      }
    },
    answer: (key, confirmed) => {
      confirmations.get(key)?.(confirmed);
      confirmations.delete(key);
    },
    pick: (key, files) => {
      picks.get(key)?.(files);
      picks.delete(key);
    },
    again: async (key) => {
      const { call, shown } = entry(key) ?? {};
      if (call !== undefined && shown && shownBridge !== undefined && !call.ranInTab) {
        update(key, { told: undefined });
        await runAndTell(key, call, shownBridge);
      }
    },
    relayed: async (name, args, { confirm = false, signal } = {}) => {
      const operation = appOperation(name);
      if (operation === undefined) {
        return { text: `dagboard.ai has no tool ${name}.`, isError: true };
      }
      const call: ToolCall = { operation, arguments: args };
      const result = await run(add({ shown: false, call, state: { step: 'running' } }), call, { confirm, ...(signal !== undefined && { signal }) });
      return result === undefined ? { text: declinedContext(call), isError: true } : { text: cut(result.output), isError: result.isError };
    },
  };
}
