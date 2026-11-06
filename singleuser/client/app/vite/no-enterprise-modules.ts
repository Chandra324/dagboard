// A Vite plugin that fails the build when an enterprise module gets into the app: one
// under the workspace's enterprise paths, or in an enterprise package (common/workspace/enterprise.mjs).
// dependency-cruiser checks what the source imports; this checks what Vite's resolver put in the
// bundle, the monoserver's worker included. The app's own build may take Firebase's sign-in, for
// subscribers: only modules that the lazy sign-in module and the sign-in page bring in, and
// the module only by a dynamic import, so free use loads none of it.
import { resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { enterprisePackages, enterprisePaths, isEnterprisePackage } from '@microquant/workspace/enterprise.mjs';
import { firebaseAuthFiles, isFirebaseAuth } from '@microquant/workspace/firebase-auth.mjs';
import type { Plugin } from 'vite';

/** The repo root, four folders up from this one. */
export const REPO_ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)), '../../../..');

/** The package a module's file is in, read from its last node_modules folder. */
export function packageOf(file: string): string | undefined {
  const parts = file.split(/[\\/]/);
  const at = parts.lastIndexOf('node_modules');
  if (at === -1 || at + 1 >= parts.length) {
    return undefined;
  }
  const first = parts[at + 1]!;
  return first.startsWith('@') ? `${first}/${parts[at + 2] ?? ''}` : first;
}

interface NoEnterpriseOptions {
  /**
   * Whether Firebase's sign-in may be in the build, brought in by the app's lazy sign-in module and
   * its sign-in page only (firebaseAuthFiles), and the module imported only dynamically elsewhere.
   * Default: false, as in the workers.
   */
  firebaseAuth?: boolean;
}

/** A module's file: virtual modules start with \0, and a query follows the file. */
const fileOf = (id: string) => id.replace(/^\0/, '').replace(/\?.*$/, '');

/**
 * Fails the build on any module in the graph that is enterprise code: a file under one of
 * `enterprisePaths` of `root`, or in a package that `enterprisePackages(root)` names. Every module
 * Vite loaded counts, whether or not the bundle keeps its code. With `firebaseAuth`, Firebase's
 * packages pass where only the sign-in files of `root` bring them in.
 */
export function noEnterpriseModules(root = REPO_ROOT, { firebaseAuth = false }: NoEnterpriseOptions = {}): Plugin {
  const paths = enterprisePaths.map((path) => resolve(root, path) + sep);
  const names = enterprisePackages(root);
  const signInFiles = firebaseAuthFiles.map((file) => resolve(root, file) + (file.endsWith('/') ? sep : ''));
  const lazyModules = signInFiles.filter((file) => !file.endsWith(sep));
  const isSignInFile = (file: string) => signInFiles.some((allowed) => (allowed.endsWith(sep) ? file.startsWith(allowed) : file === allowed));
  /** The files outside node_modules that bring `id` in, through packages if need be. */
  const bringers = (info: (id: string) => { importers: readonly string[]; dynamicImporters: readonly string[] } | null, id: string) => {
    const found = new Set<string>();
    const seen = new Set([id]);
    const queue = [id];
    while (queue.length > 0) {
      const at = info(queue.shift()!);
      for (const importer of [...(at?.importers ?? []), ...(at?.dynamicImporters ?? [])]) {
        if (seen.has(importer)) continue;
        seen.add(importer);
        if (packageOf(fileOf(importer)) === undefined) {
          found.add(fileOf(importer));
        } else {
          queue.push(importer);
        }
      }
    }
    return [...found];
  };
  const why = (id: string, info: Parameters<typeof bringers>[0]): string | undefined => {
    const file = fileOf(id);
    const name = packageOf(file);
    if (name !== undefined && isEnterprisePackage(name, names)) {
      if (firebaseAuth && isFirebaseAuth(name)) {
        const outside = bringers(info, id).filter((bringer) => !isSignInFile(bringer));
        return outside.length === 0 ? undefined : `Firebase's sign-in, which only the app's sign-in module and page may bring in, from ${outside.join(', ')}`;
      }
      return `the enterprise package ${name}`;
    }
    const path = paths.find((enterprise) => file.startsWith(enterprise));
    return path === undefined ? undefined : `enterprise code in ${path}`;
  };

  return {
    name: 'microquant:no-enterprise-modules',
    apply: 'build',
    buildEnd(error) {
      if (error) {
        return;
      }
      const found: string[] = [];
      const info = (id: string) => this.getModuleInfo(id);
      for (const id of this.getModuleIds()) {
        const reason = why(id, info);
        if (reason !== undefined) {
          const importers = this.getModuleInfo(id)?.importers ?? [];
          found.push(`${id}: ${reason}${importers.length > 0 ? `, imported by ${importers.join(', ')}` : ''}`);
        }
        // The lazy sign-in module loads only when someone signs in: a static import would load it with its importer
        if (firebaseAuth && lazyModules.includes(fileOf(id))) {
          const statically = (info(id)?.importers ?? []).map(fileOf).filter((importer) => !isSignInFile(importer));
          if (statically.length > 0) {
            found.push(`${id}: the lazy sign-in module, which loads only by a dynamic import, imported statically by ${statically.join(', ')}`);
          }
        }
      }
      if (found.length > 0) {
        this.error(`The single-user app must not include enterprise code:\n${found.join('\n')}`);
      }
    },
  };
}
