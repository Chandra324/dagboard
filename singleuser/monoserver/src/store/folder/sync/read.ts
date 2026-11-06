// A folder's sync, its first steps (sync.ts): the library's name, and what the folder and the working copy hold.

import type { BundleSearchMetadata } from '@microquant/contracts/bundles';
import { lockedBrickIds } from '@microquant/contracts/dgb';
import { DagResultsSchema } from '@microquant/contracts/shared/dag';
import { DagboardSchema } from '@microquant/contracts/shared/dagboard';
import { FunctionInfoSchema } from '@microquant/contracts/shared/faasd';
import { AppearanceSchema, UserSettingsSchema } from '@microquant/contracts/shared/settings';
import {
  MANIFEST_FILE, readPackageFile, REPO_WIDGETS, sha256Hex, widgetFilesSha256, widgetFolder, type WidgetPin,
} from '@microquant/contracts/widget-packages';
import { invalid, sha256 } from '../../../bundles/files.ts';
import { APPEARANCE, USER_SETTINGS } from '../../../bundles/format.ts';
import {
  brickOfPath, brickPath, committedResults, decode, dgbPath, isBrickFile, isLibraryName, LIBRARY_STYLE, libraryOf, LOCK, metadataPath, PYPROJECT,
  readDgbFile, readLock, readOwnWidget, readPyproject, readSettingFile, readSnapshotFile, refOf, REPO_APPEARANCE, REPO_USER_SETTINGS, repoBrickIds,
  repoSnapshotPath, repoWidgetName, titleOf,
} from '../../../bundles/repo.ts';
import { readSourcesFile, REPO_SOURCES, SOURCES, storedSources } from '../../../bundles/sources.ts';
import { DAGBOARD, SETTINGS_ID, SNAPSHOT, stored, withBrowserStyles } from '../../../bundles/workspace.ts';
import { sameBytes } from '../../../bytes.ts';
import { FUNCTION_INFO } from '../../../registry/registry.ts';
import { isOwnManifest } from '../../../widgets/created.ts';
import { storedWidget, WIDGET_TYPE, widgetKey } from '../../../widgets/installed.ts';
import type { ObjectRecord } from '../../driver.ts';
import { bytesOf, findFile, ignored, listFiles, present, writeFile, type FileState, type FolderFile } from '../handles.ts';
import { alsoNaming, DAGBOARDS, DATA, fatal, fold, foldersOf, librariesText, newer, PACKAGES, type Part, type Remote, SNAPSHOTS, SyncState } from './state.ts';

export abstract class SyncReader extends SyncState {
  // ** The library ** //

  // The library's name, from the user's settings and pyproject.toml, as the comment at the top says,
  // the package's files moved when the app renamed it, and the dagboards' and bricks' last states
  // forgotten where they named the old one
  protected async chooseLibrary(): Promise<void> {
    const { folder, workingCopy } = this.o;
    const user = await workingCopy.get(USER_SETTINGS, SETTINGS_ID);
    const own = user && stored(UserSettingsSchema, USER_SETTINGS, user.object);
    this.localLibrary = libraryOf(own, this.appLibraries);
    this.committed = committedResults(own);
    const file = await findFile(folder, PYPROJECT);
    const blob = file && (await this.stat(file));
    if (file !== undefined && blob !== undefined) {
      this.pyproject = { file, blob };
      try {
        this.pyproject.text = decode(PYPROJECT, new Uint8Array(await blob.arrayBuffer()));
        const { name } = readPyproject(this.pyproject.text);
        if (!isLibraryName(name, this.appLibraries)) {
          throw invalid(`${PYPROJECT} names the library ${JSON.stringify(name)}, which isn't a Python identifier, or is one of the app's libraries`);
        }
        this.pyproject.library = name;
      } catch (err) {
        fatal(err);
        this.skip(PYPROJECT);
      }
    }
    const last = this.base.get(PYPROJECT)?.meta;
    const named = this.pyproject?.library;
    this.library = this.localLibrary;
    if (named !== undefined && named !== this.localLibrary && named !== last) {
      // The folder renamed it: it wins, unless the app renamed it too, later. Settings that name no
      // library have the default, which a folder's own name replaces.
      const explicit = own?.siteAppearance?.styles?.[LIBRARY_STYLE] !== undefined;
      const appTime = this.localLibrary !== last && explicit ? Date.parse(user?.metadata.mtimeUtc ?? '') || 0 : 0;
      this.library = appTime > this.pyproject!.blob.lastModified ? this.localLibrary : named;
    }
    this.relabel = (last !== undefined && last !== this.library) || (named !== undefined && named !== this.library);
    this.ids = repoBrickIds(this.library, this.appLibraries);
    this.readIds = alsoNaming(this.ids, [last, named].filter((name) => name !== undefined && name !== this.library && isLibraryName(name, this.appLibraries)) as string[]);
    if (last !== undefined && last !== this.library) {
      // The bricks' last states were under the old name: they merge as a first sync's do
      const forget = [...this.base.keys()].filter((path) => path.startsWith(`${last}/`));
      await this.record([], forget);
      forget.forEach((path) => this.base.delete(path));
    }
    if (named !== undefined && named !== this.library) {
      await this.moveLibrary(named, this.library);
    }
  }

