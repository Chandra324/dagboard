// A folder's sync, the steps that do what it decided (sync.ts): bring changes in, write and remove files, and record the states.

import { create } from '@bufbuild/protobuf';
import { widgetCatalog } from '@microquant/contracts/ai';
import { gitReferenceText, lockedBrickIds } from '@microquant/contracts/dgb';
import { newestEnvironmentRelease, packedPin, type PackedCommit, type PinnedCommit } from '@microquant/contracts/repo-layout';
import { DagResultsSchema } from '@microquant/contracts/shared/dag';
import { DagboardSchema, type Dagboard } from '@microquant/contracts/shared/dagboard';
import { FunctionInfoSchema, type FunctionMetadata } from '@microquant/contracts/shared/faasd';
import { AppearanceSchema, UserSettingsSchema } from '@microquant/contracts/shared/settings';
import { MANIFEST_FILE, widgetFolder, widgetFolderFiles } from '@microquant/contracts/widget-packages';
import { compare, invalid, sha256 } from '../../../bundles/files.ts';
import { APPEARANCE, USER_SETTINGS } from '../../../bundles/format.ts';
import {
  brickPath, GITIGNORE, gitignoreText, INIT, initPaths, LOCK, lockedWidget, lockFile, metadataBrick, metadataFile, metadataPath, PINNED_PACK, PYPROJECT,
  pyprojectText, README, readLock, readMetadataFile, readmeText, REPO_USER_SETTINGS, withLibraryName, type LockedWidget, type ReadmeContents,
} from '../../../bundles/repo.ts';
import { SOURCES, sourcesObject } from '../../../bundles/sources.ts';
import { any, DAGBOARD, SETTINGS_ID, SNAPSHOT, stored, withBrowserStyles, withLibrary } from '../../../bundles/workspace.ts';
import { sameBytes } from '../../../bytes.ts';
import { FUNCTION_INFO } from '../../../registry/registry.ts';
import { widgetKey, widgetObject } from '../../../widgets/installed.ts';
import type { DataFile, ObjectKey, Put } from '../../driver.ts';
import { prepareRecord, type SaveRequest } from '../../object-store.ts';
import type { SyncedFile } from '../device.ts';
import { bytesOf, findFile, listFiles, writeFile, type FileState } from '../handles.ts';
import { DAGBOARDS, DATA, fatal, foldersOf, librariesText, type Local, METADATA, type Part } from './state.ts';
import { SyncPlanner } from './plan.ts';

export abstract class SyncWriter extends SyncPlanner {
  // Whether the folder's pack carried a commit that the workspace refused
  private refusedPins = false;

  // ** Doing it ** //

