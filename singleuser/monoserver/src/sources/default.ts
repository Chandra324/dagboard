// The app's default sources (@microquant/contracts/sources, default-sources.ts): the libraries
// and samples every workspace has, each read from the archive of the release the app pins.
// The archive holds the libraries' folders as they are, `py/<library>/…`, `<library>/py/…`
// and `<library>/r/…`, and the samples' `dagboards/`, each a .dgb file, with the
// `index.json` that lists them. The app fetches it, checks it against the pin's SHA-256, which a
// changed or wrong file fails, and reads its dagboards into a store of its own, in memory, where
// they open read-only and copy into another source. Their files name the libraries' bricks
// `<library>.<module.path>`, by their module path from the libraries' root, as the libraries'
// own samples do (defaultLibraryBrickIds), which the app reads as its ids. A default
// source is the app's, not the workspace's: no record of the workspace names it, so every
// workspace has the app's default sources, at the app's pin, which moves with the app's
// releases. Its code is the app's own, so it's trusted, and its dagboards' bricks run in the
// workspace's hosts. They're library bricks, `_root.lib/<library>/<module.path>`, which the
// runtime's assets hold, built from the same tree as the archive.
//
// Of the archive, the app reads only the samples here: listing the sources reads the archive's
// dagboards and index, once, and opening a source reads its dagboards into its store, once.

import { defaultLibraryBrickIds } from '@microquant/contracts/dgb';
import { DAGBOARDS_FOLDER, DGB_EXTENSION, dgbPath, SAMPLES_INDEX } from '@microquant/contracts/repo-layout';
import { Code, RpcError } from '@microquant/contracts/rpc';
import { DagboardSchema } from '@microquant/contracts/shared/dagboard';
import type { DefaultSourcePin, Source, SourceSample } from '@microquant/contracts/sources';
import { unzip } from '../bundles/files.ts';
import { readDgbFile } from '../bundles/repo.ts';
import { any } from '../bundles/workspace.ts';
import { messageOf } from '../errors.ts';
import type { Fetch } from '../registry/library.ts';
import type { LibraryBrick } from '../registry/registry.ts';
import { ObjectStore } from '../store/object-store.ts';
import { EmptyDriver, OverlayDriver } from '../store/overlay.ts';
import { readSamples } from './samples.ts';
import type { OpenSource } from './sources/context.ts';

export interface DefaultSourcesOptions {
  /** The default sources, as the app pins them. */
  pins: readonly DefaultSourcePin[];
  /** Reads an archive. Default: the global fetch. */
  fetch?: Fetch;
  /** The app's libraries' bricks, which the samples' dagboards use. Default: none. */
  library?: readonly LibraryBrick[];
  /** The clock for when the app read a source. */
  now?: () => Date;
}

// What the app read of a source's archive: its dagboards' files, by path, and when
interface Read {
  dagboards: Map<string, Uint8Array>;
  samples: SourceSample[];
  lastRead: string;
}

/** The object type dagboards are stored as. */
const DAGBOARD = 'mq.dagboard.Dagboard';

/** The default sources, read from their archives when first asked for, and again after a failed read. */
export class DefaultSources {
  private readonly pins: Map<string, DefaultSourcePin>;
  private readonly fetch: Fetch;
  private readonly library: readonly LibraryBrick[];
  private readonly now: () => Date;
  private readonly reads = new Map<string, Promise<Read>>();
  private readonly opened = new Map<string, Promise<OpenSource>>();
  private readonly stores: ObjectStore[] = [];

  constructor({ pins, fetch = (url) => globalThis.fetch(url), library = [], now = () => new Date() }: DefaultSourcesOptions) {
    this.pins = new Map(pins.map((pin) => [pin.name, pin]));
    this.fetch = fetch;
    this.library = library;
    this.now = now;
  }

  /** The default sources' namespaces, in the pins' order. */
  names(): string[] {
    return [...this.pins.keys()];
  }

  /** Whether `namespace` is a default source's. */
  has(namespace: string): boolean {
    return this.pins.has(namespace);
  }

  /** A default source's title, or undefined for a namespace that isn't one's. */
  title(namespace: string): string | undefined {
    return this.pins.get(namespace)?.title;
  }

  /** The libraries the default sources hold, by name. */
  libraries(): string[] {
    return [...new Set([...this.pins.values()].flatMap(({ libraries }) => libraries))].sort();
  }

