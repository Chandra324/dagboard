// The editors' Monaco: monaco-editor from the app's own files, with the editor's
// features and only the languages that the shared editors set, Python and R for bricks and CSS for
// widgets. R's tokenizer is a chunk of its own, which Monaco loads only once an R brick's editor
// opens. ui-core loads it through the loadMonaco slot (shell-slots.ts), so it's a chunk of its
// own that the brick page and the CSS editor load, and its workers are Vite's, which start as the
// page allows: from a blob: URL in an AI client's frame (foreign-page.ts).
import 'monaco-editor/features/register.all.js';
import 'monaco-editor/languages/definitions/python/register.js';
import 'monaco-editor/languages/definitions/r/register.js';
// CSS's tokenizer, and its language service, which runs in the CSS worker
import 'monaco-editor/languages/definitions/css/register.js';
import 'monaco-editor/languages/features/css/register.js';
import * as monaco from 'monaco-editor/editor.js';
import EDITOR_WORKER from 'monaco-editor/editor/editor.worker.js?worker&url';
import CSS_WORKER from 'monaco-editor/languages/features/css/css.worker.js?worker&url';
import { appBaseUrl } from './app-origin.ts';
import { moduleWorker } from './foreign-page.ts';

const CSS_LABELS = new Set(['css', 'scss', 'less']);

self.MonacoEnvironment = {
  // CSS has a language worker; the editor's own work runs in the editor worker
  getWorker: (_moduleId, label) => moduleWorker(new URL(CSS_LABELS.has(label) ? CSS_WORKER : EDITOR_WORKER, appBaseUrl()).href),
};

export { monaco };
