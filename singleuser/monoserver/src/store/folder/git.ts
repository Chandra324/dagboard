// What git keeps of the folder the workspace is kept in, read from its `.git` folder, for
// Share: the branch it's on, the commit it's at, the remote that branch pushes to, and the commit
// that remote had of it when git last pushed or fetched, and a file's blob at a commit, to tell
// whether the folder's file is the one committed. It only reads, and only what git writes in a
// working tree's `.git` folder: loose and packed refs, loose objects, and packs of version 2 with
// their index, deltas too. A `.git` that's a file, as a linked worktree's or a submodule's is,
// points outside the folder, where the browser can't read, so it reads as no repo.

import { unzlibSync } from 'fflate';
import { hex } from '../../bytes.ts';
import type { FolderHandle } from './handles.ts';
import { bytesOf, findFile, named } from './handles.ts';

/** The file in `.git` that says the app keeps the repo's history (history.ts). */
export const HISTORY_MARKER = 'dagboard';

/** The repo, as git last left it. */
interface GitState {
  /** The branch HEAD names, or undefined when HEAD is detached. */
  branch?: string;
  /** The commit HEAD is at, or undefined before the first commit. */
  head?: string;
  /** The remote the branch pushes to, by its name, with its URL, as the config gives them. */
  remote?: { name: string; url: string };
  /** The commit of the branch that remote had when git last pushed or fetched, if any. */
  pushed?: string;
  /** Whether the config names the branch's upstream, `branch.<name>.remote` and `.merge`, which `git push -u` sets. */
  upstream?: true;
}

/** An object of the repo: its type and its bytes. */
interface GitObject {
  type: 'commit' | 'tree' | 'blob' | 'tag';
  bytes: Uint8Array;
}

// The types a pack numbers its entries with, and its two deltas
const PACK_TYPES = [undefined, 'commit', 'tree', 'blob', 'tag'] as const;
const OFS_DELTA = 6;
const REF_DELTA = 7;
const HEX = /^[0-9a-f]{40}$/;

/** The repo whose `.git` folder `folder` has, or undefined when it has none. */
export async function openRepo(folder: FolderHandle): Promise<GitRepo | undefined> {
  try {
    return new GitRepo(await folder.getDirectoryHandle('.git'));
  } catch (err) {
    if (named(err, 'NotFoundError') || named(err, 'TypeMismatchError')) {
      return undefined;
    }
    throw err;
  }
}

/** The SHA-1 git names `bytes` by, as a blob. */
export async function blobId(bytes: Uint8Array): Promise<string> {
  const header = new TextEncoder().encode(`blob ${bytes.length}\0`);
  const whole = new Uint8Array(header.length + bytes.length);
  whole.set(header);
  whole.set(bytes, header.length);
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-1', whole)));
}

/** Whether `bytes` are the blob `id`, or are it with their lines' CRLF as LF, as git's autocrlf checks them out on Windows. */
export async function isBlob(bytes: Uint8Array, id: string): Promise<boolean> {
  if ((await blobId(bytes)) === id) {
    return true;
  }
  const lf = bytes.filter((byte, i) => !(byte === 0x0d && bytes[i + 1] === 0x0a));
  return lf.length !== bytes.length && (await blobId(lf)) === id;
}

export class GitRepo {
  private readonly dir: FolderHandle;
  private packs?: Promise<Pack[]>;

  constructor(dir: FolderHandle) {
    this.dir = dir;
  }

