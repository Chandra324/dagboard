// How the monoserver's worker takes clients: each message whose data is CONNECT transfers a
// MessagePort, and the router is served on it. The app sends one when it starts the worker
// (backend-worker's connectWorker), and a test or another client can send its own. The app's
// also transfers a second port, the spawner port, on which the window starts runtime workers
// for the monoserver (@microquant/contracts/runtime-worker).

import { CONNECT, serve, type Endpoint, type Handler } from '@microquant/contracts/rpc';
import type { RuntimeSpawner } from '@microquant/contracts/runtime-worker';

/** A dedicated worker's global scope, or anything that receives messages with ports like it. */
export interface Scope {
  addEventListener(type: 'message', listener: (event: MessageEvent) => void): void;
}

/** Serves `handler` on every port a CONNECT message brings, and connects `spawner` to the spawner port that comes with it. */
export function listen(scope: Scope, handler: Handler, spawner?: RuntimeSpawner): void {
  scope.addEventListener('message', (event) => {
    if (event.data === CONNECT && (event.ports.length === 1 || event.ports.length === 2)) {
      serve(event.ports[0] as Endpoint, handler);
      if (event.ports.length === 2) {
        spawner?.connect(event.ports[1]);
      }
    }
  });
}
