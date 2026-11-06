// A folder in memory, for tests only: the FileSystemDirectoryHandle methods that the
// folder's driver uses, with the browser's errors, the permission, and a clock for the files'
// times. A write is swapped in on close, as Chromium does. `caseless` folders compare names as
// macOS and Windows do, ignoring case. `before` sees each write and removal, and can fail it, as
// a sync stopped half-way would be. A folder `detach`ed, moved or deleted, fails every call of its
// handles with NotFoundError but queryPermission, as Chromium's do.

import type { FileHandle, FolderHandle } from '../../src/store/index.ts';

type Entry = { kind: 'file'; name: string; bytes: Uint8Array; lastModified: number } | { kind: 'directory'; name: string; entries: Map<string, Entry> };
type Directory = Extract<Entry, { kind: 'directory' }>;

interface Tree {
  clock: () => number;
  caseless: boolean;
  permission: PermissionState;
  before?: (change: 'write' | 'remove', path: string) => void;
  log: string[];
  detached: boolean;
}

export interface MemoryFolderOptions {
  name?: string;
  /** The files' times, in ms. Default: the clock's. */
  clock?: () => number;
  caseless?: boolean;
}

const error = (name: string, message: string) => new DOMException(message, name);

// Chromium's error for each call of a handle whose folder was moved or deleted
function checkAttached(tree: Tree): void {
  if (tree.detached) {
    throw error('NotFoundError', 'A requested file or directory could not be found at the time an operation was processed.');
  }
}

function lookup(tree: Tree, dir: Directory, name: string): Entry | undefined {
  if (!tree.caseless) {
    return dir.entries.get(name);
  }
  return [...dir.entries.values()].find((entry) => entry.name.toLowerCase() === name.toLowerCase());
}

function checkName(name: string): void {
  if (name === '' || name === '.' || name === '..' || /[/\\]/.test(name)) {
    throw new TypeError(`Name is not allowed: ${JSON.stringify(name)}`);
  }
}

class MemoryDirectoryHandle implements FolderHandle {
  readonly kind = 'directory' as const;
  protected readonly tree: Tree;
  protected readonly dir: Directory;
  protected readonly path: string;

  constructor(tree: Tree, dir: Directory, path: string) {
    this.tree = tree;
    this.dir = dir;
    this.path = path;
  }

  get name(): string {
    return this.dir.name;
  }

  async *values(): AsyncIterable<FolderHandle | FileHandle> {
    checkAttached(this.tree);
    for (const entry of [...this.dir.entries.values()]) {
      yield entry.kind === 'file' ? new MemoryFileHandle(this.tree, this.dir, entry.name, this.child(entry.name)) : new MemoryDirectoryHandle(this.tree, entry, this.child(entry.name));
    }
  }

  async getDirectoryHandle(name: string, { create = false }: { create?: boolean } = {}): Promise<FolderHandle> {
    checkAttached(this.tree);
    checkName(name);
    let entry = lookup(this.tree, this.dir, name);
    if (entry?.kind === 'file') {
      throw error('TypeMismatchError', `${name} is a file`);
    }
    if (entry === undefined) {
      if (!create) {
        throw error('NotFoundError', `${name} isn't there`);
      }
      entry = { kind: 'directory', name, entries: new Map() };
      this.dir.entries.set(name, entry);
    }
    return new MemoryDirectoryHandle(this.tree, entry, this.child(entry.name));
  }

  async getFileHandle(name: string, { create = false }: { create?: boolean } = {}): Promise<FileHandle> {
    checkAttached(this.tree);
    checkName(name);
    let entry = lookup(this.tree, this.dir, name);
    if (entry?.kind === 'directory') {
      throw error('TypeMismatchError', `${name} is a folder`);
    }
    if (entry === undefined) {
      if (!create) {
        throw error('NotFoundError', `${name} isn't there`);
      }
      entry = { kind: 'file', name, bytes: new Uint8Array(), lastModified: this.tree.clock() };
      this.dir.entries.set(name, entry);
    }
    return new MemoryFileHandle(this.tree, this.dir, entry.name, this.child(entry.name));
  }

  async removeEntry(name: string, { recursive = false }: { recursive?: boolean } = {}): Promise<void> {
    checkAttached(this.tree);
    const entry = lookup(this.tree, this.dir, name);
    if (entry === undefined) {
      throw error('NotFoundError', `${name} isn't there`);
    }
    if (entry.kind === 'directory' && entry.entries.size > 0 && !recursive) {
      throw error('InvalidModificationError', `${name} isn't empty`);
    }
    this.tree.before?.('remove', this.child(entry.name));
    this.dir.entries.delete(entry.name);
    this.tree.log.push(`remove ${this.child(entry.name)}`);
  }

  async queryPermission(): Promise<PermissionState> {
    return this.tree.permission;
  }

  private child(name: string): string {
    return this.path === '' ? name : `${this.path}/${name}`;
  }
}

class MemoryFileHandle implements FileHandle {
  readonly kind = 'file' as const;
  readonly name: string;
  private readonly tree: Tree;
  private readonly parent: Directory;
  private readonly path: string;

  constructor(tree: Tree, parent: Directory, name: string, path: string) {
    this.tree = tree;
    this.parent = parent;
    this.name = name;
    this.path = path;
  }

