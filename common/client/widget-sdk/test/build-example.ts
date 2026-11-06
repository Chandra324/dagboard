// Vitest's global setup: builds the example package into a temporary folder, and again minified,
// which the tests read with inject('example') and inject('minified'). esbuild, which Vite builds with, doesn't run on jsdom.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { TestProject } from 'vitest/node';
import { buildPackage } from '../build/package.ts';

declare module 'vitest' {
  export interface ProvidedContext {
    /** The example package, built. */
    example: string;
    /** The example package, built minified. */
    minified: string;
  }
}

/** The example package's folder. */
export const EXAMPLE = fileURLToPath(new URL('../examples/text-input', import.meta.url));

export default async function setup(project: TestProject): Promise<() => void> {
  const out = mkdtempSync(join(tmpdir(), 'widget-example-'));
  const minified = mkdtempSync(join(tmpdir(), 'widget-example-'));
  await buildPackage(EXAMPLE, out);
  await buildPackage(EXAMPLE, minified, { minify: true });
  project.provide('example', out);
  project.provide('minified', minified);
  return () => {
    rmSync(out, { recursive: true, force: true });
    rmSync(minified, { recursive: true, force: true });
  };
}