  /**
   * The default sources, as List answers them, in the pins' order: read-only, trusted, at their
   * pin's ref, with the samples their index lists, or with the error that kept the app from reading them.
   */
  async list(): Promise<Source[]> {
    return Promise.all([...this.pins.values()].map(async (pin): Promise<Source> => {
      const read = await this.read(pin).then((value) => ({ value }), (err: unknown) => ({ error: messageOf(err) }));
      const samples = 'value' in read ? read.value.samples : [];
      return {
        namespace: pin.name, kind: 'default', title: pin.title, access: 'read-only', library: pin.libraries[0] ?? pin.name, published: false,
        location: `https://${pin.repo} at ${pin.ref}`,
        status: { writable: false, version: pin.ref, ...('value' in read ? { lastRead: read.value.lastRead } : { error: read.error }) },
        ...(samples.length > 0 && { samples }),
      };
    }));
  }

  /**
   * The default source `namespace` names, open: its dagboards in a store of its own, which are
   * read-only. Throws NOT_FOUND for a namespace that isn't one's, and UNAVAILABLE, with why, when
   * the app can't read its archive now.
   */
  open(namespace: string): Promise<OpenSource> {
    const pin = this.pins.get(namespace);
    if (pin === undefined) {
      return Promise.reject(new RpcError(Code.NOT_FOUND, `No default source is called ${namespace}`));
    }
    let opened = this.opened.get(namespace);
    if (opened === undefined) {
      opened = this.openStore(pin);
      this.opened.set(namespace, opened);
      opened.catch(() => {
        if (this.opened.get(namespace) === opened) {
          this.opened.delete(namespace);
        }
      });
    }
    return opened;
  }

  /** Closes the stores of the sources opened. */
  close(): void {
    this.stores.splice(0).forEach((store) => store.close());
    this.opened.clear();
    this.reads.clear();
  }

  // The source's dagboards read into a store of its own, with the app's ids of the libraries' bricks
  // they name. A brick no library of the app has keeps its file's name, which the dagboard shows missing
  private async openStore(pin: DefaultSourcePin): Promise<OpenSource> {
    const read = await this.read(pin).catch((err: unknown) => {
      throw new RpcError(Code.UNAVAILABLE, `The app can't read ${pin.title} now: ${messageOf(err)}`);
    });
    const store = new ObjectStore({ driver: new OverlayDriver(new EmptyDriver()), persist: async () => false });
    this.stores.push(store);
    const ids = defaultLibraryBrickIds(new Set(this.library.map(({ library }) => library)));
    for (const [path, bytes] of read.dagboards) {
      if (path === SAMPLES_INDEX) continue;
      const { id, dagboard, searchMetadata } = readDgbFile(path, bytes, ids);
      await store.save({ type: DAGBOARD, id, object: any(DagboardSchema, DAGBOARD, dagboard), searchMetadata });
    }
    return { namespace: pin.name, browser: false, store, library: pin.libraries[0] ?? pin.name };
  }

  // The source's archive, read once, and again after a failure
  private read(pin: DefaultSourcePin): Promise<Read> {
    let read = this.reads.get(pin.name);
    if (read === undefined) {
      read = readArchive(pin, this.fetch).then((files) => ({ ...files, lastRead: this.now().toISOString() }));
      this.reads.set(pin.name, read);
      read.catch(() => {
        if (this.reads.get(pin.name) === read) {
          this.reads.delete(pin.name);
        }
      });
    }
    return read;
  }
}

/**
 * The dagboards and samples of a default source's archive, which `fetch` reads from the pin's URL,
 * once its SHA-256 is the pin's. Rejects when the archive can't be read, or isn't the one pinned.
 */
export async function readArchive(pin: DefaultSourcePin, fetch: Fetch): Promise<Omit<Read, 'lastRead'>> {
  const response = await fetch(pin.url);
  if (!response.ok) {
    throw new Error(`could not read ${pin.url}: ${response.status} ${response.statusText}`.trimEnd());
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  const digest = await sha256Hex(bytes);
  if (digest !== pin.sha256) {
    throw new Error(`${pin.url} isn't the archive of ${pin.repo} at ${pin.ref} that the app pins: its SHA-256 is ${digest}, not ${pin.sha256}`);
  }
  const dagboards = unzip(bytes, isDagboardFile);
  const index = dagboards.get(SAMPLES_INDEX);
  return { dagboards, samples: index === undefined ? [] : readSamples(index, (id) => dagboards.has(dgbPath(id))) };
}

// The samples' files, dagboards/<title>.dgb and their index, at the archive's top, as the
// libraries' folders keep them
const isDagboardFile = (path: string): boolean =>
  path === SAMPLES_INDEX || (path.startsWith(`${DAGBOARDS_FOLDER}/`) && path.endsWith(DGB_EXTENSION) && !path.slice(DAGBOARDS_FOLDER.length + 1).includes('/'));

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>));
  return [...digest].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}
