// Node errors, as dagger's Error type in dagengine/pbutils.go builds them.

import { create } from '@bufbuild/protobuf';
import type { NodeErrorJson } from '@microquant/contracts/shared/dag';
import { ErrorSchema, type Error as WireError } from '@microquant/contracts/shared/wire_types';

// A mq.dag.NodeError name, or one of the two codes dagger emits outside the enum
export type NodeErrorCode = NodeErrorJson | 'INVALID_NODE' | 'INVALID_DAG_NODE';

export class NodeErr {
  readonly wire: WireError;

  // The message joins its parts like Go's fmt.Sprint does for strings.
  constructor(code: NodeErrorCode, ...message: string[]) {
    this.wire = create(ErrorSchema, { code, message: message.join('') });
  }

  // A detail value as fmt.Sprint prints it.
  withDetails(key: string, value: string | number): this {
    this.wire.details[key] = String(value);
    return this;
  }

  // A detail value as encoding/json marshals it, HTML escaping included.
  withJsonDetails(key: string, value: unknown): this {
    this.wire.details[key] = JSON.stringify(value).replace(/[<>&\u2028\u2029]/g,
      (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
    return this;
  }
}
