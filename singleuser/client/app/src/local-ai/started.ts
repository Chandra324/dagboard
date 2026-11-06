// What startLocalAi (local-ai.ts) started on this page, apart from it: Settings → AI clients reads
// it, and local-ai.ts, with the AI client frame's calls and every AI operation they run, loads after
// the page's own scripts, so a first visit doesn't wait for it.
import type { LocalAi } from './local-ai.ts';

let started: LocalAi | undefined;

/** What startLocalAi started on this page, if it did. */
export const localAi = (): LocalAi | undefined => started;

/** Records what startLocalAi started. */
export function setLocalAi(localAi: LocalAi): void {
  started = localAi;
}