  // The package's files, moved from the folder of its old name to its new one: a file the new one
  // has already stays where it is, and is skipped
  private async moveLibrary(from: string, to: string): Promise<void> {
    const { folder } = this.o;
    for (const file of await listFiles(folder, from, true)) {
      const path = `${to}/${file.path.slice(from.length + 1)}`;
      const blob = await this.stat(file);
      if (blob === undefined) {
        continue;
      }
      this.check();
      try {
        if ((await findFile(folder, path)) !== undefined) {
          throw invalid(`${path} is there already`);
        }
        await writeFile(folder, path, new Uint8Array(await blob.arrayBuffer()));
        await file.parent.removeEntry(file.handle.name);
      } catch (err) {
        fatal(err);
        this.skip(file.path);
        continue;
      }
      this.report.written.push(path);
      this.report.removed.push(file.path);
    }
    await this.removeEmpty(from);
  }

  // ** Reading both sides ** //

  // The folder's files where the repo keeps them, its lock, and its conflict copies. A folder that
  // isn't there anymore stops the sync, before and after its listing, since its listing would be
  // empty: it was moved or deleted, and the working copy keeps the workspace.
  protected async readFolder(): Promise<void> {
    const { folder } = this.o;
    await present(folder);
    const lock = await findFile(folder, LOCK);
    const blob = lock && (await this.stat(lock));
    if (blob !== undefined) {
      this.lock = new Uint8Array(await blob.arrayBuffer());
      try {
        const lock = readLock(this.lock);
        this.locked = new Map((lock.widgets ?? []).map((pin) => [pin.name, pin]));
        this.folderPins = lock.commits ?? [];
        this.folderEnvironment = lock.environment;
      } catch (err) {
        newer(folder, err);
        this.skip(LOCK);
      }
    }
    // The dagboards' files name a git library's brick by its library at the commit this lock gives it
    this.readIds = lockedBrickIds(this.readIds, this.folderPins);
    this.lockMoved = librariesText(this.folderPins) !== (this.base.get(LOCK)?.meta ?? '');
    // An upgrade's copies are in the report already
    this.conflictCopies = (await listFiles(folder, 'conflicts', true)).length - this.report.conflicts.length;
    // dagboards/ first, so that the results kept with a dagboard come before its snapshot elsewhere
    const [widgets, packages, ...lists] = await Promise.all([
      listFiles(folder, REPO_WIDGETS.slice(0, -1), true), listFiles(folder, PACKAGES.slice(0, -1), true),
      listFiles(folder, 'dagboards'), listFiles(folder, SNAPSHOTS.slice(0, -1)), listFiles(folder, '.dagboard/settings'), listFiles(folder, this.library, true),
      listFiles(folder, 'data', true), findFile(folder, REPO_SOURCES).then((file) => (file === undefined ? [] : [file])),
    ]);
    await present(folder);
    // Each folder as the folder spells it, from every file listed, those the sync leaves alone too,
    // such as the package's __init__.py files, which keep a folder whose bricks went
    for (const file of [...widgets, ...packages, ...lists.flat()]) {
      foldersOf(file.path).forEach((path) => this.folders.set(fold(path), (this.folders.get(fold(path)) ?? new Set()).add(path)));
    }
    for (const file of lists.flat()) {
      const path = this.keyOf(file.path);
      const found = path === undefined ? undefined : this.remotes.get(path);
      if (path === undefined || found !== undefined) {
        if (found !== undefined) {
          found.other = file;
        }
        continue;
      }
      const blob = await this.stat(file);
      // The browser makes a file empty before writing it, so an empty one that wasn't synced is a
      // write stopped half-way, and isn't there yet. A data file can be empty, so it stays.
      if (blob === undefined || (blob.size === 0 && !path.startsWith(DATA) && !this.base.has(path))) {
        continue;
      }
      const remote: Remote = { file, blob };
      this.remotes.set(path, remote);
      const base = this.base.get(path);
      const dagboard = path.startsWith(DAGBOARDS);
      if (base !== undefined && file.path === this.placeOf(path) && base.lastModified === blob.lastModified && base.size === blob.size
        && !(dagboard && (this.relabel || this.lockMoved))) {
        remote.hash = base.hash;
      } else {
        await this.read(path, remote);
      }
    }
    await this.readWidgets(widgets);
    await this.readPackages(packages);
  }