  async getFile(): Promise<File> {
    checkAttached(this.tree);
    const entry = lookup(this.tree, this.parent, this.name);
    if (entry?.kind !== 'file') {
      throw error('NotFoundError', `${this.name} isn't there`);
    }
    return new File([entry.bytes.slice()], entry.name, { lastModified: entry.lastModified });
  }

  async createWritable() {
    checkAttached(this.tree);
    const chunks: Uint8Array[] = [];
    return {
      write: async (data: Uint8Array) => {
        chunks.push(data.slice());
      },
      close: async () => {
        checkAttached(this.tree);
        this.tree.before?.('write', this.path);
        const bytes = new Uint8Array(chunks.reduce((n, chunk) => n + chunk.length, 0));
        chunks.reduce((at, chunk) => (bytes.set(chunk, at), at + chunk.length), 0);
        const entry = lookup(this.tree, this.parent, this.name);
        const name = entry?.name ?? this.name;
        this.parent.entries.set(name, { kind: 'file', name, bytes, lastModified: this.tree.clock() });
        this.tree.log.push(`write ${this.path}`);
      },
      abort: async () => {},
    };
  }
}

/** The folder the user chose, and what a test does to it by hand, as another device or the user would. */
export class MemoryFolder extends MemoryDirectoryHandle {
  constructor({ name = 'workspace', clock = () => Date.now(), caseless = false }: MemoryFolderOptions = {}) {
    super({ clock, caseless, permission: 'granted', log: [], detached: false }, { kind: 'directory', name, entries: new Map() }, '');
  }

  /** Moves or deletes the folder, leaving its handles stale. Its files stay readable here, as they would be where it moved. */
  detach(): void {
    this.tree.detached = true;
  }

  /** Moves the folder back where its handles point. */
  attach(): void {
    this.tree.detached = false;
  }

  /** What the app may do: `granted`, `prompt` or `denied`. */
  set permission(permission: PermissionState) {
    this.tree.permission = permission;
  }

  /** Sees each write and removal before it happens, and fails it by throwing. */
  set before(before: ((change: 'write' | 'remove', path: string) => void) | undefined) {
    this.tree.before = before;
  }

  /** The writes and removals so far, as `write <path>` and `remove <path>`, which `take` empties. */
  take(): string[] {
    return this.tree.log.splice(0);
  }

  /** Every file, by path, in path order. */
  files(): Map<string, Uint8Array> {
    const files = new Map<string, Uint8Array>();
    const walk = (dir: Directory, prefix: string) => {
      for (const entry of dir.entries.values()) {
        if (entry.kind === 'file') {
          files.set(`${prefix}${entry.name}`, entry.bytes);
        } else {
          walk(entry, `${prefix}${entry.name}/`);
        }
      }
    };
    walk(this.dir, '');
    return new Map([...files].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
  }

  /** The paths of the files, in path order. */
  paths(): string[] {
    return [...this.files().keys()];
  }

  /** A file's text, or undefined. */
  text(path: string): string | undefined {
    const bytes = this.files().get(path);
    return bytes && new TextDecoder().decode(bytes);
  }

  /** A JSON file's value. */
  json(path: string): unknown {
    const text = this.text(path);
    return text === undefined ? undefined : JSON.parse(text);
  }

  /** A file's time. */
  time(path: string): number | undefined {
    return this.entry(path)?.kind === 'file' ? (this.entry(path) as { lastModified: number }).lastModified : undefined;
  }

  /** Writes a file by hand, making its folders, stamped with the clock's time or `lastModified`. */
  put(path: string, contents: string | Uint8Array, lastModified = this.tree.clock()): void {
    const parts = path.split('/');
    const name = parts.pop()!;
    let dir = this.dir;
    for (const part of parts) {
      let next = lookup(this.tree, dir, part);
      if (next === undefined) {
        next = { kind: 'directory', name: part, entries: new Map() };
        dir.entries.set(part, next);
      }
      dir = next as Directory;
    }
    const bytes = typeof contents === 'string' ? new TextEncoder().encode(contents) : contents;
    const existing = lookup(this.tree, dir, name);
    dir.entries.set(existing?.name ?? name, { kind: 'file', name: existing?.name ?? name, bytes, lastModified });
  }

  /** Changes a JSON file by hand. */
  edit(path: string, change: (json: Record<string, unknown>) => void): void {
    const json = this.json(path) as Record<string, unknown>;
    change(json);
    this.put(path, `${JSON.stringify(json, null, 2)}\n`);
  }

  /** Removes a file or folder by hand. */
  remove(path: string): void {
    const parts = path.split('/');
    const name = parts.pop()!;
    const parent = parts.reduce((dir: Directory | undefined, part) => {
      const next = dir && lookup(this.tree, dir, part);
      return next?.kind === 'directory' ? next : undefined;
    }, this.dir);
    const entry = parent && lookup(this.tree, parent, name);
    if (entry !== undefined) {
      parent!.entries.delete(entry.name);
    }
  }

  private entry(path: string): Entry | undefined {
    let entry: Entry | undefined = this.dir;
    for (const part of path.split('/')) {
      entry = entry?.kind === 'directory' ? lookup(this.tree, entry, part) : undefined;
    }
    return entry;
  }
}
