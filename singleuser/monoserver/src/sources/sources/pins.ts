// The sources (sources.ts): the git libraries' commits the workspace keeps because dagboards pin
// them, kept as a git source's brick is pinned, and dropped once no dagboard pins them.

import { gitReferenceText } from '@microquant/contracts/dgb';
import { Code, RpcError } from '@microquant/contracts/rpc';
import { sourceOfBrick } from '@microquant/contracts/sources';
import type { SourceRecord } from '../driver.ts';
import { pinsOf } from '../dagboard-bricks.ts';
import { pinnedKey, readPinOf, readPins, savePin, versionTag, type Pin } from '../pinned.ts';
import { DAGBOARD, type SourcesContext } from './context.ts';

/** How long a commit kept for a dagboard is kept whether or not a dagboard pins it, since a save that pins it may be on its way. */
const KEEP_NEW = 60 * 60 * 1000;

/** The pins of the git libraries' commits, for Sources. */
export class SourcePins {
  private readonly ctx: SourcesContext;

  constructor(ctx: SourcesContext) {
    this.ctx = ctx;
  }

  async pinnedReference(functionId: string): Promise<string | undefined> {
    const records = await this.ctx.added();
    const of = sourceOfBrick(functionId, records.map(({ namespace }) => namespace));
    const record = of === undefined ? undefined : records.find(({ namespace }) => namespace === of.namespace);
    if (of === undefined || record?.kind !== 'git') {
      return undefined;
    }
    return gitReferenceText({ repo: of.namespace, commit: (await this.keepAt(record))!, path: of.path });
  }

  async prunePinned(): Promise<void> {
    const now = this.ctx.now().getTime();
    const old = (await readPins(this.ctx.browser.store)).filter(({ pin: { kept } }) => !(now - Date.parse(kept) < KEEP_NEW));
    if (old.length === 0) {
      return;
    }
    const added = await Promise.all((await this.ctx.added()).map((record) => this.ctx.opened(record).catch(() => undefined)));
    const open = added.filter((source) => source !== undefined);
    if (open.length < added.length) {
      return;
    }
    const pinned = new Set<string>();
    for (const { store } of [this.ctx.browser, ...open]) {
      for (const { object } of await store.list(DAGBOARD)) {
        pinsOf(object).forEach((pin) => pinned.add(pin));
      }
    }
    const stale = old.filter(({ pin: { repo, commit } }) => !pinned.has(`${repo}@${commit}`));
    if (stale.length === 0) {
      return;
    }
    await this.ctx.browser.store.write({ delete: stale.map(({ key }) => key) });
    // The git objects then keep only the commits the sources are at and the dagboards still pin
    await this.ctx.collect('git');
    for (const { pin: { repo, commit } } of stale) {
      this.ctx.pinnedCommits.letGo(repo, commit);
    }
  }

  // The commit a git source is at, whose files the workspace keeps from then on, with the source's
  // version tag, and trusted, since the user added the source and reviewed each update before the
  // app read it. With `commit`, it keeps them only when the source is at that commit, and
  // answers undefined otherwise.
  async keepAt(record: SourceRecord, commit?: string): Promise<string | undefined> {
    const { origin } = await this.ctx.readableConnection(record);
    if (origin?.kind !== 'git') {
      throw new RpcError(Code.UNAVAILABLE, `The app can't keep ${record.title}'s files at its commit`);
    }
    if (commit !== undefined && commit !== origin.commit) {
      return undefined;
    }
    const now = this.ctx.now().toISOString();
    const kept = await readPinOf(this.ctx.browser.store, record.namespace, origin.commit);
    if (kept?.trusted === undefined) {
      const tag = versionTag(origin.ref);
      const pin: Pin = kept === undefined
        ? { repo: record.namespace, commit: origin.commit, ...(tag !== undefined && { tag }), kept: now, trusted: now }
        : { ...kept, trusted: now };
      await savePin(this.ctx.browser.store, pin, pinnedKey(record.namespace, origin.commit));
    }
    return origin.commit;
  }

  // Drops the workspace's pins of a repo's commits, but for the user's own, and lets go of them
  async dropPins(repo: string): Promise<void> {
    const pins = (await readPins(this.ctx.browser.store)).filter(({ pin }) => pin.repo === repo && pin.local !== true);
    if (pins.length === 0) {
      return;
    }
    await this.ctx.browser.store.write({ delete: pins.map(({ key }) => key) });
    for (const { pin: { commit } } of pins) {
      this.ctx.pinnedCommits.letGo(repo, commit);
    }
  }
}