  // Each widget's folder, `widgets/<type>/` with its widget.json, as one path, with all its files,
  // whose latest change and total size are its state: the folder's other files, such as its src/,
  // count there too, though only its widget's change it. A folder without one is the folder's own.
  private async readWidgets(files: FolderFile[]): Promise<void> {
    const folders = new Map<string, FolderFile[]>();
    for (const file of files) {
      const path = file.path.split('/').slice(0, 2).join('/') + '/';
      if (this.keyOf(path) === path) {
        folders.set(path, [...(folders.get(path) ?? []), file]);
      }
    }
    for (const [path, found] of folders) {
      const manifest = found.find((file) => file.path === `${path}${MANIFEST_FILE}`);
      if (manifest === undefined) {
        continue;
      }
      const blob = await this.folderState(found, manifest);
      if (blob === undefined) {
        this.leave(path);
        continue;
      }
      // An empty widget.json that wasn't synced is a write stopped half-way, as a file's is
      if (blob.empty && !this.base.has(path)) {
        continue;
      }
      const remote: Remote = { file: manifest, blob, files: found };
      this.remotes.set(path, remote);
      const base = this.base.get(path);
      if (base !== undefined && base.lastModified === blob.lastModified && base.size === blob.size) {
        remote.hash = base.hash;
      } else {
        await this.read(path, remote);
      }
    }
  }

  // A widget's folder's state: its files' latest change and their total size, with its widget.json's
  // contents, and whether that's empty. Undefined when one of them can't be read.
  protected async folderState(files: FolderFile[], manifest: FolderFile): Promise<(FileState & { empty: boolean }) | undefined> {
    const states = await Promise.all(files.map((file) => this.stat(file)));
    if (states.some((state) => state === undefined)) {
      return undefined;
    }
    const own = states[files.indexOf(manifest)]!;
    return {
      lastModified: Math.max(...states.map((state) => state!.lastModified)), size: states.reduce((sum, state) => sum + state!.size, 0),
      arrayBuffer: () => own.arrayBuffer(), empty: own.size === 0,
    };
  }

  // The package files an earlier release kept, `.dagboard/widgets/<name>.tgz`, each read as its
  // widget, by its widget's folder, where it goes. One whose widget's folder the folder has already
  // goes as that folder's other copy. A file elsewhere there is the folder's own.
  private async readPackages(files: FolderFile[]): Promise<void> {
    for (const file of files) {
      const name = repoWidgetName(file.path);
      if (name === undefined) {
        continue;
      }
      this.packages.add(file.path);
      const blob = await this.stat(file);
      if (blob === undefined || (blob.size === 0 && !this.base.has(file.path))) {
        continue;
      }
      let part: Part & { kind: 'widget' };
      try {
        const bytes = new Uint8Array(await blob.arrayBuffer());
        const { pin, size, pkg } = await readPackageFile(bytes);
        if (pin.name !== name) {
          throw invalid(`${file.path} holds the widget package ${pin.name}, which an earlier release kept in ${PACKAGES}${pin.name}.tgz`);
        }
        // With the reference the lock gives it, when the lock pins this file
        const locked = this.locked.get(pin.name);
        const ref = locked?.version === pin.version && locked.sha256 === pin.sha256 ? locked.ref : undefined;
        part = { kind: 'widget', pkg, pin, size, file: bytes, ...(ref !== undefined && { ref }), ...(isOwnManifest(pkg.manifest) && { own: true }) };
      } catch (err) {
        fatal(err);
        this.skip(file.path);
        continue;
      }
      const path = widgetFolder(part.pkg.manifest.widget.subType);
      const found = this.remotes.get(path);
      if (found !== undefined) {
        found.other = file;
        continue;
      }
      this.remotes.set(path, { file, blob, part, bytes: part.file, contents: new Map([[file.path, part.file]]), hash: await this.hashOf(part) });
    }
  }

