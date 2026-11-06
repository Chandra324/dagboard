// Workers and frames on a foreign page: in an AI client's frame, the page is at the
// client's sandbox origin, and the app's files on dagboard.ai (app-origin.ts). A worker's
// script must be on the page's origin, so a worker starts from a blob: URL whose module imports its
// script. With import(), not a static import: a module worker's static imports are fetched as the
// worker's own script, which the client's `worker-src 'self' blob:` refuses from another origin,
// and import() as a script, which its `script-src` allows from the app's files. The blob's module
// holds the messages that come before the script has loaded, which would find no listener, and
// gives them to it once it has. The client allows no frame from another site, and no Service Worker of the app's serves
// there, so each of the app's own frames, the Pyodide hosts' and the outside widgets', is its
// document in a blob: URL, which the `sandbox` attribute puts in an opaque origin. A blob: document
// keeps the page's CSP, which is the client's, and its own policy goes in a meta element: both
// apply. A meta element can't carry `frame-ancestors` or `sandbox`, which the attribute does.
import { FOREIGN_PAGE } from './app-origin.ts';

/**
 * The blob: module that starts the worker script at `url`: it imports it, then gives it the
 * messages that came first, with their ports. A script that doesn't load fails the worker, as an
 * uncaught error, which the Worker's `error` event gets.
 */
export const startingModule = (url: string): string => `const held = [];
const hold = (event) => {
  event.stopImmediatePropagation();
  held.push(event);
};
addEventListener('message', hold);
import(${JSON.stringify(url)}).then(
  () => {
    removeEventListener('message', hold);
    for (const { data, ports } of held) {
      dispatchEvent(new MessageEvent('message', { data, ports: [...ports] }));
    }
  },
  (error) => setTimeout(() => {
    throw error;
  }),
);
`;

/**
 * A module worker that runs the script at `url`: `new Worker(url)`, or on a foreign page a worker
 * whose blob: module imports it (startingModule).
 */
export function moduleWorker(url: string, options: WorkerOptions = {}): Worker {
  if (!FOREIGN_PAGE) {
    return new Worker(url, { ...options, type: 'module' });
  }
  const script = URL.createObjectURL(new Blob([startingModule(url)], { type: 'text/javascript' }));
  return new Worker(script, { ...options, type: 'module' });
}

/** `policy` without the directives a meta element can't carry. */
export function metaPolicy(policy: string): string {
  return policy
    .split(';')
    .map((directive) => directive.trim())
    .filter((directive) => directive !== '' && !/^(frame-ancestors|sandbox|report-uri|report-to)(\s|$)/.test(directive))
    .join('; ');
}

const escapeAttribute = (text: string): string => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;');

/**
 * The frame document `html` in a blob: URL, with `policy`'s directives that a meta element can
 * carry in a meta element first in its head. A frame of it needs `sandbox`, for an opaque origin.
 */
export function frameDocumentUrl(html: string, policy: string): string {
  const meta = `<meta http-equiv="Content-Security-Policy" content="${escapeAttribute(metaPolicy(policy))}" />`;
  const head = html.indexOf('<head>');
  if (head < 0) {
    throw new Error('the frame document has no <head>');
  }
  const at = head + '<head>'.length;
  return URL.createObjectURL(new Blob([`${html.slice(0, at)}\n    ${meta}${html.slice(at)}`], { type: 'text/html' }));
}
