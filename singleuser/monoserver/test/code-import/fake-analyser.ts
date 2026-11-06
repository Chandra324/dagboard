// A fake of the pool's analyser, for the conversion's tests without Pyodide: it answers
// bridge-core's expected analyses of its samples, and reads a notebook's cells, or any other file
// whole, as bridge-core's read_code does. It refuses every other file, as the analyser refuses a
// notebook in an older format. For a project's zip, it answers the sample project's expected
// overview, and reads a file of the zip as it reads one alone, after unzipping it, but analyses it
// only to its name and size, and refuses hidden files, which a project leaves out. Of
// a workbook, alone or in a zip, it answers the sales sample's analysis, its cells as the
// ranges' names, and its Orders table of 20 rows. Of a CSV file alone, it answers the
// regional sales sample's analysis, and the file itself as its table's data file. It refuses any
// other file, as the analyser does. The Pyodide tests run the real one
// (test/pyodide/conversion.test.ts).

import { readFileSync } from 'node:fs';
import { unzipSync } from 'fflate';
import { Code, RpcError } from '@microquant/contracts/rpc';
import type { CodeFile, CodeStep, SheetCells, SheetTable } from '@microquant/contracts/runtime-worker';
import type { CodeAnalyser } from '../../src/code-import/index.ts';

/** bridge-core's samples (common/workers/py/tests/analysis), with their expected analyses. */
export const SAMPLES = new URL('../../../../common/workers/py/tests/analysis/', import.meta.url);

/** A sample's bytes, such as `notebooks/sales_report.ipynb`. */
export const sample = (path: string): Uint8Array => new Uint8Array(readFileSync(new URL(path, SAMPLES)));

const decoder = new TextDecoder();

/** The sales sample's Orders table, as its data file: 20 days of orders, the units rising from 2. */
export const ORDERS: SheetTable = {
  path: 'sales/Orders.csv',
  text: ['Date,Region,Units,Price', ...Array.from({ length: 20 }, (_, i) => `2024-01-${String(3 + i).padStart(2, '0')},${i % 2 === 0 ? 'South' : 'North'},${2 + i},2.5`)]
    .join('\n') + '\n',
};

export class FakeAnalyser implements CodeAnalyser {
  /** Each call: its method, the file's name, as `<zip>/<path>` for a file of a zip, and the steps or ranges asked for. */
  readonly calls: [method: string, name: string, steps?: readonly string[]][] = [];

  async analyzeCode(file: CodeFile, signal: AbortSignal): Promise<string> {
    signal.throwIfAborted();
    const { name, data } = member(file);
    this.calls.push(['analyzeCode', name]);
    if (file.member !== undefined) {
      return JSON.stringify({ schemaVersion: 1, source: { name, size: data.length } });
    }
    const expected = ['notebooks', 'modules'].map((folder) => new URL(`${folder}/${name.replace(/\.[^.]+$/, '')}.analysis.json`, SAMPLES));
    for (const url of expected) {
      try {
        return JSON.stringify(JSON.parse(readFileSync(url, 'utf8')));
      } catch {
        // Not this folder's
      }
    }
    throw new RpcError(Code.INVALID_ARGUMENT, `${name} is in nbformat 3, and only nbformat 4 can be analysed`);
  }

  async readCode(file: CodeFile, signal: AbortSignal): Promise<string> {
    signal.throwIfAborted();
    const { name, data } = member(file);
    const { steps } = file;
    this.calls.push(steps === undefined ? ['readCode', name] : ['readCode', name, steps]);
    const text = decoder.decode(data);
    let read: CodeStep[];
    try {
      const { cells } = JSON.parse(text) as { cells: { id?: string; cell_type: string; source: string | string[] }[] };
      read = cells.map(({ id, cell_type: type, source }, i) => {
        const joined = Array.isArray(source) ? source.join('') : source;
        return {
          id: id ?? `cell-${i + 1}`, kind: type === 'code' ? 'code' : type === 'markdown' ? 'markdown' : 'raw',
          lines: { start: 1, end: joined.split('\n').length }, source: joined, truncated: false,
        };
      });
    } catch {
      read = [{
        id: 'file', kind: name.endsWith('.py') ? 'code' : 'raw', lines: { start: 1, end: text.replace(/\n$/, '').split('\n').length }, source: text,
        truncated: false,
      }];
    }
    const missing = (steps ?? []).filter((id) => !read.some((step) => step.id === id));
    if (missing.length > 0) {
      throw new RpcError(Code.INVALID_ARGUMENT, `${name} has no step ${missing.join(', ')}`);
    }
    return JSON.stringify({ file: name, steps: read.filter(({ id }) => steps === undefined || steps.includes(id)), omitted: [] });
  }