  /** The branch, its commit, its remote and what the remote has of it. */
  async state(): Promise<GitState> {
    const head = (await this.text('HEAD'))?.trim();
    if (head === undefined) {
      return {};
    }
    if (HEX.test(head)) {
      return { head };
    }
    const ref = /^ref:\s*(\S+)$/.exec(head)?.[1];
    if (ref === undefined || !ref.startsWith('refs/heads/')) {
      return {};
    }
    const branch = ref.slice('refs/heads/'.length);
    const config = parseConfig((await this.text('config')) ?? '');
    const upstream = config.get(`branch "${branch}"`);
    const remoteName = upstream?.get('remote') ?? (config.has('remote "origin"') ? 'origin' : undefined);
    const url = remoteName === undefined ? undefined : config.get(`remote "${remoteName}"`)?.get('url');
    const merge = upstream?.get('merge') ?? ref;
    const pushed = remoteName === undefined || url === undefined || !merge.startsWith('refs/heads/')
      ? undefined
      : await this.resolve(`refs/remotes/${remoteName}/${merge.slice('refs/heads/'.length)}`);
    const commit = await this.resolve(ref);
    return {
      branch,
      ...(commit !== undefined && { head: commit }),
      ...(remoteName !== undefined && url !== undefined && { remote: { name: remoteName, url } }),
      ...(pushed !== undefined && { pushed }),
      ...(upstream?.has('remote') === true && upstream.has('merge') && { upstream: true }),
    };
  }

  /** The id of the blob at `path` in the commit's tree, or undefined when the tree has no file there. */
  async blobAt(commit: string, path: string): Promise<string | undefined> {
    let tree = treeOf(await this.object(commit, 'commit'));
    const parts = path.split('/');
    for (const [i, part] of parts.entries()) {
      const entry = (await this.tree(tree)).get(part);
      if (entry === undefined) {
        return undefined;
      }
      const last = i === parts.length - 1;
      if (last) {
        // A folder or a submodule isn't a file
        return entry.mode.startsWith('4') || entry.mode === '160000' ? undefined : entry.id;
      }
      if (!entry.mode.startsWith('4')) {
        return undefined;
      }
      tree = entry.id;
    }
    return undefined;
  }

  /**
   * The files under the folder at `dir` in the commit's tree, by their paths from the repo's root,
   * each with its blob's id: none when the tree has no folder there. Submodules aren't files.
   */
  async filesAt(commit: string, dir: string): Promise<Map<string, string>> {
    const files = new Map<string, string>();
    let tree: string | undefined = treeOf(await this.object(commit, 'commit'));
    for (const part of dir.split('/')) {
      const entry: { mode: string; id: string } | undefined = (await this.tree(tree)).get(part);
      if (entry === undefined || !entry.mode.startsWith('4')) {
        return files;
      }
      tree = entry.id;
    }
    await this.walk(tree, `${dir}/`, files);
    return files;
  }

  /** The SHA-1 of the commit's tree. */
  async treeAt(commit: string): Promise<string> {
    return treeOf(await this.object(commit, 'commit'));
  }

  /** Every file in the commit's tree, by its path from the repo's root, each with its blob's id. Submodules aren't files. */
  async allFiles(commit: string): Promise<Map<string, string>> {
    const files = new Map<string, string>();
    await this.walk(treeOf(await this.object(commit, 'commit')), '', files);
    return files;
  }

  /** Whether the app keeps this repo's history, as its marker or its config's `[dagboard]` section says (history.ts). */
  async keptByApp(): Promise<boolean> {
    return (await this.bytes(HISTORY_MARKER)) !== undefined
      || parseConfig((await this.text('config')) ?? '').get('dagboard')?.get('history') === 'true';
  }

  /**
   * Whether `commit` is `from` or one of its ancestors, among the `limit` commits nearest `from`.
   * A commit the repo lacks, as a shallow clone's parents are, ends that line.
   */
  async reaches(from: string, commit: string, limit = 2000): Promise<boolean> {
    const seen = new Set<string>();
    const queue = [from];
    while (queue.length > 0 && seen.size < limit) {
      const id = queue.shift()!;
      if (id === commit) {
        return true;
      }
      if (seen.has(id)) {
        continue;
      }
      seen.add(id);
      const found = await this.object(id, 'commit').catch((err: unknown) => {
        if (err instanceof MissingObject) return undefined;
        throw err;
      });
      if (found !== undefined) {
        queue.push(...parentsOf(found));
      }
    }
    return false;
  }

