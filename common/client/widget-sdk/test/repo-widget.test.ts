// The example package written into a dagboard repo: its type's folder, widgets/<type>/, with
// the built files as the single-user app reads them, readable as they run, and the package's src/.
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { readWidgetFolder, widgetFolder } from '@microquant/contracts/widget-packages';
import { afterEach, describe, expect, inject, it } from 'vitest';
import { writeRepoWidget } from '../build/package.ts';
import { EXAMPLE } from './build-example.ts';

// A folder's files by their paths in it
const filesOf = (root: string): Map<string, Uint8Array> =>
  new Map(readdirSync(root, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile()).map((entry) => {
    const path = join(entry.parentPath, entry.name);
    return [relative(root, path).split('\\').join('/'), new Uint8Array(readFileSync(path))];
  }));

describe('the example package in a dagboard repo', () => {
  // Built by build-example.ts
  const out = inject('example');
  const repo = mkdtempSync(join(tmpdir(), 'widget-repo-'));
  afterEach(() => rmSync(repo, { recursive: true, force: true }));

  it("goes into its type's folder, which reads back as the build, with the package's src/ beside it", () => {
    const folder = widgetFolder('Example Text Input');
    expect(writeRepoWidget(EXAMPLE, out, repo)).toBe(join(repo, folder));
    const files = filesOf(repo);
    expect([...files.keys()].sort()).toEqual([`${folder}src/index.ts`, `${folder}widget.css`, `${folder}widget.js`, `${folder}widget.json`]);
    const pkg = readWidgetFolder(files, folder);
    expect(pkg.manifest).toEqual(JSON.parse(readFileSync(join(EXAMPLE, 'widget.json'), 'utf8')));
    expect(pkg.script).toBe(readFileSync(join(out, 'widget.js'), 'utf8'));
    expect(pkg.stylesheet).toBe(readFileSync(join(EXAMPLE, 'widget.css'), 'utf8'));
    expect(readFileSync(join(repo, folder, 'src/index.ts'), 'utf8')).toBe(readFileSync(join(EXAMPLE, 'src/index.ts'), 'utf8'));
  });

  it("is written over, and keeps the src/ of a package kept in that folder itself", () => {
    const target = writeRepoWidget(EXAMPLE, out, repo);
    const before = filesOf(repo);
    expect(writeRepoWidget(target, out, repo)).toBe(target);
    expect(filesOf(repo)).toEqual(before);
  });
});
