// @vitest-environment jsdom
// The example package, Text Input rebuilt as an outside widget: its manifest, its build into one
// classic script, and that script, run with the frame's port, against what the host posts.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatProblems } from '@microquant/contracts/json-schema';
import { readPackageFile } from '@microquant/contracts/widget-packages';
import { manifestProblems } from '@microquant/contracts/widgets';
import catalog from '@microquant/contracts/ai/widget-catalog.json' with { type: 'json' };
import { describe, expect, inject, it, vi } from 'vitest';
import { PORT_GLOBAL, PROTOCOL_VERSION } from '../src/protocol.ts';
import { LIGHT_THEME } from '../src/theme.ts';
import { wire } from '../src/values.ts';

const EXAMPLE = join(dirname(fileURLToPath(import.meta.url)), '..', 'examples', 'text-input');
// Only to check that nothing is posted in that time: what a case expects to arrive, it waits for with vi.waitFor
const tick = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('the example package', () => {
  // Built by build-example.ts
  const out = inject('example');

  it('has a valid manifest, with a type of its own', () => {
    const manifest: unknown = JSON.parse(readFileSync(join(EXAMPLE, 'widget.json'), 'utf8'));
    expect(formatProblems(manifestProblems(manifest))).toEqual([]);
    const builtIn = (catalog as { widgets: { kind: string; subType: string }[] }).widgets;
    expect(builtIn.some((w) => w.subType === 'Text Input')).toBe(true);
    expect(builtIn.some((w) => w.subType === (manifest as { widget: { subType: string } }).widget.subType)).toBe(false);
  });

  it('builds into its manifest, one classic script with no imports, unminified, and its stylesheet', () => {
    expect(readFileSync(join(out, 'widget.json'), 'utf8')).toBe(readFileSync(join(EXAMPLE, 'widget.json'), 'utf8'));
    const script = readFileSync(join(out, 'widget.js'), 'utf8');
    expect(script).toMatch(/^"use strict";\n\(function\(\) \{\n/);
    // As people read it in a repo: indented, one statement a line, with the SDK's own names
    expect(Math.max(...script.split('\n').map((line) => line.length))).toBeLessThan(200);
    expect(script).toContain('function connect(render) {');
    expect(script).not.toMatch(/\bimport\s*[({"'*]|\bexport\s|import\.meta/);
    expect(readFileSync(join(out, 'widget.css'), 'utf8')).toBe(readFileSync(join(EXAMPLE, 'widget.css'), 'utf8'));
  });

  it('builds minified on request, with no lines to read and the same manifest', () => {
    const minified = inject('minified');
    const script = readFileSync(join(minified, 'widget.js'), 'utf8');
    expect(script.length).toBeLessThan(readFileSync(join(out, 'widget.js'), 'utf8').length);
    expect(script.trim().split('\n').length).toBeLessThan(5);
    expect(script).not.toContain('function connect(render) {');
    expect(script).not.toMatch(/\bimport\s*[({"'*]|\bexport\s|import\.meta|process\.env/);
    expect(readFileSync(join(minified, 'widget.json'), 'utf8')).toBe(readFileSync(join(EXAMPLE, 'widget.json'), 'utf8'));
  });

  it('is packed into the file an app installs, which reads back as the built package', async () => {
    const file = new Uint8Array(readFileSync(join(out, 'microquant-example-text-input-0.1.0.tgz')));
    const { pkg, pin } = await readPackageFile(file);
    expect(pin).toMatchObject({ name: '@microquant/example-text-input', version: '0.1.0' });
    expect(pkg.manifest).toEqual(JSON.parse(readFileSync(join(EXAMPLE, 'widget.json'), 'utf8')));
    expect(pkg.script).toBe(readFileSync(join(out, 'widget.js'), 'utf8'));
    expect(pkg.stylesheet).toBe(readFileSync(join(out, 'widget.css'), 'utf8'));
  });

  it('draws its label and value, and posts what is typed once typing stops', async () => {
    document.body.replaceChildren();
    const channel = new MessageChannel();
    Object.defineProperty(globalThis, PORT_GLOBAL, { value: channel.port2, configurable: true });
    const received: unknown[] = [];
    channel.port1.onmessage = (event) => received.push(event.data);
    // As the frame runs it, from a blob: URL
    new Function(readFileSync(join(out, 'widget.js'), 'utf8'))();
    await vi.waitFor(() => expect(received).toEqual([{ type: 'ready', protocol: PROTOCOL_VERSION }]));

    channel.port1.postMessage({ type: 'theme', theme: LIGHT_THEME });
    channel.port1.postMessage({
      type: 'props',
      props: { label: 'Symbol', disabled: false, required: true, settings: {}, inputs: {}, outputs: { '': wire.str('AAPL') } },
    });
    await vi.waitFor(() => expect(document.querySelector('input')?.value).toBe('AAPL'));
    const field = document.querySelector('input')!;
    expect(document.querySelector('label')?.textContent).toBe('Symbol *');
    expect(field.value).toBe('AAPL');
    expect(field.required).toBe(true);

    field.value = 'MSFT';
    field.dispatchEvent(new Event('input'));
    await tick(300);
    expect(received.filter((m) => (m as { type: string }).type === 'update')).toEqual([]);
    await vi.waitFor(() => expect(received.at(-1)).toEqual({ type: 'update', outputs: { '': wire.str('MSFT') } }), { timeout: 2_000 });

    channel.port1.postMessage({
      type: 'props',
      props: { label: 'Symbol', disabled: true, required: false, settings: {}, inputs: {}, outputs: { '': wire.str('IBM') } },
    });
    await vi.waitFor(() => expect(field.value).toBe('IBM'));
    expect(field.disabled).toBe(true);
    delete (globalThis as Record<string, unknown>)[PORT_GLOBAL];
  });

  it('draws the same, minified', async () => {
    document.body.replaceChildren();
    const channel = new MessageChannel();
    Object.defineProperty(globalThis, PORT_GLOBAL, { value: channel.port2, configurable: true });
    const received: unknown[] = [];
    channel.port1.onmessage = (event) => received.push(event.data);
    new Function(readFileSync(join(inject('minified'), 'widget.js'), 'utf8'))();
    await vi.waitFor(() => expect(received).toEqual([{ type: 'ready', protocol: PROTOCOL_VERSION }]));
    channel.port1.postMessage({
      type: 'props',
      props: { label: 'Symbol', disabled: false, required: true, settings: {}, inputs: {}, outputs: { '': wire.str('AAPL') } },
    });
    await vi.waitFor(() => expect(document.querySelector('input')?.value).toBe('AAPL'));
    expect(document.querySelector('label')?.textContent).toBe('Symbol *');
    delete (globalThis as Record<string, unknown>)[PORT_GLOBAL];
  });
});
