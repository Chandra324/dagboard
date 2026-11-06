// A bundle from outside opened in a sandbox of its own, whose dagboards compute without the user trusting it.

/**
 * Opens a bundle from outside in a sandbox: a workspace of its own, in memory, that holds
 * the bundle alone, so its dagboards compute as they open without the user trusting it. Its bricks
 * run in Pyodide hosts of their own, on the hosts' opaque origin, which close with it, so
 * they reach neither the user's workspace nor the hosts that run the user's own bricks. Nothing of
 * it is kept: closing it, or the app, drops it.
 */
export interface OpenSandboxRequest {
  bundle: Uint8Array;
}

/** The sandbox a bundle opened in, which calls name in their `SANDBOX_METADATA`. */
export interface OpenedSandbox {
  sandbox: string;
}

export interface CloseSandboxRequest {
  sandbox: string;
}
