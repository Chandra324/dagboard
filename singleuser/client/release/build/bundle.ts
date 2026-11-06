// Bundles the Service Worker into one classic script, which every browser runs as a
// Service Worker. TypeScript turns each module into CommonJS, and the script defines them, with
// their require() calls renamed to its own loader's, and calls startServiceWorker(self). The
// Service Worker imports only its own modules, by relative paths.

import { readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

/** The package's folder. */
export const PACKAGE = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Where the package's build writes the Service Worker. */
export const SERVICE_WORKER = join(PACKAGE, 'dist', 'sw.js');

const ENTRY = join(PACKAGE, 'src', 'service-worker.ts');

/** The Service Worker's script, which the release serves as sw.js at the app's base. */
export function serviceWorkerScript(): string {
  const modules = new Map<string, string>();
  const add = (file: string): string => {
    const id = relative(PACKAGE, file).split('\\').join('/');
    if (modules.has(id)) {
      return id;
    }
    modules.set(id, '');
    const { outputText, diagnostics = [] } = ts.transpileModule(readFileSync(file, 'utf8'), {
      fileName: file,
      reportDiagnostics: true,
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, removeComments: true },
    });
    if (diagnostics.length) {
      throw new Error(ts.formatDiagnostics(diagnostics, { getCanonicalFileName: (name) => name, getCurrentDirectory: () => PACKAGE, getNewLine: () => '\n' }));
    }
    modules.set(id, outputText.replace(/\brequire\("([^"]*)"\)/g, (_, specifier: string) => {
      if (!specifier.startsWith('.')) {
        throw new Error(`${id} imports ${specifier}: the Service Worker imports only its own modules`);
      }
      return `__require(${JSON.stringify(add(resolve(dirname(file), specifier)))})`;
    }));
    return id;
  };
  const entry = add(ENTRY);
  const definitions = [...modules].map(([id, code]) => `  ${JSON.stringify(id)}: function (exports, __require) {\n${code.trimEnd()}\n  },`);
  return [
    '// The app\'s Service Worker, built from @microquant/release (singleuser/client/release). Generated: don\'t edit.',
    '(function () {',
    '  "use strict";',
    '  var modules = {',
    ...definitions,
    '  };',
    '  var loaded = {};',
    '  function __require(id) {',
    '    if (!(id in loaded)) {',
    '      loaded[id] = {};',
    '      modules[id](loaded[id], __require);',
    '    }',
    '    return loaded[id];',
    '  }',
    `  __require(${JSON.stringify(entry)}).startServiceWorker(self);`,
    '})();',
    '',
  ].join('\n');
}
