// The Pyodide hosts' frame's document: its bootstrap's hash, a policy that sandboxes it
// and lets its workers call any host but load nothing else, and its headers.
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  FRAME_DOCUMENT, FRAME_FILE, FRAME_HEADERS, FRAME_LOAD, FRAME_POLICY, FRAME_SCRIPT, FRAME_SCRIPT_HASH, PORT_GLOBAL,
} from '../src/frame-document.ts';

const directives = () => new Map(FRAME_POLICY.split('; ').map((d) => [d.split(' ')[0]!, d.split(' ').slice(1)]));

describe("the Pyodide hosts' frame", () => {
  it("has the bootstrap's hash in its policy", () => {
    const hash = `sha256-${createHash('sha256').update(FRAME_SCRIPT, 'utf8').digest('base64')}`;
    expect(FRAME_SCRIPT_HASH, 'FRAME_SCRIPT changed: set FRAME_SCRIPT_HASH to this').toBe(hash);
    expect(directives().get('script-src')).toEqual([`'${hash}'`, 'blob:', 'data:', "'wasm-unsafe-eval'"]);
  });

  it('is sandboxed with scripts alone, by its policy', () => {
    expect(directives().get('sandbox')).toEqual(['allow-scripts']);
  });

  it('lets its workers, from blob: URLs or data: URLs, call any host, and loads nothing else', () => {
    const policy = directives();
    expect(policy.get('default-src')).toEqual(["'none'"]);
    expect(policy.get('worker-src')).toEqual(['blob:', 'data:']);
    expect(policy.get('connect-src')).toEqual(['https:', 'http:']);
    for (const loading of ['frame-src', 'child-src', 'img-src', 'style-src', 'font-src', 'media-src', 'object-src', 'manifest-src']) {
      expect(policy.has(loading), loading).toBe(false);
    }
    expect(policy.get('form-action')).toEqual(["'none'"]);
    expect(policy.get('base-uri')).toEqual(["'none'"]);
    expect(policy.get('frame-ancestors')).toEqual(["'self'"]);
    for (const [name, sources] of policy) {
      if (name.endsWith('-src')) {
        expect(sources, name).not.toContain("'self'");
        expect(sources, name).not.toContain("'unsafe-eval'");
        expect(sources, name).not.toContain("'unsafe-inline'");
      }
    }
  });

  it('is one document with the bootstrap as its only script', () => {
    expect(FRAME_FILE).toBe('pyodide-frame.html');
    expect(FRAME_DOCUMENT.match(/<script/g)).toHaveLength(1);
    expect(FRAME_DOCUMENT).toContain(`<script>${FRAME_SCRIPT}</script>`);
    expect(FRAME_DOCUMENT).not.toMatch(/\ssrc=|\shref=/);
    expect(FRAME_SCRIPT).toContain(JSON.stringify(FRAME_LOAD));
    expect(FRAME_SCRIPT).toContain(JSON.stringify(PORT_GLOBAL));
  });

  it('goes with its policy and a CORP that lets its opaque origin load it', () => {
    expect(FRAME_HEADERS).toEqual({ 'Content-Security-Policy': FRAME_POLICY, 'Cross-Origin-Resource-Policy': 'cross-origin' });
  });
});
