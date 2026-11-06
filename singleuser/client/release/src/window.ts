// The window's side of the Service Worker: asking it which release the window runs
// and which is ready, and hearing when a new one is.

import { releaseChannel, type ReleaseInfo, type ReleaseReady, type ReleaseRequest, type ReleaseStatus } from './protocol.ts';

/** The Service Worker as the window reaches it: navigator.serviceWorker.controller. */
export interface ReleaseController {
  postMessage(message: unknown, transfer: Transferable[]): void;
}

/**
 * Asks the Service Worker that controls the window which release the window runs and which a
 * navigation gets. With `check`, it reads release.json first, and answers once the release it
 * names is ready or has failed.
 */
export function releaseStatus(controller: ReleaseController, { check = false }: { check?: boolean } = {}): Promise<ReleaseStatus> {
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = (event: MessageEvent<ReleaseStatus>) => {
      channel.port1.close();
      resolve(event.data);
    };
    const request: ReleaseRequest = { type: check ? 'mq-release:check' : 'mq-release:status' };
    controller.postMessage(request, [channel.port2]);
  });
}

/**
 * Calls `listener` each time the Service Worker of `scope` (its registration's scope) has a new
 * release ready, which a navigation now gets. Returns the function that stops listening.
 */
export function onReleaseReady(scope: string, listener: (release: ReleaseInfo) => void): () => void {
  const channel = new BroadcastChannel(releaseChannel(scope));
  channel.onmessage = (event: MessageEvent<Partial<ReleaseReady> | null>) => {
    if (event.data?.type === 'mq-release:ready' && event.data.release) {
      listener(event.data.release);
    }
  };
  return () => channel.close();
}
