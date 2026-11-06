// What the app's build resolves differently from npm: `@iconify/react` is the app's
// offline module in `vite build`, as in the tests, so the bundle has no code that asks Iconify's
// API for icons, while `@iconify/react/offline` is still Iconify's.
import { fileURLToPath } from 'node:url';
import { BuildEnvironment, createIdResolver, resolveConfig } from 'vite';
import { describe, expect, it } from 'vitest';

const APP = fileURLToPath(new URL('..', import.meta.url));

describe("the app's build", () => {
  it("resolves @iconify/react to the app's offline module, and nothing else of Iconify's", async () => {
    const config = await resolveConfig({ root: APP, configFile: `${APP}vite.config.ts`, logLevel: 'silent' }, 'build');
    const client = new BuildEnvironment('client', config);
    const resolve = (id: string) => createIdResolver(config)(client, id, `${APP}src/main.tsx`);

    expect(await resolve('@iconify/react')).toBe(`${APP}src/icons/iconify.tsx`);
    expect(await resolve('@iconify/react/offline')).toMatch(/node_modules\/@iconify\/react\/dist\/offline\.js$/);
  });
});
