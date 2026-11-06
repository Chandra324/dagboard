// The build's module-graph check: a Vite build of a fixture repo fails on a module under
// an enterprise path and on an enterprise package, naming who imports it, and passes without them.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { build } from 'vite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { noEnterpriseModules, packageOf } from '../vite/no-enterprise-modules.ts';

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'no-enterprise-modules-'));
  write('multiuser/billing/package.json', JSON.stringify({ name: '@fixture/billing' }));
  write('multiuser/billing/index.js', 'export const plan = "enterprise";');
  write('node_modules/@grpc/grpc-js/package.json', JSON.stringify({ name: '@grpc/grpc-js', main: 'index.js' }));
  write('node_modules/@grpc/grpc-js/index.js', 'export const channel = "grpc";');
  write('node_modules/@fixture/billing/package.json', JSON.stringify({ name: '@fixture/billing', main: 'index.js' }));
  write('node_modules/@fixture/billing/index.js', 'export const plan = "enterprise";');
  write('singleuser/app/shared.js', 'export const greeting = "hello";');
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

function write(path: string, contents: string) {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), contents);
}

/** Builds singleuser/app/main.js, with `source` as its code, in the fixture repo. */
async function buildApp(source: string) {
  write('singleuser/app/main.js', source);
  await build({
    root: join(root, 'singleuser/app'),
    configFile: false,
    logLevel: 'silent',
    plugins: [noEnterpriseModules(root)],
    build: { write: false, lib: { entry: 'main.js', formats: ['es'] } },
  });
}

describe('the module-graph check', () => {
  it('passes a build with no enterprise module', async () => {
    await expect(buildApp('import { greeting } from "./shared.js"; console.log(greeting);')).resolves.toBeUndefined();
  });

  it('fails on a module under an enterprise path, naming its importer', async () => {
    const built = buildApp('import { plan } from "../../multiuser/billing/index.js"; console.log(plan);');
    await expect(built).rejects.toThrow(/must not include enterprise code/);
    await expect(built).rejects.toThrow(`enterprise code in ${join(root, 'multiuser')}/, imported by ${join(root, 'singleuser/app/main.js')}`);
  });

  it('fails on a third-party enterprise package', async () => {
    const built = buildApp('import { channel } from "@grpc/grpc-js"; console.log(channel);');
    await expect(built).rejects.toThrow('the enterprise package @grpc/grpc-js');
  });

  it('fails on a package that an enterprise folder names, wherever it is installed', async () => {
    const built = buildApp('import { plan } from "@fixture/billing"; console.log(plan);');
    await expect(built).rejects.toThrow('the enterprise package @fixture/billing');
  });

  it("checks the module even when the bundle drops its code", async () => {
    // The import is unused, so tree-shaking leaves none of its code
    await expect(buildApp('import "@grpc/grpc-js"; export const x = 1;')).rejects.toThrow('@grpc/grpc-js');
  });
});

describe("Firebase's sign-in in the app", () => {
  // Firebase's packages, the lazy sign-in module and the sign-in page, as firebase-auth.mjs names them
  const APP_DIR = 'singleuser/client/app';
  beforeEach(() => {
    write('node_modules/@firebase/auth/package.json', JSON.stringify({ name: '@firebase/auth', main: 'index.js' }));
    write('node_modules/@firebase/auth/index.js', 'import { util } from "@firebase/util"; export const getAuth = () => util;');
    write('node_modules/@firebase/util/package.json', JSON.stringify({ name: '@firebase/util', main: 'index.js' }));
    write('node_modules/@firebase/util/index.js', 'export const util = "util";');
    write(`${APP_DIR}/src/account/firebase.ts`, 'import { getAuth } from "@firebase/auth"; export const auth = getAuth;');
    write(`${APP_DIR}/src/account-sign-in/main.ts`, 'import { getAuth } from "@firebase/auth"; console.log(getAuth());');
  });

  /** Builds the app's entry, with `source` as its code, and its sign-in page's, with `firebaseAuth`. */
  async function buildWith(source: string, firebaseAuth = true) {
    write(`${APP_DIR}/main.ts`, source);
    await build({
      root: join(root, APP_DIR),
      configFile: false,
      logLevel: 'silent',
      plugins: [noEnterpriseModules(root, { firebaseAuth })],
      build: { write: false, rolldownOptions: { input: { index: join(root, APP_DIR, 'main.ts'), signIn: join(root, APP_DIR, 'src/account-sign-in/main.ts') } } },
    });
  }

  it('passes when only the sign-in page and the lazy module, loaded dynamically, bring it in', async () => {
    await expect(buildWith('export const load = () => import("./src/account/firebase.ts");')).resolves.toBeUndefined();
  });

  it('fails without the allowance, as in the workers', async () => {
    await expect(buildWith('export const load = () => import("./src/account/firebase.ts");', false)).rejects.toThrow('the enterprise package @firebase/auth');
  });

  it('fails on another file of the app that brings it in', async () => {
    const built = buildWith('import { getAuth } from "@firebase/auth"; console.log(getAuth());');
    await expect(built).rejects.toThrow(/Firebase's sign-in, which only the app's sign-in module and page may bring in, from .*main\.ts/);
  });

  it('fails on a static import of the lazy module, which would load it with free use', async () => {
    const built = buildWith('import { auth } from "./src/account/firebase.ts"; console.log(auth);');
    await expect(built).rejects.toThrow(/the lazy sign-in module, which loads only by a dynamic import, imported statically by .*main\.ts/);
  });
});

describe('packageOf', () => {
  it('reads the package from the last node_modules folder', () => {
    expect(packageOf('/repo/node_modules/react/index.js')).toBe('react');
    expect(packageOf('/repo/node_modules/@grpc/grpc-js/build/src/index.js')).toBe('@grpc/grpc-js');
    expect(packageOf('/repo/node_modules/a/node_modules/@scope/b/x.js')).toBe('@scope/b');
    expect(packageOf('/repo/common/client/ui-core/src/index.ts')).toBeUndefined();
  });
});