  async analyzeProject({ name }: CodeFile, signal: AbortSignal): Promise<string> {
    signal.throwIfAborted();
    this.calls.push(['analyzeProject', name]);
    try {
      return JSON.stringify(JSON.parse(readFileSync(new URL(`projects/${name.replace(/\.zip$/, '')}.analysis.json`, SAMPLES), 'utf8')));
    } catch {
      throw new RpcError(Code.INVALID_ARGUMENT, `${name} isn't a zip that can be read`);
    }
  }

  async analyzeSheet(file: CodeFile, signal: AbortSignal): Promise<string> {
    signal.throwIfAborted();
    const name = sheet(file);
    this.calls.push(['analyzeSheet', name]);
    const sample = isCsv(name) ? stem(name) : 'sales';
    return JSON.stringify(JSON.parse(readFileSync(new URL(`workbooks/${sample}.analysis.json`, SAMPLES), 'utf8')));
  }

  async readSheet(file: CodeFile, signal: AbortSignal): Promise<string> {
    signal.throwIfAborted();
    const name = sheet(file);
    const { ranges } = file;
    this.calls.push(ranges === undefined ? ['readSheet', name] : ['readSheet', name, ranges]);
    const cells: SheetCells = {
      file: name, cells: (ranges ?? ['Inputs!B3']).map((cell) => ({ cell, type: 'number', value: 0.25, formula: null })), withheld: 0, truncated: false,
    };
    return JSON.stringify(cells);
  }

  async sheetTables(file: CodeFile, signal: AbortSignal): Promise<string> {
    signal.throwIfAborted();
    const name = sheet(file);
    this.calls.push(['sheetTables', name]);
    return JSON.stringify(isCsv(name) ? [{ path: `${stem(name)}/${stem(name)}.csv`, text: decoder.decode(file.data) }] : [ORDERS]);
  }
}

const isCsv = (name: string): boolean => /\.csv$/i.test(name);
const stem = (name: string): string => name.slice(name.lastIndexOf('/') + 1).replace(/\.[^.]+$/, '');

// The name of the workbook to read, alone or in its zip, or of a CSV file alone, which the analyser
// refuses for any other file
function sheet(file: CodeFile): string {
  const { name } = member(file);
  if (file.member !== undefined && !/\.xls[xm]$/i.test(name)) {
    throw new RpcError(Code.INVALID_ARGUMENT, `${name} isn't an Excel workbook (.xlsx or .xlsm), which is what can be read as a spreadsheet`);
  }
  if (!/\.xls[xm]$/i.test(name) && !isCsv(name)) {
    throw new RpcError(
      Code.INVALID_ARGUMENT, `${name} isn't an Excel workbook (.xlsx or .xlsm) or a CSV file (.csv), which is what can be read as a spreadsheet`,
    );
  }
  return name;
}

// The file to read: the file itself, or the one at its member in its zip, named `<zip>/<path>`
function member({ name, data, member: path }: CodeFile): { name: string; data: Uint8Array } {
  if (path === undefined) {
    return { name, data };
  }
  const full = `${name}/${path}`;
  if (path.split('/').some((part) => part.startsWith('.'))) {
    throw new RpcError(Code.INVALID_ARGUMENT, `${full} is left out of the project, as a hidden file or folder, so it isn't read`);
  }
  const found = unzipSync(data, { filter: (entry) => entry.name === path })[path];
  if (found === undefined) {
    throw new RpcError(Code.INVALID_ARGUMENT, `${name} has no file ${path}`);
  }
  return { name: full, data: found };
}
