// The widgets a repo carries, the workspace's own and those from outside alike, each as readable
// files in the folder of its type (@microquant/contracts/widget-packages), which the app packs into
// the package it installs; and the package files an earlier export kept in `.dagboard/widgets/`,
// which still read while the repo has them.

import { Code, RpcError } from '@microquant/contracts/rpc';
import {
  checkPackageFile, readPackageFile, readWidgetFolder, widgetFilesSha256, widgetFolder, widgetFolderFiles, widgetFolders, WidgetPackageError,
  writePackageFile, type PackageFile, type WidgetPin,
} from '@microquant/contracts/widget-packages';
import type { WidgetPackage } from '@microquant/contracts/widgets';
import { messageOf } from '../../errors.ts';
import { isOwnManifest } from '../../widgets/created.ts';
import { compare, invalid } from '../files.ts';
import type { LockedWidget } from './lock.ts';
import { LOCK } from './paths.ts';

const WIDGETS = '.dagboard/widgets/';

/** A widget a repo carries, in its type's folder: its package, and its reference at the source it came from, which the lock pins it by. */
export interface RepoWidget {
  pkg: WidgetPackage;
  /** Such as `npm:@acme/candlestick@1.2.0`. Default: none. */
  ref?: string;
}

/** A widget as a repo is read: its package file, as the app installs it, where the repo keeps it, and its reference and whether it's the workspace's own. */
export type RepoReadWidget = PackageFile & { file: Uint8Array; path: string; ref?: string; own?: boolean };

/** Where an earlier export kept a widget package's file, by its name alone, so a new version changed the file rather than adding one. */
const repoWidgetPath = ({ name }: Pick<WidgetPin, 'name'>): string => `${WIDGETS}${name}.tgz`;

/** The folder of the widget of this type, the workspace's own or one from outside, with its `/`, named as a dagboard's file is by its title. */
export const ownWidgetFolder = widgetFolder;

/** The name of the widget package a repo keeps at `path`, or undefined for a path that isn't a package's, as npm spells names. */
export function repoWidgetName(path: string): string | undefined {
  const name = path.startsWith(WIDGETS) && path.endsWith('.tgz') ? path.slice(WIDGETS.length, -'.tgz'.length) : '';
  return name.length <= 214 && /^(@[a-z0-9][a-z0-9._~-]*\/)?[a-z0-9][a-z0-9._~-]*$/.test(name) ? name : undefined;
}

/** A widget's files, by path, in its type's folder, as contracts' widget-packages writes a repo's widget. */
export const ownWidgetFiles = (pkg: WidgetPackage): Map<string, Uint8Array> => widgetFolderFiles(pkg);

/** The folders of the widgets a repo holds, each with a widget.json, with their `/`, sorted. */
const ownWidgetFolders = (files: Map<string, Uint8Array>): string[] => widgetFolders(files.keys());

/**
 * The widgets a repo holds, by name: each in its folder, with the reference the lock pins its files
 * by. A package an earlier release kept as its file comes with it, while the repo still has the
 * file: one that's an own widget, as its folder sync kept one, is the workspace's own, and comes
 * from no source. Throws INVALID_ARGUMENT for two packages with one name, and as reading each does.
 */
export async function readRepoWidgets(files: Map<string, Uint8Array>, pins: readonly LockedWidget[]): Promise<RepoReadWidget[]> {
  const locked = new Map(pins.map((pin) => [pin.name, pin]));
  const folders = await Promise.all(ownWidgetFolders(files).map(async (folder) => {
    const widget = await readOwnWidget(files, folder);
    const pin = locked.get(widget.pin.name);
    const ref = pin?.ref !== undefined && pin.version === widget.pin.version && pin.sha256 === (await widgetFilesSha256(widget.pkg)) ? pin.ref : undefined;
    return { ...widget, path: folder, ...(ref !== undefined && { ref }) };
  }));
  const pinned = await Promise.all(pins.filter((pin) => files.has(repoWidgetPath(pin))).map(async ({ ref, ...pin }) => {
    const widget = { ...(await readRepoWidget(files, pin)), path: repoWidgetPath(pin) };
    return isOwnManifest(widget.pkg.manifest) ? { ...widget, own: true } : { ...widget, ...(ref !== undefined && { ref }) };
  }));
  const widgets: RepoReadWidget[] = [...folders, ...pinned].sort((a, b) => compare(a.pin.name, b.pin.name));
  widgets.forEach(({ pin }, i) => {
    if (i > 0 && widgets[i - 1]!.pin.name === pin.name) {
      throw invalid(`the repo has two widget packages ${JSON.stringify(pin.name)}`);
    }
  });
  return widgets;
}

/**
 * The package a repo's lock pins, read from its file and checked against the pin. Throws
 * INVALID_ARGUMENT for a file that's missing, isn't a package or isn't the pinned one, and
 * FAILED_PRECONDITION for a package of a newer format than the app reads.
 */
async function readRepoWidget(files: Map<string, Uint8Array>, pin: WidgetPin): Promise<PackageFile & { file: Uint8Array }> {
  const path = repoWidgetPath(pin);
  const file = files.get(path);
  if (file === undefined) {
    throw invalid(`${LOCK} pins the widget package ${pin.name} ${pin.version}, and the repo has no ${path}`);
  }
  try {
    return { ...(await checkPackageFile(file, pin)), file };
  } catch (err) {
    if (err instanceof WidgetPackageError && err.reason === 'newer') {
      throw new RpcError(Code.FAILED_PRECONDITION, `${path}: ${err.message}`);
    }
    throw invalid(`${path}: ${messageOf(err)}`);
  }
}

/**
 * The widget in a repo's folder, as contracts' readWidgetFolder() reads it, packed as the app
 * installs it, and `own` when it's the workspace's own widget, by its scope and repository.
 * Throws INVALID_ARGUMENT for a folder readWidgetFolder() refuses, and FAILED_PRECONDITION for a
 * widget.json of a newer format than the app reads.
 */
export async function readOwnWidget(files: Map<string, Uint8Array>, folder: string): Promise<PackageFile & { file: Uint8Array; own?: true }> {
  let pkg: WidgetPackage;
  try {
    pkg = readWidgetFolder(files, folder);
  } catch (err) {
    throw err instanceof WidgetPackageError && err.reason === 'newer' ? new RpcError(Code.FAILED_PRECONDITION, err.message) : invalid(messageOf(err));
  }
  try {
    const file = await writePackageFile(pkg);
    return { ...(await readPackageFile(file)), file, ...(isOwnManifest(pkg.manifest) && { own: true as const }) };
  } catch (err) {
    throw invalid(`${folder}: ${messageOf(err)}`);
  }
}