  // The folder's changes, in one commit, with the library's name when the folder renamed it, unless
  // another tab has changed one of them since the sync read it: then they wait for the next sync,
  // which finds both changes
  protected async bringIn(): Promise<void> {
    const pulls: string[] = [];
    const removals: string[] = [];
    this.plan.forEach((outcome, path) => {
      if (outcome === 'pull') {
        pulls.push(path);
      } else if (outcome === 'removeLocal' || outcome === 'removeBoth') {
        removals.push(path);
      }
    });
    const renamed = this.library !== this.localLibrary && !pulls.includes(REPO_USER_SETTINGS);
    if (pulls.length + removals.length === 0 && !renamed) {
      return;
    }
    const puts: (Put & { path?: string })[] = [];
    const data: DataFile[] = [];
    const { types, names } = this.widgetsKept([...pulls, ...removals]);
    const replaced: ObjectKey[] = [];
    for (const path of [...pulls]) {
      const remote = this.remotes.get(path)!;
      try {
        if (!(await this.read(path, remote))) {
          throw invalid(`${path} can't be read`);
        }
        const part = remote.part!;
        if (part.kind === 'widget') {
          const { pin: { name }, pkg: { manifest: { widget: { subType } } } } = part;
          const owner = types.get(subType);
          if (owner !== undefined && owner !== name) {
            throw invalid(`${path}: its widget's type, ${subType}, is ${owner === '' ? "a built-in widget's" : `${owner}'s, which is installed`}`);
          }
          const other = names.get(name);
          if (other !== undefined && other !== subType) {
            throw invalid(`${path}: its package, ${name}, is the widget ${other}'s, which is installed`);
          }
          types.set(subType, name);
          names.set(name, subType);
        }
        const save = await this.save(remote.part!, this.locals.get(path));
        if ('bytes' in save) {
          data.push(save);
        } else {
          const record = await prepareRecord(save, { registry: this.o.registry, author: this.o.author, now: this.o.now() });
          // A widget whose type changed is another path's object, and another package in a widget's
          // folder replaces the one the working copy has there
          const kept = [...this.locals.values()].some(({ key }) => key?.type === record.type && key.id === record.id);
          puts.push({ record, ifAbsent: !kept, path });
          const local = this.locals.get(path)?.key;
          if (local !== undefined && local.id !== record.id) {
            replaced.push(local);
          }
        }
      } catch (err) {
        fatal(err);
        pulls.splice(pulls.indexOf(path), 1);
        this.leave(path);
      }
    }
    // The folder's name for the library, in the user's settings
    const user = renamed ? await this.o.workingCopy.get(USER_SETTINGS, SETTINGS_ID) : undefined;
    if (renamed) {
      const own = user && stored(UserSettingsSchema, USER_SETTINGS, user.object);
      const save: SaveRequest = { type: USER_SETTINGS, id: SETTINGS_ID, object: any(UserSettingsSchema, USER_SETTINGS, withLibrary(own ?? create(UserSettingsSchema), this.library)) };
      puts.push({ record: await prepareRecord(save, { registry: this.o.registry, author: this.o.author, now: this.o.now() }), ifAbsent: user === undefined });
    }
    if (pulls.length + removals.length === 0 && !renamed) {
      return;
    }
    const deletes = [...removals.map((path) => this.locals.get(path)!.key!), ...replaced]
      .filter(({ type, id }) => !puts.some(({ record }) => record.type === type && record.id === id));
    this.check();
    const result = await this.o.commit(async () => {
      for (const path of [...pulls, ...removals]) {
        const local = this.locals.get(path);
        if (local?.key !== undefined && (await this.o.workingCopy.get(local.key.type, local.key.id))?.metadata.hash !== local.record?.metadata.hash) {
          return undefined;
        }
      }
      if (renamed && (await this.o.workingCopy.get(USER_SETTINGS, SETTINGS_ID))?.metadata.hash !== user?.metadata.hash) {
        return undefined;
      }
      if (data.length > 0) {
        const files = new Map((await this.o.workingCopy.dataFiles()).map(({ path, bytes }) => [`${DATA}${path}`, bytes]));
        for (const { path } of data) {
          const now = files.get(`${DATA}${path}`);
          if ((now && (await sha256(now))) !== this.locals.get(`${DATA}${path}`)?.hash) {
            return undefined;
          }
        }
      }
      return { puts: puts.map(({ record, ifAbsent }) => ({ record, ifAbsent })), deletes, data };
    });
    if (result === undefined || !result.ok) {
      this.report.deferred = true;
      pulls.forEach((path) => this.plan.set(path, 'leave'));
      removals.forEach((path) => this.plan.set(path, 'leave'));
      return;
    }
    result.saved.forEach((key) => this.o.heard({ event: 'update', ...key }));
    result.deleted.forEach((key) => this.o.heard({ event: 'delete', ...key }));
    const objects = new Map(puts.filter(({ path }) => path !== undefined).map(({ record, path }) => [path!, record.metadata.hash]));
    const files: SyncedFile[] = pulls.map((path) => {
      const remote = this.remotes.get(path)!;
      this.synced.set(path, remote.part!);
      return this.state(path, remote.hash!, remote.blob, objects.get(path));
    });
    await this.record(files, removals);
    this.report.imported.push(...pulls.map((path) => (this.remotes.get(path)!.files === undefined ? this.remotes.get(path)!.file.path : path)));
    this.report.deleted.push(...removals);
  }

  // The save, or the data file, that brings a folder's file into the working copy. A brick takes the
  // metadata `.dagboard/bricks/` keeps for its code, or else its runtime reads it.
  protected async save(part: Part, local?: Pick<Local, 'record'>): Promise<SaveRequest | DataFile> {
    switch (part.kind) {
      case 'dagboard':
        return { type: DAGBOARD, id: part.id, object: any(DagboardSchema, DAGBOARD, part.dagboard), searchMetadata: part.searchMetadata as SaveRequest['searchMetadata'] };
      case 'snapshot':
        return { type: SNAPSHOT, id: part.id, object: any(DagResultsSchema, SNAPSHOT, part.snapshot) };
      case 'brick': {
        const cached = await findFile(this.o.folder, metadataPath(part.name));
        const bytes = cached && await bytesOf(cached.handle);
        const metadata = (await readMetadataFile(bytes, part.code)) ?? (await this.o.repo.readMetadata(part.code));
        this.metadata.set(part.name, metadata);
        return { type: FUNCTION_INFO, id: part.name, object: any(FunctionInfoSchema, FUNCTION_INFO, create(FunctionInfoSchema, { code: part.code, metadata })) };
      }
      case 'user': {
        // The working copy's export reminder stays, and the library's name is the one the sync keeps
        const own = local?.record && stored(UserSettingsSchema, USER_SETTINGS, local.record.object);
        return { type: USER_SETTINGS, id: part.id, object: any(UserSettingsSchema, USER_SETTINGS, withLibrary(withBrowserStyles(part.userSettings, own), this.library)) };
      }
      case 'appearance':
        return { type: APPEARANCE, id: part.id, object: any(AppearanceSchema, APPEARANCE, part.appearance) };
      case 'sources':
        return { type: SOURCES.type, id: SOURCES.id, object: sourcesObject(part.sources) };
      case 'widget': {
        // Installed from the folder's files, as the user installs one, with the reference the lock
        // gives them, or as the workspace's own widget when it's one
        const { pkg, pin, size, file, ref, own } = part;
        const record = {
          ...pin, size, source: `${this.o.folder.name}/${widgetFolder(pkg.manifest.widget.subType)}`, installed: this.o.now().toISOString(),
          ...(own === true ? { own } : ref !== undefined && { ref }),
        };
        return { ...widgetKey(pin.name), object: widgetObject({ record, file }) };
      }
      case 'data':
        return { path: part.path, bytes: part.bytes };
    }
  }

  // The widget types a built-in widget, by '', or a package that stays in the working copy has, by
  // its name, and those packages' types, by name: those that `changing` don't bring in or delete
  private widgetsKept(changing: string[]): { types: Map<string, string>; names: Map<string, string> } {
    const types = new Map<string, string>(widgetCatalog.map(({ subType }) => [subType, '']));
    const names = new Map<string, string>();
    for (const [path, local] of this.locals) {
      const part = local.part();
      if (part.kind === 'widget' && !changing.includes(path)) {
        types.set(part.pkg.manifest.widget.subType, part.pin.name);
        names.set(part.pin.name, part.pkg.manifest.widget.subType);
      }
    }
    return { types, names };
  }

  protected async removeFromFolder(): Promise<void> {
    for (const [path, outcome] of this.plan) {
      if (outcome !== 'removeFolder' && outcome !== 'removeBoth') {
        continue;
      }
      const remote = this.remotes.get(path)!;
      // A widget's folder loses its widget's files, and the folder goes once nothing else is left there
      if (remote.files !== undefined && !(await this.read(path, remote))) {
        this.plan.set(path, 'leave');
        continue;
      }
      const files = remote.files === undefined ? [remote.file] : remote.files.filter(({ path }) => remote.contents!.has(path));
      this.check();
      try {
        for (const file of [...files, remote.other]) {
          if (file !== undefined) {
            await file.parent.removeEntry(file.handle.name);
            this.report.removed.push(file.path);
          }
        }
      } catch (err) {
        fatal(err);
        this.leave(path);
        continue;
      }
      if (remote.files !== undefined) {
        await this.removeEmpty(path.slice(0, -1));
      }
      await this.record([], [path]);
    }
  }

  // The libraries the lock the sync writes gives commits, which the dagboards' files it writes name
  // those commits' bricks by: each library keeps the commit the folder's lock gave it while
  // a dagboard on either side, or a file the sync can't read, may still name it so, and otherwise
  // takes its one commit there. A sync another tab deferred writes no lock, so its files name only
  // the libraries the folder's lock has.
  protected async chooseLibraries(): Promise<void> {
    const { pinnedCommits } = this.o.repo;
    if (this.report.deferred || pinnedCommits === undefined) {
      this.libraries = [];
      this.writeIds = lockedBrickIds(this.ids, this.report.deferred ? this.folderPins : []);
      return;
    }
    const dagboards: Dagboard[] = [];
    let unread = false;
    for (const [path, outcome] of this.plan) {
      if (!path.startsWith(DAGBOARDS) || !path.endsWith('.dgb')) {
        continue;
      }
      // The working copy's dagboard, which the folder's file will be or names the same bricks as,
      // and the folder's file, which stays where the sync doesn't replace or remove it, or can't.
      // A file the sync hasn't read names what the last sync's lock gave it.
      const local = outcome === 'none' || outcome === 'record' || outcome === 'push' ? this.locals.get(path)?.part() : undefined;
      const remote = outcome === 'none' || outcome === 'record' || outcome === 'removeLocal' || outcome === 'forget' ? undefined : this.remotes.get(path);
      for (const part of [local, remote?.part]) {
        if (part?.kind === 'dagboard') {
          dagboards.push(part.dagboard);
        }
      }
      unread ||= remote !== undefined && remote.part === undefined;
    }
    // A file it can't read may name any of the folder's lock's libraries
    const named = unread ? this.folderPins.filter(({ library }) => library !== undefined) : [];
    const pins = await pinnedCommits([...dagboards, ...named.map(pinningDagboard)], { previous: this.folderPins, taken: [this.library] });
    this.libraries = pins.filter(({ library }) => library !== undefined);
    this.writeIds = lockedBrickIds(this.ids, this.libraries);
  }

  // Each change of the working copy, recorded as it's written, and each file the folder has in step
  // but not where, or not as, the repo keeps it: a snapshot whose results are kept elsewhere now,
  // or a dagboard's file that names the library's bricks by an old name
  protected async writeToFolder(): Promise<void> {
    for (const [path, outcome] of [...this.plan].sort(([a], [b]) => compare(a, b))) {
      const remote = this.remotes.get(path);
      const misplaced = remote !== undefined && (remote.stale || remote.other !== undefined || (remote.files === undefined && remote.file.path !== this.placeOf(path)));
      if (outcome === 'push' || (misplaced && (outcome === 'none' || outcome === 'record' || outcome === 'pull'))) {
        const local = this.locals.get(path);
        const part = outcome === 'pull' ? remote!.part! : local!.part();
        const object = outcome === 'pull' ? this.recorded.get(path)?.object : local!.record?.metadata.hash;
        await this.place(path, part, outcome === 'pull' ? remote!.hash! : local!.hash, object);
        if (outcome !== 'pull') {
          this.plan.set(path, 'push');
        }
      }
    }
  }

  // Writes a path's file where the repo keeps it, unless the folder has it there already, removes
  // its other copies, and records it
  private async place(path: string, part: Part, hash: string, object?: string): Promise<void> {
    if (part.kind === 'widget') {
      return this.placeWidget(path, part, hash, object);
    }
    const remote = this.remotes.get(path);
    const target = this.placeOf(path);
    let blob = remote?.file.path === target && remote.hash === hash && !remote.stale ? remote.blob : undefined;
    try {
      if (blob === undefined) {
        this.check();
        blob = await writeFile(this.o.folder, target, this.partBytes(part, this.writeIds));
        this.report.written.push(target);
      }
      for (const file of [remote?.file, remote?.other]) {
        if (file !== undefined && file.path !== target) {
          this.check();
          await file.parent.removeEntry(file.handle.name);
          this.report.removed.push(file.path);
        }
      }
    } catch (err) {
      fatal(err);
      this.leave(path);
      return;
    }
    await this.record([this.state(path, hash, blob, object)]);
    this.synced.set(path, part);
  }

  // Writes a widget's files in its folder, but those the folder has as they are, and the files of
  // the widget it had there that this one doesn't name, removes its other copies, and records it.
  // A folder whose widget is this one already keeps its files as they are, such as its widget.json
  // as the author laid it out.
  private async placeWidget(path: string, part: Part & { kind: 'widget' }, hash: string, object?: string): Promise<void> {
    const remote = this.remotes.get(path);
    const inStep = remote?.files !== undefined && remote.hash === hash;
    if (remote?.files !== undefined && !inStep && !(await this.read(path, remote))) {
      this.plan.set(path, 'leave');
      return;
    }
    const files = inStep ? new Map<string, Uint8Array>() : widgetFolderFiles(part.pkg);
    // The files of the widget the folder had there that this one doesn't name, or its package file
    const stale = remote === undefined || inStep ? []
      : remote.files === undefined ? [remote.file] : remote.files.filter((file) => remote.contents!.has(file.path) && !files.has(file.path));
    let blob: FileState | undefined;
    try {
      for (const [file, bytes] of files) {
        const found = remote?.contents?.get(file);
        if (found === undefined || !sameBytes(found, bytes)) {
          this.check();
          await writeFile(this.o.folder, file, bytes);
          this.report.written.push(file);
        }
      }
      for (const file of [...stale, ...(remote?.other === undefined ? [] : [remote.other])]) {
        this.check();
        await file.parent.removeEntry(file.handle.name);
        this.report.removed.push(file.path);
      }
      const found = await listFiles(this.o.folder, path.slice(0, -1), true);
      const manifest = found.find((file) => file.path === `${path}${MANIFEST_FILE}`);
      blob = manifest && (await this.folderState(found, manifest));
    } catch (err) {
      fatal(err);
      this.leave(path);
      return;
    }
    if (blob !== undefined) {
      await this.record([this.state(path, hash, blob, object)]);
    }
    this.synced.set(path, part);
  }

  // The paths found in step, or both gone, as the last sync didn't leave them
  protected async recordInStep(): Promise<void> {
    const files: SyncedFile[] = [];
    const forget: string[] = [];
    for (const [path, outcome] of this.plan) {
      if (outcome === 'forget') {
        forget.push(path);
      } else if (outcome === 'none' || outcome === 'record') {
        const local = this.locals.get(path)!;
        const remote = this.remotes.get(path)!;
        const base = this.base.get(path);
        this.synced.set(path, local.part());
        const state = this.state(path, local.hash, remote.blob, local.record?.metadata.hash);
        if (outcome === 'record' || base?.object !== state.object) {
          files.push(state);
        }
      }
    }
    if (files.length + forget.length > 0) {
      await this.record(files, forget);
    }
  }

  // The files derived from the rest, each written when it changes: see the comment at the top. The
  // folder's files the sync left alone count as they are, so the lock and the bricks' metadata
  // describe what the folder holds.
  protected async writeDerived(): Promise<void> {
    const held = new Map(this.synced);
    for (const [path, remote] of this.remotes) {
      const outcome = this.plan.get(path);
      if (!held.has(path) && !remote.skipped && outcome !== 'removeFolder' && outcome !== 'removeBoth' && (await this.read(path, remote))) {
        held.set(path, remote.part!);
      }
    }
    const dagboards: Dagboard[] = [];
    const bricks: { name: string; code: string; metadata?: FunctionMetadata }[] = [];
    const widgets: LockedWidget[] = [];
    for (const part of held.values()) {
      if (part.kind === 'dagboard') {
        dagboards.push(part.dagboard);
      } else if (part.kind === 'brick') {
        bricks.push({ name: part.name, code: part.code, metadata: this.synced.has(brickPath(this.library, part.name)) ? this.metadata.get(part.name) : undefined });
      } else if (part.kind === 'widget' && part.ref !== undefined) {
        widgets.push(await lockedWidget(part.pkg, part.ref));
      }
    }
    const functions = bricks.filter(({ metadata }) => metadata !== undefined)
      .map(({ name, code, metadata }) => ({ id: `_private/${name}`, info: create(FunctionInfoSchema, { code, metadata }) }));
    const text = (value: string) => new TextEncoder().encode(value);
    // The commits the folder carries come in first, so the lock has their tags. Its libraries keep
    // the commits the dagboards' files were written with.
    await this.keepPinned();
    // A newer environment release the folder's lock pins moves the workspace's pin there, as does
    // any release for a workspace that pins none yet, after this sync, which keeps it meanwhile, so
    // the folder's lock never goes back
    if (this.folderEnvironment !== undefined) {
      this.o.repo.keepEnvironment?.(this.folderEnvironment);
    }
    const lock = await this.o.repo.lock(dagboards, functions, { previous: [...this.libraries, ...this.folderPins], taken: [this.library] });
    const environment = newestEnvironmentRelease([lock.environment, this.folderEnvironment].filter((release) => release !== undefined));
    const commits = await this.writePinned(lock.commits ?? []);
    await this.derive(LOCK, lockFile({ ...lock, ...(commits.length > 0 && { commits }), widgets, ...(environment !== undefined && { environment }) }), this.lock);
    await this.recordLibraries(commits);
    // pyproject.toml names the library the sync keeps, and is the user's otherwise
    const pyproject = this.pyproject;
    if (pyproject === undefined || (pyproject.text !== undefined && pyproject.library !== this.library)) {
      await this.derive(PYPROJECT, text(pyproject?.text === undefined ? pyprojectText(this.library) : withLibraryName(pyproject.text, this.library)));
    }
    // The library's name as both sides have it now, which the next sync compares theirs with
    const written = await findFile(this.o.folder, PYPROJECT);
    const blob = written && (await this.stat(written));
    const last = this.base.get(PYPROJECT);
    if (blob !== undefined && !this.report.skipped.includes(PYPROJECT)
      && !(last?.meta === this.library && last.lastModified === blob.lastModified && last.size === blob.size)) {
      await this.record([{ ...this.state(PYPROJECT, await sha256(new Uint8Array(await blob.arrayBuffer())), blob), meta: this.library }]);
    }
    await this.writeReadme({ library: this.library, repo: this.repo, drive: this.o.drive });
    const gitignore = await findFile(this.o.folder, GITIGNORE);
    const ignoredText = gitignore === undefined ? '' : await this.text(gitignore);
    if (ignoredText !== undefined) {
      await this.derive(GITIGNORE, text(gitignoreText(ignoredText)), text(ignoredText));
    }
    const inits = new Set(initPaths(this.library, bricks.map(({ name }) => name)));
    for (const path of inits) {
      if ((await findFile(this.o.folder, path)) === undefined) {
        await this.derive(path, new Uint8Array());
      }
    }
    await this.removeEmptyPackages(inits);
    // Each brick's metadata, as the working copy has it, and none for a brick that's gone, nor the
    // folders that held only theirs
    const kept = new Set(bricks.map(({ name }) => name));
    const emptied = new Set<string>();
    for (const file of await listFiles(this.o.folder, METADATA, true)) {
      const name = metadataBrick(file.path);
      if (name !== undefined && !kept.has(name)) {
        this.check();
        try {
          await file.parent.removeEntry(file.handle.name);
        } catch (err) {
          fatal(err);
          this.skip(file.path);
          continue;
        }
        this.report.removed.push(file.path);
        foldersOf(file.path).filter((folder) => folder.length > METADATA.length).forEach((folder) => emptied.add(folder));
      }
    }
    for (const folder of deepestFirst(emptied)) {
      await this.removeEmpty(folder);
    }
    for (const { name, code, metadata } of bricks) {
      if (metadata !== undefined) {
        const cached = await findFile(this.o.folder, metadataPath(name));
        await this.derive(metadataPath(name), await metadataFile(code, metadata), cached && (await this.bytes(cached)));
      }
    }
  }

  // The libraries the folder's lock gives commits now, which the next sync compares the folder's with
  private async recordLibraries(commits: readonly PinnedCommit[]): Promise<void> {
    const file = await findFile(this.o.folder, LOCK);
    const blob = file && !this.report.skipped.includes(LOCK) ? await this.stat(file) : undefined;
    const meta = librariesText(blob === undefined ? this.folderPins : commits);
    const last = this.base.get(LOCK);
    if (blob !== undefined && !(last?.meta === meta && last.lastModified === blob.lastModified && last.size === blob.size)) {
      await this.record([{ ...this.state(LOCK, await sha256(new Uint8Array(await blob.arrayBuffer())), blob), meta }]);
    }
  }

  // The git libraries' commits the folder's lock pins with their trees, which the workspace keeps
  // from the folder's pack where it doesn't keep them yet, each object checked against its SHA-1.
  // A commit refused is skipped, and the pack the sync writes then leaves it out.
  private async keepPinned(): Promise<void> {
    const { pinned } = this.o.repo;
    let commits: PinnedCommit[] = [];
    try {
      commits = (this.lock && readLock(this.lock).commits) ?? [];
    } catch {
      // readFolder skipped the lock
    }
    const carried = commits.filter((pin): pin is PinnedCommit & { tree: string } => pin.tree !== undefined);
    if (pinned === undefined || carried.length === 0) {
      return;
    }
    const refused = await pinned.keep(carried, async () => {
      const file = await findFile(this.o.folder, PINNED_PACK);
      return file && (await this.bytes(file));
    });
    this.refusedPins = refused.size > 0;
  }

  // The pack of the git objects the workspace keeps of the commits the lock pins, and only those,
  // written when it changes and removed once it carries none, as the workspace's pins are dropped:
  // the lock's commits, each it carries with its tree. The device records the pack's
  // state, so a folder in a drive isn't read again while it's unchanged.
  private async writePinned(commits: readonly PinnedCommit[]): Promise<PinnedCommit[]> {
    const { pinned } = this.o.repo;
    if (pinned === undefined) {
      return [...commits];
    }
    const { pack, packed } = commits.length === 0 ? { pack: undefined, packed: new Map<string, PackedCommit>() } : await pinned.pack(commits.map(({ commit }) => commit));
    const file = await findFile(this.o.folder, PINNED_PACK);
    const blob = file && (await this.stat(file));
    const last = this.base.get(PINNED_PACK);
    if (packed.size > 0 && pack !== undefined) {
      const hash = await sha256(pack);
      const found = blob === undefined ? undefined
        : last !== undefined && last.lastModified === blob.lastModified && last.size === blob.size ? last.hash : await sha256(new Uint8Array(await blob.arrayBuffer()));
      if (found !== hash) {
        await this.derive(PINNED_PACK, pack);
      }
      const written = this.report.written.includes(PINNED_PACK) ? await findFile(this.o.folder, PINNED_PACK) : file;
      const now = written && (await this.stat(written));
      if (now !== undefined && (found === hash || this.report.written.includes(PINNED_PACK))
        && !(last?.hash === hash && last.lastModified === now.lastModified && last.size === now.size)) {
        await this.record([this.state(PINNED_PACK, hash, now)]);
      }
    } else {
      if (file !== undefined && blob !== undefined) {
        this.check();
        try {
          await file.parent.removeEntry(file.handle.name);
          this.report.removed.push(file.path);
        } catch (err) {
          fatal(err);
          this.skip(file.path);
        }
        await this.removeEmpty(PINNED_PACK.slice(0, PINNED_PACK.lastIndexOf('/')));
      }
      if (last !== undefined) {
        await this.record([], [PINNED_PACK]);
      }
    }
    if (this.refusedPins) {
      this.skip(PINNED_PACK);
    }
    return commits.map((pin) => packedPin(pin, packed));
  }

  // The README, the sync's own while it's the file the sync last wrote, whose state the
  // device keeps, or the one it would write: it writes it in a folder that has none at its first
  // sync, and keeps it in step with the library and the repo the folder is pushed to. A folder's
  // own README, and one the user changed or removed, is theirs.
  private async writeReadme(contents: ReadmeContents): Promise<void> {
    const { folder } = this.o;
    const bytes = new TextEncoder().encode(readmeText(contents));
    const hash = await sha256(bytes);
    const file = await findFile(folder, README);
    const blob = file && (await this.stat(file));
    const last = this.base.get(README);
    if (file === undefined ? this.base.has(PYPROJECT) : blob === undefined) {
      return;
    }
    if (blob !== undefined) {
      const found = last !== undefined && last.lastModified === blob.lastModified && last.size === blob.size
        ? last.hash : await sha256(new Uint8Array(await blob.arrayBuffer()));
      if (found === hash) {
        // In step: the sync's from now on
        if (last?.hash !== hash || last.lastModified !== blob.lastModified || last.size !== blob.size) {
          await this.record([this.state(README, hash, blob)]);
        }
        return;
      }
      if (found !== last?.hash) {
        return;
      }
    }
    await this.derive(README, bytes);
    const written = this.report.written.includes(README) ? await findFile(folder, README) : undefined;
    const now = written && (await this.stat(written));
    if (now !== undefined) {
      await this.record([this.state(README, hash, now)]);
    }
  }

  // The package's folders that no brick is in anymore: each empty __init__.py that `inits`, the
  // ones the sync writes, no longer lists goes, with its folder, where it's the folder's only file.
  // A folder that keeps other files, such as helper modules, keeps it, and so does one the user
  // wrote code in. Deepest first, so a folder that held only such folders goes too.
  private async removeEmptyPackages(inits: ReadonlySet<string>): Promise<void> {
    const files = await listFiles(this.o.folder, this.library, true);
    const gone = new Set<string>();
    const packages = files.filter(({ path }) => path.endsWith(`/${INIT}`)).map(({ path }) => path.slice(0, -INIT.length - 1));
    for (const folder of deepestFirst(packages.filter((folder) => folder !== this.library))) {
      const init = `${folder}/${INIT}`;
      const inside = files.filter(({ path }) => path.startsWith(`${folder}/`) && !gone.has(path));
      if (inits.has(init) || inside.length !== 1 || inside[0]!.path !== init || (await this.stat(inside[0]!))?.size !== 0) {
        continue;
      }
      this.check();
      try {
        await inside[0]!.parent.removeEntry(INIT);
      } catch (err) {
        fatal(err);
        this.skip(init);
        continue;
      }
      gone.add(init);
      this.report.removed.push(init);
      await this.removeEmpty(folder);
    }
  }

  // Writes a derived file, unless it has these bytes already
  private async derive(path: string, bytes: Uint8Array, found?: Uint8Array): Promise<void> {
    if (found !== undefined && sameBytes(bytes, found)) {
      return;
    }
    this.check();
    try {
      await writeFile(this.o.folder, path, bytes);
    } catch (err) {
      fatal(err);
      this.skip(path);
      return;
    }
    this.report.written.push(path);
    // The sync's own file, which it has written again
    this.report.skipped = this.report.skipped.filter((skipped) => skipped !== path);
  }
}

// A dagboard that names one brick of a pinned commit, so the lock counts the commit as pinned
function pinningDagboard({ repo, commit }: PinnedCommit): Dagboard {
  return create(DagboardSchema, { dag: { nodes: { 1: { union: { case: 'function', value: { functionId: gitReferenceText({ repo, commit, path: 'any' }) } } } } } });
}

// Folders, those deepest in first
const deepestFirst = (folders: Iterable<string>): string[] =>
  [...new Set(folders)].sort((a, b) => b.split('/').length - a.split('/').length || compare(a, b));
