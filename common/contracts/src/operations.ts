// The single-user Operations method: `singleuser.Operations/Run` runs one AI operation
// (contracts/ai) on the workspace, as the MCP app (mcp-app.ts, which re-exports it) does for a tool
// call that reached it. The app's backend-worker calls it, and the monoserver serves it, over the
// postMessage RPC (rpc.ts). It's apart from mcp-app.ts, which loads every AI operation and its
// instructions, so the app's page can call it without them in its first visit, which keeps that visit's download small.
import type { ConvertCodeReport, ImportFile } from './code-import.ts';

const SERVICE = 'singleuser.Operations';

/** RunOperationRequest → RunOperationResult. */
export const RUN_OPERATION = `${SERVICE}/Run`;

export interface RunOperationRequest {
  /** The operation, as contracts/ai names it, such as `compute_dag`. */
  name: string;
  /** The model's arguments, valid against the operation's inputSchema. */
  arguments: Record<string, unknown>;
  /** The import's files: for start_import, those it starts with, and for an operation of IMPORT_FILE_OPERATIONS, those the app keeps since; absent for the others. */
  files?: ImportFile[];
  /** For an operation of WITHHOLDING_OPERATIONS, whether the import the app keeps is a workbook's or a CSV file's, whose rows its results withhold from the model. */
  withhold?: boolean;
}

/** What an operation made, which the app opens: create_function's brick, or save_dagboard's dagboard. */
export interface MadeByOperation {
  type: 'create_function' | 'save_dagboard';
  /** The brick's function id, or the dagboard's resource id. */
  id: string;
}

export interface RunOperationResult {
  /** The operation's output as JSON text, or why it failed, for the model to correct itself. */
  output: string;
  /** Whether it failed. */
  isError: boolean;
  made?: MadeByOperation;
  /** import_bundle's report, once the dagboard it names passed its checks, which the app shows. */
  report?: ConvertCodeReport;
}
