import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { FRAME_DOCUMENT, FRAME_FILE, FRAME_HEADERS, FRAME_POLICY, FRAME_SCRIPT, FRAME_SCRIPT_HASH, FRAME_STYLE } from '../src/frame-document.ts';
import { FRAME_SANDBOX, LOAD, PORT_GLOBAL } from '../src/protocol.ts';

const directives = () => new Map(FRAME_POLICY.split('; ').map((d) => [d.split(' ')[0]!, d.split(' ').slice(1)]));

describe("the widgets' frame", () => {
  it("has the bootstrap's hash in its policy", () => {
    const hash = `sha256-${createHash('sha256').update(FRAME_SCRIPT, 'utf8').digest('base64')}`;
    expect(FRAME_SCRIPT_HASH, 'FRAME_SCRIPT changed: set FRAME_SCRIPT_HASH to this').toBe(hash);
    expect(directives().get('script-src')).toEqual([`'${hash}'`, 'blob:']);
  });

  it('lets nothing in the frame reach the network', () => {
    const policy = directives();
    expect(policy.get('default-src')).toEqual(["'none'"]);
    for (const fetching of ['connect-src', 'frame-src', 'child-src', 'worker-src', 'media-src', 'object-src', 'manifest-src']) {
      expect(policy.has(fetching), fetching).toBe(false);
    }
    expect(policy.get('img-src')).toEqual(['data:', 'blob:']);
    expect(policy.get('font-src')).toEqual(['data:', 'blob:']);
    expect(policy.get('style-src')).toEqual(["'unsafe-inline'", 'blob:']);
    expect(policy.get('form-action')).toEqual(["'none'"]);
    expect(policy.get('base-uri')).toEqual(["'none'"]);
    expect(policy.get('frame-ancestors')).toEqual(["'self'"]);
    expect(FRAME_POLICY).not.toMatch(/https?:|'self'.*script|unsafe-eval/);
  });

  it('is one document with the bootstrap as its only script', () => {
    expect(FRAME_FILE).toBe('widget-frame.html');
    expect(FRAME_DOCUMENT.match(/<script/g)).toHaveLength(1);
    expect(FRAME_DOCUMENT).toContain(`<script>${FRAME_SCRIPT}</script>`);
    expect(FRAME_DOCUMENT).not.toMatch(/\ssrc=|\shref=/);
    expect(FRAME_SCRIPT).toContain(JSON.stringify(LOAD));
    expect(FRAME_SCRIPT).toContain(JSON.stringify(PORT_GLOBAL));
  });

  it("keeps its content's margins inside the body, whose height an input's frame takes", () => {
    // A flow root: a first paragraph's or heading's margins don't collapse through the body, so
    // the body's box, which the SDK measures, holds them
    expect(FRAME_STYLE).toMatch(/(^|\})body\{[^}]*display:flow-root/);
    expect(FRAME_DOCUMENT).toContain(`<style>${FRAME_STYLE}</style>`);
  });

  it('goes with its policy and a CORP that lets its opaque origin load it', () => {
    expect(FRAME_HEADERS).toEqual({ 'Content-Security-Policy': FRAME_POLICY, 'Cross-Origin-Resource-Policy': 'cross-origin' });
  });

  it('is sandboxed with scripts and nothing else', () => {
    expect(FRAME_SANDBOX).toBe('allow-scripts');
  });

  it("stops a widget whose code fails with a reason the user can read, whatever it threw or rejected with", () => {
    const listeners = new Map<string, (event: Record<string, unknown>) => void>();
    const posted: unknown[] = [];
    const port = { postMessage: (message: unknown) => posted.push(message) };
    const element = () => ({});
    const window: Record<string, unknown> = {
      addEventListener: (type: string, listener: (event: Record<string, unknown>) => void) => listeners.set(type, listener),
      removeEventListener: () => {},
    };
    window.parent = window;
    const document = { createElement: element, head: { append: () => {} } };
    const url = { createObjectURL: () => 'blob:widget' };
    new Function('window', 'document', 'URL', 'Blob', FRAME_SCRIPT)(window, document, url, class {});
    listeners.get('message')!({ source: window, ports: [port], data: { type: LOAD, script: '' } });

    const realm = { name: 'Error', message: 'from another realm' };
    const reasons: [unknown, string][] = [
      [new Error('the ticker is empty'), 'the ticker is empty'],
      [realm, 'from another realm'],
      ['no data', 'no data'],
      [404, '404'],
      [{ code: 1 }, '{"code":1}'],
      [undefined, "The widget's code failed"],
      [null, "The widget's code failed"],
      [{}, "The widget's code failed"],
      [new Error(''), "The widget's code failed"],
    ];
    for (const [reason] of reasons) {
      listeners.get('unhandledrejection')!({ reason });
    }
    listeners.get('error')!({ message: '' });
    expect(posted).toEqual([
      ...reasons.map(([, message]) => ({ type: 'error', message })),
      { type: 'error', message: "The widget's script failed" },
    ]);
  });
});
