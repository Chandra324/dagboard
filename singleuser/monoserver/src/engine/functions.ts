// A brick's response as its node's outputs, logs and error, from dagger's faasdExecutor
// (handler/functions.go): workers send the same mq.faasd.FunctionResponse to both engines.

import { create, toBinary } from '@bufbuild/protobuf';
import { NodeLogEntry_Stream, NodeLogEntrySchema, type NodeLogEntry } from '@microquant/contracts/shared/dag';
import type { FunctionResponse, LogEntry } from '@microquant/contracts/shared/faasd';
import type { Error as WireError, ValueMap } from '@microquant/contracts/shared/wire_types';
import { NodeErr } from './errors.ts';

// Caps the encoded size of the log entries in a node's results, which reach the dagboard with
// the node's outputs
export const MAX_NODE_LOG_SIZE = 64 << 10;

export type FunctionResults = { outputs: ValueMap | undefined; logs: NodeLogEntry[] } | { error: WireError; logs: NodeLogEntry[] };

// A brick error keeps its message and details, such as the stack trace, but not its code.
export function functionResults(resp: FunctionResponse): FunctionResults {
  const logs = nodeLogs(resp.logs);
  if (resp.union.case === 'error') {
    const err = new NodeErr('COMPUTATION_ERROR', resp.union.value.message);
    for (const [key, value] of Object.entries(resp.union.value.details)) {
      err.withDetails(key, value);
    }
    return { error: err.wire, logs };
  }
  return { outputs: resp.union.case === 'outputs' ? resp.union.value : undefined, logs };
}

const encoder = new TextEncoder();
const decoder = new TextDecoder();

// The newest of a brick's log entries that fit in MAX_NODE_LOG_SIZE, oldest first. When older
// entries are left out, a first entry says how many.
export function nodeLogs(entries: LogEntry[]): NodeLogEntry[] {
  const logs: NodeLogEntry[] = [];
  let size = 0;
  for (let i = entries.length - 1; i >= 0; i--) {
    const entry = create(NodeLogEntrySchema, { timestamp: entries[i].timestamp, type: entries[i].type, message: entries[i].message });
    const entrySize = toBinary(NodeLogEntrySchema, entry).length;
    if (size + entrySize <= MAX_NODE_LOG_SIZE) {
      size += entrySize;
      logs.push(entry);
      continue;
    }
    let leftOut = i + 1;
    if (logs.length === 0) {
      // The newest entry alone is too long: keep the end of its message
      const overhead = entrySize - encoder.encode(entry.message).length;
      entry.message = '...' + messageTail(entry.message, MAX_NODE_LOG_SIZE - overhead - '...'.length);
      logs.push(entry);
      leftOut = i;
    }
    if (leftOut > 0) {
      logs.push(create(NodeLogEntrySchema, {
        timestamp: entries[leftOut - 1].timestamp,
        type: NodeLogEntry_Stream.STDOUT,
        message: `[${leftOut} earlier log entries left out]`,
      }));
    }
    break;
  }
  return logs.reverse();
}

// The last n bytes of s at most, in UTF-8, starting on a whole character
function messageTail(s: string, n: number): string {
  const bytes = encoder.encode(s);
  if (bytes.length <= n) {
    return s;
  }
  let start = bytes.length - n;
  while (start < bytes.length && (bytes[start] & 0xc0) === 0x80) {
    start++;
  }
  return decoder.decode(bytes.subarray(start));
}
