// The runtime catalogue: the runtimes the monoserver runs bricks in, each described by
// its language and version: Pyodide's Python, and webR's R.

import { create } from '@bufbuild/protobuf';
import { RuntimeDescriptorSchema, type RuntimeDescriptor, type RuntimeEnvironmentId } from '@microquant/contracts/shared/runtime';
import packages from '@microquant/pyodide-host/packages.json' with { type: 'json' };
import { R_DEPENDENCIES, R_VERSION } from '@microquant/webr-host/runtime';

/**
 * Pyodide's Python, the runtime of the libraries and of the workspace's bricks. Library bricks are `_root.lib/...`, and the
 * runtime sits beside them. The Python version is that of Pyodide 314.0.7, and the dependencies are
 * every package of the Pyodide host's assets, by name and version, as their lock lists them:
 * Pyodide's packages, bridge-core, the host and the brick libraries. A bundle's runtime lock
 * copies them, so it pins what its bricks ran on.
 */
export const PYODIDE_PYTHON: RuntimeDescriptor = create(RuntimeDescriptorSchema, {
  id: { org: '_root', bucket: 'lib', name: 'pyodide' },
  language: 'python',
  languageVersion: '3.14.2',
  dependencies: packages,
});

/**
 * webR's R, for R bricks: R's version, and its packages and brick libraries, such as
 * rexamples, by name and version, as the webR host's assets hold them, so a bundle's runtime
 * lock pins them as it pins Pyodide's. It comes after Python, which a list's first runtime is taken
 * as where a brick names none.
 */
export const WEBR_R: RuntimeDescriptor = create(RuntimeDescriptorSchema, {
  id: { org: '_root', bucket: 'lib', name: 'r' },
  language: 'r',
  languageVersion: R_VERSION,
  dependencies: [...R_DEPENDENCIES],
});

export class RuntimeCatalogue {
  private readonly runtimes: RuntimeDescriptor[];

  constructor(runtimes: RuntimeDescriptor[] = [PYODIDE_PYTHON, WEBR_R]) {
    this.runtimes = runtimes;
  }

  /** The runtimes whose org, bucket and name match the query's. "*" matches any. */
  list(query: RuntimeEnvironmentId): RuntimeDescriptor[] {
    const matches = (pattern: string, value = ''): boolean => pattern === '*' || pattern === value;
    return this.runtimes.filter(({ id }) => matches(query.org, id?.org) && matches(query.bucket, id?.bucket) && matches(query.name, id?.name));
  }
}