  // The path a folder's file is synced by: its own, but for a snapshot, which is by its place in
  // `.dagboard/snapshots/` wherever it's kept. Undefined for a file the repo doesn't keep there.
  protected keyOf(path: string): string | undefined {
    if (path.startsWith(DAGBOARDS)) {
      const title = path.endsWith('.dgb') ? undefined : titleOf(path);
      // A .dgb file is checked as it's read, so a misnamed one is skipped rather than left out
      return path.endsWith('.dgb') ? path : title === undefined ? undefined : repoSnapshotPath(title);
    }
    if (path.startsWith(SNAPSHOTS)) {
      return titleOf(path) === undefined ? undefined : path;
    }
    if (path.startsWith(`${this.library}/`)) {
      return brickOfPath(path.slice(this.library.length + 1)) === undefined ? undefined : path;
    }
    if (path.startsWith(REPO_WIDGETS)) {
      // A widget's folder, which is synced as one
      return /^widgets\/[^/]+\/$/.test(path) ? path : undefined;
    }
    return path === REPO_USER_SETTINGS || path === REPO_APPEARANCE || path === REPO_SOURCES || path.startsWith(DATA) ? path : undefined;
  }

  // The file's contents as of `stat`, and what they hold: false for one that can't be read
  protected async read(path: string, remote: Remote): Promise<boolean> {
    if (remote.part !== undefined || remote.skipped) {
      return !remote.skipped;
    }
    try {
      const bytes = new Uint8Array(await remote.blob.arrayBuffer());
      const part = remote.files === undefined ? await this.readFile(path, remote.file.path, bytes) : await this.readWidget(path, remote, bytes);
      remote.bytes = bytes;
      remote.part = part;
      remote.hash = await this.hashOf(part);
      remote.stale = this.relabel && part.kind === 'dagboard' && !sameBytes(this.partBytes(part), bytes);
      return true;
    } catch (err) {
      fatal(err);
      remote.skipped = true;
      this.skip(remote.files === undefined ? remote.file.path : path);
      return false;
    }
  }

  // What a folder's file holds. Throws for one that can't be read.
  protected async readFile(path: string, place: string, bytes: Uint8Array): Promise<Part> {
    if (path.startsWith(DAGBOARDS)) {
      const { id, dagboard, searchMetadata } = readDgbFile(place, bytes, this.readIds, this.o.now());
      return { kind: 'dagboard', id, dagboard, searchMetadata };
    }
    if (path.startsWith(SNAPSHOTS)) {
      const { title, snapshot } = readSnapshotFile(place, bytes);
      return { kind: 'snapshot', id: title, snapshot };
    }
    if (path.startsWith(DATA)) {
      return { kind: 'data', path: path.slice(DATA.length), bytes };
    }
    if (path === REPO_SOURCES) {
      return { kind: 'sources', sources: readSourcesFile(bytes) };
    }
    if (path === REPO_USER_SETTINGS || path === REPO_APPEARANCE) {
      const setting = readSettingFile(path, bytes);
      if (setting.id !== SETTINGS_ID) {
        throw invalid(`${path} holds the settings kept under ${JSON.stringify(setting.id)}, and the app keeps its own under ${SETTINGS_ID}`);
      }
      // Whatever the file says of this browser's export reminder, the browser's stays
      return setting.kind === 'user' ? { ...setting, userSettings: withBrowserStyles(setting.userSettings) } : setting;
    }
    return { kind: 'brick', name: brickOfPath(path.slice(this.library.length + 1))!, code: decode(path, bytes) };
  }