  // Adds the files of the tree `id`, and of its folders, to `files`, each path after `prefix`
  private async walk(id: string, prefix: string, files: Map<string, string>): Promise<void> {
    for (const [name, entry] of await this.tree(id)) {
      if (entry.mode.startsWith('4')) {
        await this.walk(entry.id, `${prefix}${name}/`, files);
      } else if (entry.mode !== '160000') {
        files.set(`${prefix}${name}`, entry.id);
      }
    }
  }

  // The commit or ref a ref names, loose or packed, following symbolic refs
  private async resolve(ref: string, depth = 0): Promise<string | undefined> {
    const loose = (await this.text(ref))?.trim();
    if (loose !== undefined) {
      if (HEX.test(loose)) {
        return loose;
      }
      const target = /^ref:\s*(\S+)$/.exec(loose)?.[1];
      return target !== undefined && depth < 5 ? this.resolve(target, depth + 1) : undefined;
    }
    for (const line of ((await this.text('packed-refs')) ?? '').split('\n')) {
      const [id, name] = line.trim().split(/\s+/);
      if (name === ref && id !== undefined && HEX.test(id)) {
        return id;
      }
    }
    return undefined;
  }

  // A tree's entries, by name
  private async tree(id: string): Promise<Map<string, { mode: string; id: string }>> {
    const { bytes } = await this.object(id, 'tree');
    const entries = new Map<string, { mode: string; id: string }>();
    const decoder = new TextDecoder();
    let at = 0;
    while (at < bytes.length) {
      const space = bytes.indexOf(0x20, at);
      const nul = bytes.indexOf(0, space);
      if (space < 0 || nul < 0 || nul + 21 > bytes.length) {
        throw new Error(`the tree ${id} can't be read`);
      }
      const mode = decoder.decode(bytes.subarray(at, space));
      const name = decoder.decode(bytes.subarray(space + 1, nul));
      entries.set(name, { mode, id: hex(bytes.subarray(nul + 1, nul + 21)) });
      at = nul + 21;
    }
    return entries;
  }

  // An object, loose or packed, which must be of `type`, following a tag to the object it tags
  private async object(id: string, type: GitObject['type']): Promise<GitObject> {
    let object = await this.read(id);
    for (let depth = 0; object.type === 'tag' && type !== 'tag' && depth < 5; depth++) {
      const target = /^object ([0-9a-f]{40})$/m.exec(new TextDecoder().decode(object.bytes))?.[1];
      if (target === undefined) break;
      object = await this.read(target);
    }
    if (object.type !== type) {
      throw new Error(`${id} is a ${object.type}, not a ${type}`);
    }
    return object;
  }

  private async read(id: string): Promise<GitObject> {
    const loose = await this.bytes(`objects/${id.slice(0, 2)}/${id.slice(2)}`);
    if (loose !== undefined) {
      const raw = unzlibSync(loose);
      const nul = raw.indexOf(0);
      const [type] = new TextDecoder().decode(raw.subarray(0, nul)).split(' ');
      return { type: type as GitObject['type'], bytes: raw.subarray(nul + 1) };
    }
    for (const pack of await this.loadPacks()) {
      const offset = pack.offsetOf(id);
      if (offset !== undefined) {
        return pack.read(offset, (base) => this.read(base));
      }
    }
    throw new MissingObject(id);
  }

  private loadPacks(): Promise<Pack[]> {
    this.packs ??= (async () => {
      const packs: Pack[] = [];
      let dir: FolderHandle;
      try {
        dir = await (await this.dir.getDirectoryHandle('objects')).getDirectoryHandle('pack');
      } catch (err) {
        if (named(err, 'NotFoundError') || named(err, 'TypeMismatchError')) return packs;
        throw err;
      }
      for await (const handle of dir.values()) {
        if (handle.kind !== 'file' || !/^pack-[0-9a-f]+\.idx$/.test(handle.name)) continue;
        const pack = await findFile(dir, handle.name.replace(/\.idx$/, '.pack'));
        if (pack === undefined) continue;
        const index = await bytesOf(handle);
        // A drive's folder gives a file's bytes only as a whole
        const file = await pack.handle.getFile();
        packs.push(new Pack(index, file instanceof Blob ? file : new Blob([await file.arrayBuffer()])));
      }
      return packs;
    })();
    return this.packs;
  }

