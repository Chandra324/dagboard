import { describe, expect, it } from 'vitest';
import { installChanges, type Lockfile } from '../src/install.ts';

// package-lock.json with a package, another platform's optional one, a workspace package and its folder
const LOCK: Lockfile = {
  packages: {
    '': { version: '0.0.0' },
    'common/client/widget-sdk': { version: '0.1.0' },
    'node_modules/@microquant/widget-sdk': { resolved: 'common/client/widget-sdk', link: true },
    'node_modules/@tiptap/extension-text-style': { version: '2.11.2' },
    'node_modules/@esbuild/darwin-arm64': { version: '0.25.0', optional: true },
  },
};

// The hidden lockfile npm ci writes from it on Linux: no root, and no darwin package
const INSTALLED: Lockfile = {
  packages: {
    'common/client/widget-sdk': { version: '0.1.0' },
    'node_modules/@microquant/widget-sdk': { resolved: 'common/client/widget-sdk', link: true },
    'node_modules/@tiptap/extension-text-style': { version: '2.11.2' },
  },
};

const packages = (changed: Lockfile['packages']): Lockfile => ({ packages: { ...INSTALLED.packages, ...changed } });
const linked = () => true;

describe('installChanges', () => {
  it("has none for the install npm ci made, without another platform's optional packages", () => {
    expect(installChanges(LOCK, INSTALLED, linked)).toEqual([]);
  });

  it('names a package at another version, as an npm install of tiptap 3 leaves it', () => {
    expect(installChanges(LOCK, packages({ 'node_modules/@tiptap/extension-text-style': { version: '3.0.1' } }), linked)).toEqual([
      'node_modules/@tiptap/extension-text-style is 3.0.1, and package-lock.json has 2.11.2',
    ]);
  });

  it("names a workspace package that a pull added and isn't installed yet", () => {
    const before = Object.fromEntries(Object.entries(INSTALLED.packages!).filter(([path]) => !path.endsWith('widget-sdk')));
    expect(installChanges(LOCK, { packages: before }, linked)).toEqual([
      "common/client/widget-sdk isn't installed",
      "node_modules/@microquant/widget-sdk isn't installed",
    ]);
  });

  it("names a workspace package whose link isn't there, or that is installed from the registry", () => {
    expect(installChanges(LOCK, INSTALLED, (path) => path !== 'node_modules/@microquant/widget-sdk')).toEqual([
      "node_modules/@microquant/widget-sdk isn't linked to common/client/widget-sdk",
    ]);
    expect(installChanges(LOCK, packages({ 'node_modules/@microquant/widget-sdk': { version: '1.0.0' } }), linked)).toEqual([
      'node_modules/@microquant/widget-sdk is 1.0.0, and package-lock.json has a link to common/client/widget-sdk',
    ]);
  });

  it("names a package that package-lock.json doesn't have, such as one nested in a workspace package", () => {
    expect(installChanges(LOCK, packages({ 'common/client/widgets/node_modules/@tiptap/extension-text-style': { version: '3.0.1' } }), linked)).toEqual([
      "common/client/widgets/node_modules/@tiptap/extension-text-style is installed, and package-lock.json doesn't have it",
    ]);
  });

  it('names a missing package that is required, and not a missing optional one', () => {
    const lock = { packages: { ...LOCK.packages, 'node_modules/fsevents': { version: '2.3.3', devOptional: true }, 'node_modules/vite': { version: '6.0.0' } } };
    expect(installChanges(lock, INSTALLED, linked)).toEqual(["node_modules/vite isn't installed"]);
  });
});
