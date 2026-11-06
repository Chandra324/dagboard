// What the runner calls: the multi-user stack over HTTP, from a package of the multi-user side, the
// single-user monoserver in process, or bridge-core for the encoder vectors. A target
// answers like the API gateway does, in protojson.

import type { Checker } from './encoder/checker.ts';
import type { EngineSetup } from './engine-vectors.ts';

/** Who makes a call. mq-init runs every fixture as admin, unless it has a `<n>.user` file. */
export interface User {
  email: string;
}

export const ADMIN: User = { email: 'admin@microquant.io' };

/** A gRPC status, as the gateway returns it in an error body. */
export interface RpcError {
  code: number;
  message: string;
  details: unknown[];
}

/** What the runner says about a call, besides its method, body and user. */
export interface CallOptions {
  /**
   * The fixture's first call, which may wait while the services it reaches start from zero, as
   * a test environment's do after a deploy. A target may give it longer.
   */
  first?: boolean;
}

/** A call's answer: the response, or the gRPC error the service returned. */
export type Reply = { ok: true; response: unknown } | { ok: false; error: RpcError };

export interface Target {
  /** Names the target in the log, as test.sh shows API_GATEWAY_ADDRESS. */
  readonly name: string;
  /** True for a target without the enterprise-only features, such as single-user's. */
  readonly skipsEnterpriseOnly?: boolean;
  /**
   * The bridge that runs the target's bricks, whose known encoder failures are listed in
   * vectors/encoder/known/<bridge>.json. Default: faasd-worker, the multi-user stack's.
   */
  readonly bridge?: string;
  /** The checker bricks for the encoder vectors, in the language of the target's bricks. Default: Python's. */
  readonly checker?: Checker;
  /**
   * Calls `method`, `<pkg.Service>/<Method>` such as `mq.dag.DagService/Validate`, with a
   * protojson body. Rejects with a TargetFailure when the call can't be made at all.
   */
  call(method: string, body: unknown, user: User, options?: CallOptions): Promise<Reply>;
  /**
   * Why the target can't run a fixture of `method` yet, such as a method it doesn't serve yet,
   * which skips the fixture; or undefined to run it.
   */
  skipReason?(method: string): string | undefined;
  /**
   * For the engine vectors: readies the target for a vector's calls, with the fake bricks they
   * use and the typing they need. Resolves to why the target can't run the vector, which skips
   * it, or to undefined. A target without it runs every vector, with the bricks served elsewhere.
   */
  prepareEngine?(setup: EngineSetup): Promise<string | undefined> | string | undefined;
  /** True when the target gives the same answer to the same request every time, as single-user's TypeScript engine does at parallelization 1. */
  readonly deterministic?: boolean;
  /**
   * Who every call goes as, whatever user it's given, for a target that can't call as another
   * user, such as the HTTP target with a bearer token. The runner logs it, and refuses to run
   * fixtures that name a user in `<n>.user`. Default: none, so each call goes as its user.
   */
  readonly caller?: string;
  /** Frees what the target holds, such as a process, once the run is over. */
  close?(): Promise<void> | void;
}

/** A call that got no answer from the service, like a curl error in test.sh. */
export class TargetFailure extends Error {
  name = 'TargetFailure';
}
