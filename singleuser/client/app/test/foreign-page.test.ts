// Workers and frames on a foreign page. The worker's blob: module imports its script
// with import(), holds the messages that come first and gives them to the script, ports and all,
// once it has loaded, or fails the worker when it doesn't load. A frame document's policy goes in a
// meta element, without the directives one can't carry.
import { resolveObjectURL } from 'node:buffer';
import { describe, expect, it } from 'vitest';
import { frameDocumentUrl, metaPolicy, startingModule } from '../src/foreign-page.ts';

/** Runs startingModule(url) in a worker's scope, with `load` for its import(). */
function startIn(load: (url: string) => Promise<unknown>) {
  const scope = new EventTarget();
  const later: (() => void)[] = [];
  const text = startingModule('https://dagboard.ai/assets/monoserver.worker-1.js');
  expect(text.match(/import\(/g)).toHaveLength(1);
  const run = new Function('addEventListener', 'removeEventListener', 'dispatchEvent', 'setTimeout', 'load', text.replace('import(', 'load('));
  run(
    scope.addEventListener.bind(scope),
    scope.removeEventListener.bind(scope),
    scope.dispatchEvent.bind(scope),
    (callback: () => void) => later.push(callback),
    load,
  );
  return { scope, later };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("a worker's start", () => {
  it('holds the messages that come before its script, and gives them to it with their ports', async () => {
    let loaded!: () => void;
    const loading = new Promise<void>((resolve) => (loaded = resolve));
    const heard: { data: unknown; ports: readonly MessagePort[] }[] = [];
    const early: unknown[] = [];
    const { scope } = startIn((url) => {
      expect(url).toBe('https://dagboard.ai/assets/monoserver.worker-1.js');
      return loading.then(() => scope.addEventListener('message', (event) => heard.push(event as MessageEvent)));
    });
    // A listener the page added, as the script's own would be, hears nothing until it has loaded
    scope.addEventListener('message', (event) => early.push((event as MessageEvent).data));

    const { port1, port2 } = new MessageChannel();
    scope.dispatchEvent(new MessageEvent('message', { data: 'connect', ports: [port1] }));
    scope.dispatchEvent(new MessageEvent('message', { data: 'second' }));
    await flush();
    expect(heard).toEqual([]);
    expect(early).toEqual([]);

    loaded();
    await flush();
    expect(heard.map(({ data }) => data)).toEqual(['connect', 'second']);
    expect(heard[0]!.ports).toEqual([port1]);
    expect(early).toEqual(['connect', 'second']);

    scope.dispatchEvent(new MessageEvent('message', { data: 'after' }));
    expect(heard.map(({ data }) => data)).toEqual(['connect', 'second', 'after']);
    port1.close();
    port2.close();
  });

  it("fails the worker when its script doesn't load", async () => {
    const refused = new TypeError('Failed to fetch dynamically imported module');
    const { later } = startIn(() => Promise.reject(refused));
    await flush();
    expect(later).toHaveLength(1);
    expect(() => later[0]!()).toThrow(refused);
  });
});

describe("a frame document's policy", () => {
  it("leaves out what a meta element can't carry", () => {
    expect(metaPolicy("default-src 'none'; frame-ancestors 'self';sandbox allow-scripts; script-src blob:; report-uri /r; report-to x;  ")).toBe(
      "default-src 'none'; script-src blob:",
    );
    expect(metaPolicy('frame-ancestorsx a')).toBe('frame-ancestorsx a');
  });

  it('goes first in the head of the blob: document', async () => {
    const url = frameDocumentUrl('<!doctype html><html><head><title>x</title></head><body></body></html>', `default-src 'none'; frame-ancestors *; img-src "a"&b`);
    expect(url.startsWith('blob:')).toBe(true);
    const blob = resolveObjectURL(url)!;
    expect(blob.type).toBe('text/html');
    expect(await blob.text()).toBe(
      '<!doctype html><html><head>\n    <meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src &quot;a&quot;&amp;b" /><title>x</title></head><body></body></html>',
    );
    URL.revokeObjectURL(url);
    expect(() => frameDocumentUrl('<html><body></body></html>', '')).toThrow('no <head>');
  });
});
