// A folder on disk, for the sharing tests: the FileSystemDirectoryHandle methods that a folder's
// driver uses (handles.ts), over node:fs, with the browser's errors and Chromium's blocklist of writes. Each user opens a handle of
// their own on the same path, and git works on the same files. A write goes to a hidden file that
// is renamed over the file on close, as Chromium swaps its copy in. A file's time is its mtime.

import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import type { FileHandle, FolderHandle } from '../../src/store/index.ts';

const error = (name: string, message: string) => new DOMException(message, name);

function checkName(name: string): void {
  if (name === '' || name === '.' || name === '..' || /[/\\]/.test(name)) {
    throw new TypeError(`Name is not allowed: ${JSON.stringify(name)}`);
  }
}

// Chromium's blocklist of writes, which refuses a page a handle it may create in a repo's hooks,
// config or submodules, wherever the repo is (chrome_file_system_access_permission_context.cc)
const BLOCKED_WRITES = [['.git', 'hooks'], ['.git', 'config'], ['.git', 'modules']];

function checkWrite(path: string): void {
  const parts = path.toLowerCase().split(/[/\\]/);
  if (BLOCKED_WRITES.some(([dir, name]) => parts.some((part, i) => part === dir && parts[i + 1] === name))) {
    throw error('SecurityError', 'An attempt was made to break through the security policy of the user agent.');
  }
}

// What is at `path`: a file, a folder, or nothing
async function kindOf(path: string): Promise<'file' | 'directory' | undefined> {
  try {
    return (await stat(path)).isDirectory() ? 'directory' : 'file';
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
      return undefined;
    }
    throw err;
  }
}

let writes = 0;

class DiskFileHandle implements FileHandle {
  readonly kind = 'file' as const;
  readonly name: string;
  private readonly path: string;

  constructor(path: string) {
    this.path = path;
    this.name = basename(path);
  }

  async getFile(): Promise<File> {
    if ((await kindOf(this.path)) !== 'file') {
      throw error('NotFoundError', `${this.name} isn't there`);
    }
    const { mtimeMs } = await stat(this.path);
    return new File([await readFile(this.path)], this.name, { lastModified: Math.trunc(mtimeMs) });
  }

  async createWritable() {
    const chunks: Uint8Array[] = [];
    return {
      write: async (data: Uint8Array) => {
        chunks.push(data.slice());
      },
      close: async () => {
        const swap = join(this.path, '..', `.${this.name}.${++writes}.crswap`);
        await writeFile(swap, Buffer.concat(chunks));
        await rename(swap, this.path);
      },
      abort: async () => {},
    };
  }
}

class DiskFolderHandle implements FolderHandle {
  readonly kind = 'directory' as const;
  readonly name: string;
  private readonly path: string;

  constructor(path: string) {
    this.path = path;
    this.name = basename(path);
  }

  async *values(): AsyncIterable<FolderHandle | FileHandle> {
    await this.check();
    for (const entry of await readdir(this.path, { withFileTypes: true })) {
      const path = join(this.path, entry.name);
      yield entry.isDirectory() ? new DiskFolderHandle(path) : new DiskFileHandle(path);
    }
  }

  async getDirectoryHandle(name: string, { create = false }: { create?: boolean } = {}): Promise<FolderHandle> {
    await this.check();
    checkName(name);
    const path = join(this.path, name);
    if (create) {
      checkWrite(path);
    }
    const kind = await kindOf(path);
    if (kind === 'file') {
      throw error('TypeMismatchError', `${name} is a file`);
    }
    if (kind === undefined) {
      if (!create) {
        throw error('NotFoundError', `${name} isn't there`);
      }
      await mkdir(path);
    }
    return new DiskFolderHandle(path);
  }

  async getFileHandle(name: string, { create = false }: { create?: boolean } = {}): Promise<FileHandle> {
    await this.check();
    checkName(name);
    const path = join(this.path, name);
    if (create) {
      checkWrite(path);
    }
    const kind = await kindOf(path);
    if (kind === 'directory') {
      throw error('TypeMismatchError', `${name} is a folder`);
    }
    if (kind === undefined) {
      if (!create) {
        throw error('NotFoundError', `${name} isn't there`);
      }
      await writeFile(path, new Uint8Array());
    }
    return new DiskFileHandle(path);
  }

  async removeEntry(name: string, { recursive = false }: { recursive?: boolean } = {}): Promise<void> {
    await this.check();
    const path = join(this.path, name);
    const kind = await kindOf(path);
    if (kind === undefined) {
      throw error('NotFoundError', `${name} isn't there`);
    }
    if (kind === 'directory' && !recursive && (await readdir(path)).length > 0) {
      throw error('InvalidModificationError', `${name} isn't empty`);
    }
    await rm(path, { recursive: true });
  }

  async queryPermission(): Promise<PermissionState> {
    return 'granted';
  }

  // Chromium's error for each call of a handle whose folder was moved or deleted
  private async check(): Promise<void> {
    if ((await kindOf(this.path)) !== 'directory') {
      throw error('NotFoundError', 'A requested file or directory could not be found at the time an operation was processed.');
    }
  }
}

/** The folder on disk at `path`, as a user's picker gives it. Each call gives another handle on it. */
export const diskFolder = (path: string): FolderHandle => new DiskFolderHandle(path);