  // A widget's folder, from its widget.json's bytes and the files it names, packed as the app
  // installs it, with the reference the lock gives its files. Throws for one that can't be read.
  private async readWidget(path: string, remote: Remote, manifest: Uint8Array): Promise<Part> {
    const named = new Set<string>();
    try {
      const { script, stylesheet } = JSON.parse(new TextDecoder().decode(manifest)) as Record<string, unknown>;
      [script, stylesheet].forEach((name) => typeof name === 'string' && named.add(`${path}${name}`));
    } catch {
      // readOwnWidget says why
    }
    const contents = new Map([[remote.file.path, manifest]]);
    for (const file of remote.files!) {
      if (named.has(file.path)) {
        contents.set(file.path, await bytesOf(file.handle));
      }
    }
    const { pin, size, pkg, file, own } = await readOwnWidget(contents, path);
    remote.contents = contents;
    const locked = this.locked.get(pin.name);
    const ref = locked?.ref !== undefined && locked.version === pin.version && locked.sha256 === (await widgetFilesSha256(pkg)) ? locked.ref : undefined;
    return { kind: 'widget', pkg, pin, size, file, ...(ref !== undefined && { ref }), ...(own === true && { own }) };
  }

  // The working copy's objects and data files that the repo keeps
  protected async readWorkingCopy(): Promise<void> {
    const copy = this.o.workingCopy;
    const [dagboards, snapshots, functions, user, appearance, sources, data, structs] = await Promise.all([
      copy.list(DAGBOARD), copy.list(SNAPSHOT), copy.list(FUNCTION_INFO), copy.get(USER_SETTINGS, SETTINGS_ID), copy.get(APPEARANCE, SETTINGS_ID),
      copy.get(SOURCES.type, SOURCES.id), copy.dataFiles(), copy.list(WIDGET_TYPE),
    ]);
    for (const record of dagboards) {
      await this.addRecord(dgbPath(record.id), record, true, () => {
        const dagboard = stored(DagboardSchema, DAGBOARD, record.object);
        return dagboard && { kind: 'dagboard', id: record.id, dagboard, searchMetadata: record.metadata.searchMetadata as BundleSearchMetadata | null ?? null };
      });
    }
    for (const record of snapshots) {
      await this.addRecord(repoSnapshotPath(record.id), record, false, () => {
        const snapshot = stored(DagResultsSchema, SNAPSHOT, record.object);
        return snapshot && { kind: 'snapshot', id: record.id, snapshot };
      });
    }
    for (const record of functions) {
      let path: string;
      try {
        path = brickPath(this.library, record.id);
      } catch {
        this.skip(`_private/${record.id}`);
        continue;
      }
      await this.addRecord(path, record, true, () => {
        const info = stored(FunctionInfoSchema, FUNCTION_INFO, record.object);
        if (info?.metadata !== undefined) {
          this.metadata.set(record.id, info.metadata);
        }
        return info && { kind: 'brick', name: record.id, code: info.code };
      });
    }
    if (user !== undefined) {
      await this.addRecord(REPO_USER_SETTINGS, user, false, () => {
        const userSettings = stored(UserSettingsSchema, USER_SETTINGS, user.object);
        return userSettings && { kind: 'user', id: SETTINGS_ID, userSettings: withBrowserStyles(userSettings) };
      });
    }
    if (appearance !== undefined) {
      await this.addRecord(REPO_APPEARANCE, appearance, false, () => {
        const look = stored(AppearanceSchema, APPEARANCE, appearance.object);
        return look && { kind: 'appearance', id: SETTINGS_ID, appearance: look };
      });
    }
    if (sources !== undefined) {
      await this.addRecord(REPO_SOURCES, sources, false, () => ({ kind: 'sources', sources: storedSources(sources.object) }));
    }
    // The widget packages, each by its widget's folder, and left alone when its file isn't the one
    // its pin names
    const prefix = widgetKey('').id;
    for (const record of structs.filter(({ id }) => id.startsWith(prefix))) {
      let part: Part & { kind: 'widget' };
      try {
        const { record: { name, version, sha256, size, ref, own }, file } = storedWidget(record.object, record.id);
        const { pkg } = await readPackageFile(file);
        const from = own === true ? undefined : refOf({ name, version }, ref);
        part = { kind: 'widget', pkg, pin: { name, version, sha256 }, size, file, ...(from !== undefined && { ref: from }), ...(own === true && { own }) };
      } catch {
        this.skip(record.id);
        continue;
      }
      const path = widgetFolder(part.pkg.manifest.widget.subType);
      await this.addRecord(path, record, true, () => part);
      // Checked once it changes: the file the last sync wrote was
      const local = this.locals.get(path);
      if (local !== undefined && local.hash !== this.base.get(path)?.hash && (await sha256Hex(part.file)) !== part.pin.sha256) {
        this.locals.delete(path);
        this.leave(path);
      }
    }
    for (const { path: name, bytes } of data) {
      if (name.split('/').some(ignored)) {
        continue;
      }
      const part: Part = { kind: 'data', path: name, bytes };
      this.locals.set(`${DATA}${name}`, { part: () => part, hash: await sha256(bytes) });
    }
  }