  private async bytes(path: string): Promise<Uint8Array | undefined> {
    const file = await findFile(this.dir, path);
    return file === undefined ? undefined : await bytesOf(file.handle);
  }

  private async text(path: string): Promise<string | undefined> {
    const bytes = await this.bytes(path);
    return bytes === undefined ? undefined : new TextDecoder().decode(bytes);
  }
}

/** An object the repo doesn't have. */
class MissingObject extends Error {
  constructor(id: string) {
    super(`the repo has no object ${id}`);
  }
}

// A pack and its index, version 2: the index's sorted ids, with each object's offset in the pack,
// and the next one's, which ends its bytes
class Pack {
  private readonly index: Uint8Array;
  private readonly file: Blob;
  private readonly count: number;
  private ends?: Map<number, number>;

  constructor(index: Uint8Array, file: Blob) {
    const view = new DataView(index.buffer, index.byteOffset, index.byteLength);
    if (view.getUint32(0) !== 0xff744f63 || view.getUint32(4) !== 2) {
      throw new Error('the repo has a pack index of a version other than 2');
    }
    this.index = index;
    this.file = file;
    this.count = view.getUint32(8 + 255 * 4);
  }

  offsetOf(id: string): number | undefined {
    const view = new DataView(this.index.buffer, this.index.byteOffset, this.index.byteLength);
    const first = parseInt(id.slice(0, 2), 16);
    let low = first === 0 ? 0 : view.getUint32(8 + (first - 1) * 4);
    let high = view.getUint32(8 + first * 4);
    const names = 8 + 256 * 4;
    while (low < high) {
      const mid = (low + high) >>> 1;
      const found = hex(this.index.subarray(names + mid * 20, names + mid * 20 + 20));
      if (found === id) {
        return this.offsetAt(mid);
      }
      if (found < id) low = mid + 1;
      else high = mid;
    }
    return undefined;
  }

  // The offset of the object the index has at `i`
  private offsetAt(i: number): number {
    const view = new DataView(this.index.buffer, this.index.byteOffset, this.index.byteLength);
    const offsets = 8 + 256 * 4 + this.count * 24;
    const offset = view.getUint32(offsets + i * 4);
    if ((offset & 0x80000000) === 0) {
      return offset;
    }
    const large = offsets + this.count * 4 + (offset & 0x7fffffff) * 8;
    return view.getUint32(large) * 2 ** 32 + view.getUint32(large + 4);
  }

  async read(offset: number, base: (id: string) => Promise<GitObject>): Promise<GitObject> {
    const end = this.endOf(offset);
    const bytes = new Uint8Array(await this.file.slice(offset, end).arrayBuffer());
    let at = 0;
    let byte = bytes[at++]!;
    const type = (byte >> 4) & 7;
    while (byte & 0x80) {
      byte = bytes[at++]!;
    }
    if (type === OFS_DELTA) {
      byte = bytes[at++]!;
      let back = byte & 0x7f;
      while (byte & 0x80) {
        byte = bytes[at++]!;
        back = (back + 1) * 128 + (byte & 0x7f);
      }
      const source = await this.read(offset - back, base);
      return { type: source.type, bytes: applyDelta(source.bytes, unzlibSync(bytes.subarray(at))) };
    }
    if (type === REF_DELTA) {
      const source = await base(hex(bytes.subarray(at, at + 20)));
      return { type: source.type, bytes: applyDelta(source.bytes, unzlibSync(bytes.subarray(at + 20))) };
    }
    const name = PACK_TYPES[type];
    if (name === undefined) {
      throw new Error(`the repo's pack has an object of type ${type} at ${offset}`);
    }
    return { type: name, bytes: unzlibSync(bytes.subarray(at)) };
  }