  // A record as the part it holds, which is encoded only when it changed since the last sync,
  // unless `eager`: the derived files need dagboards and bricks. A record that holds no part, or
  // one the repo refuses, is left alone.
  private async addRecord(path: string, record: ObjectRecord, eager: boolean, decode: () => Part | undefined): Promise<void> {
    const base = this.base.get(path);
    const unchanged = base?.object !== undefined && base.object === record.metadata.hash && !(path.startsWith(DAGBOARDS) && this.relabel);
    let part: Part | undefined;
    const decoded = (): Part => {
      part ??= decode();
      if (part === undefined) {
        throw invalid(`${path} holds nothing the repo keeps`);
      }
      return part;
    };
    let hash: string;
    try {
      if (unchanged) {
        hash = base.hash;
        if (eager) {
          decoded();
        }
      } else {
        hash = await this.hashOf(decoded());
      }
    } catch {
      this.leave(path);
      return;
    }
    this.locals.set(path, { key: { type: record.type, id: record.id }, record, part: decoded, hash, time: Date.parse(record.metadata.mtimeUtc ?? '') || 0 });
  }

  // The widgets an earlier release kept as package files, `.dagboard/widgets/<name>.tgz`, by their
  // folders: the last sync's state of a package's file is its folder's, where a side didn't change
  // it since, so the folder's file comes in, or the working copy's widget goes, as a change does,
  // and the widget's folder replaces the file. A file that can't be read leaves its widget alone.
  protected async movePackages(): Promise<void> {
    const widgets = new Map<string, string>();
    for (const [path, local] of this.locals) {
      if (path.startsWith(REPO_WIDGETS)) {
        widgets.set((local.part() as { pin: WidgetPin }).pin.name, path);
      }
    }
    this.remotes.forEach((remote, path) => {
      if (remote.files === undefined && remote.part?.kind === 'widget') {
        widgets.set(remote.part.pin.name, path);
      }
    });
    for (const [file, last] of this.base) {
      const path = file.startsWith(PACKAGES) ? widgets.get(repoWidgetName(file) ?? '') : undefined;
      if (path === undefined || this.base.has(path)) {
        continue;
      }
      const local = this.locals.get(path);
      const remote = this.remotes.get(path);
      if (this.packages.has(file) && remote?.file.path !== file && remote?.other?.path !== file) {
        this.leave(path);
        continue;
      }
      // The folder's file is unchanged when its size and time are, or else its contents: the
      // earlier release recorded their SHA-256, so a copy that only gave it a new time is too
      const unchanged = remote !== undefined && ((remote.blob.lastModified === last.lastModified && remote.blob.size === last.size)
        || (remote.file.path === file && remote.bytes !== undefined && (await sha256(remote.bytes)) === last.hash));
      const hash = local !== undefined && local.record?.metadata.hash === last.object ? local.hash : unchanged ? remote.hash : undefined;
      if (hash !== undefined) {
        this.base.set(path, { ...last, path, hash });
      }
    }
  }

  // The last syncs' states of the package files an earlier release kept that are gone now
  protected async forgetPackages(): Promise<void> {
    const gone = [...this.recorded.keys()].filter((path) => path.startsWith(PACKAGES) && (!this.packages.has(path) || this.report.removed.includes(path)));
    if (gone.length > 0) {
      await this.record([], gone);
    }
  }

  // The package's modules that aren't bricks, which the working copy never had: the folder's own.
  // One that `.dagboard/bricks/` describes is a brick another device synced, such as `_helper`,
  // which the app saves under a name bridge-core doesn't find as a brick.
  protected async leaveHelpers(): Promise<void> {
    for (const [path, remote] of this.remotes) {
      if (path.startsWith(`${this.library}/`) && !this.locals.has(path) && !this.base.has(path) && (await this.read(path, remote))) {
        const { name, code } = remote.part as { name: string; code: string };
        if (!isBrickFile(path.slice(this.library.length + 1), code) && (await findFile(this.o.folder, metadataPath(name))) === undefined) {
          this.remotes.delete(path);
        }
      }
    }
  }
}