  // Where the object at `offset` ends: at the next object, or at the pack's checksum
  private endOf(offset: number): number {
    if (this.ends === undefined) {
      const offsets = Array.from({ length: this.count }, (_, i) => this.offsetAt(i)).sort((a, b) => a - b);
      this.ends = new Map(offsets.map((start, i) => [start, offsets[i + 1] ?? this.file.size - 20]));
    }
    const end = this.ends.get(offset);
    if (end === undefined) {
      throw new Error(`the repo's pack has no object at ${offset}`);
    }
    return end;
  }
}

// The object a delta makes of `source`: its copies of the source's bytes, and its own
function applyDelta(source: Uint8Array, delta: Uint8Array): Uint8Array {
  let at = 0;
  const size = () => {
    let value = 0;
    let shift = 0;
    let byte: number;
    do {
      byte = delta[at++]!;
      value += (byte & 0x7f) * 2 ** shift;
      shift += 7;
    } while (byte & 0x80);
    return value;
  };
  if (size() !== source.length) {
    throw new Error("a delta in the repo's pack doesn't fit its base");
  }
  const target = new Uint8Array(size());
  let out = 0;
  while (at < delta.length) {
    const op = delta[at++]!;
    if (op & 0x80) {
      let offset = 0;
      let length = 0;
      for (let i = 0; i < 4; i++) {
        if (op & (1 << i)) offset += delta[at++]! * 2 ** (8 * i);
      }
      for (let i = 0; i < 3; i++) {
        if (op & (1 << (4 + i))) length += delta[at++]! * 2 ** (8 * i);
      }
      length ||= 0x10000;
      target.set(source.subarray(offset, offset + length), out);
      out += length;
    } else if (op > 0) {
      target.set(delta.subarray(at, at + op), out);
      at += op;
      out += op;
    } else {
      throw new Error("a delta in the repo's pack has an instruction 0");
    }
  }
  if (out !== target.length) {
    throw new Error("a delta in the repo's pack makes an object of another size");
  }
  return target;
}

// A commit's tree, and its parents
const treeOf = ({ bytes }: GitObject): string => {
  const tree = /^tree ([0-9a-f]{40})$/m.exec(new TextDecoder().decode(bytes))?.[1];
  if (tree === undefined) throw new Error("a commit in the repo has no tree");
  return tree;
};

function parentsOf({ bytes }: GitObject): string[] {
  const text = new TextDecoder().decode(bytes);
  const header = text.slice(0, text.indexOf('\n\n'));
  return [...header.matchAll(/^parent ([0-9a-f]{40})$/gm)].map((match) => match[1]!);
}

/**
 * The config's sections, by their name as git writes them, such as `remote "origin"`, each with
 * its keys in lower case. A later value of a key replaces an earlier one, as git reads one value.
 */
function parseConfig(text: string): Map<string, Map<string, string>> {
  const sections = new Map<string, Map<string, string>>();
  let section: Map<string, string> | undefined;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/(^|\s)[#;].*$/, '').trim();
    const header = /^\[\s*([A-Za-z0-9.-]+)(?:\s+"((?:[^"\\]|\\.)*)")?\s*\]$/.exec(line);
    if (header !== null) {
      const name = header[2] === undefined ? header[1]!.toLowerCase() : `${header[1]!.toLowerCase()} "${header[2].replace(/\\(.)/g, '$1')}"`;
      section = sections.get(name) ?? new Map();
      sections.set(name, section);
      continue;
    }
    const pair = /^([A-Za-z][A-Za-z0-9-]*)\s*=\s*(.*)$/.exec(line);
    if (pair !== null && section !== undefined) {
      section.set(pair[1]!.toLowerCase(), unquote(pair[2]!));
    }
  }
  return sections;
}

const unquote = (value: string): string => (/^"(.*)"$/.exec(value)?.[1] ?? value).replace(/\\(.)/g, '$1');
