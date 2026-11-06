import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { describeWidgets, installedWidgetEntry, slotDataType, widgetCatalog } from '../src/ai.ts';
import {
  checkPackageFile,
  MAX_PACKAGE_BYTES,
  MAX_SCRIPT_BYTES,
  packageFileName,
  packageFiles,
  readPackageFile,
  readWidgetFolder,
  sha256Hex,
  widgetFolder,
  widgetFileSha256s,
  widgetFilesSha256,
  widgetFolderFiles,
  widgetFolders,
  WidgetPackageError,
  writePackageFile,
} from '../src/widget-packages.ts';
import type { WidgetManifest, WidgetPackage } from '../src/widgets.ts';

const manifest = (changes: Partial<WidgetManifest> = {}): WidgetManifest => ({
  manifestVersion: 1,
  name: '@acme/candlestick',
  version: '1.2.0',
  license: 'MIT',
  repository: 'https://github.com/acme/candlestick',
  script: 'dist/widget.js',
  stylesheet: 'widget.css',
  widget: {
    kind: 'visualization',
    subType: 'Candlestick',
    icon: 'tabler:chart-candle',
    inputs: [{ name: '', type: 'float', container: 'series' }],
    outputs: [{ name: 'Selected', type: 'datetime', container: 'array' }],
    settings: [{ name: 'CSS', type: 'css', container: 'scalar', value: '' }],
    layout: { col: 0, row: 0, w: 6, h: 4 },
  },
  ...changes,
});

const pkg = (changes: Partial<WidgetManifest> = {}): WidgetPackage => ({
  manifest: manifest(changes),
  script: 'document.body.textContent = "é";\n',
  stylesheet: 'body { margin: 0 }\n',
});

interface Entry {
  name: string;
  data?: Uint8Array | string;
  type?: string;
  /** A wrong checksum. */
  damaged?: boolean;
}

// A ustar tarball, written by hand, so that the tests can give it what a writer wouldn't
function tar(entries: Entry[], end = true): Uint8Array {
  const blocks: Uint8Array[] = [];
  const put = (header: Uint8Array, at: number, text: string) => header.set(new TextEncoder().encode(text), at);
  for (const { name, data = '', type = '0', damaged } of entries) {
    const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
    const header = new Uint8Array(512);
    put(header, 0, name);
    put(header, 100, '0000644\0');
    put(header, 124, `${bytes.length.toString(8).padStart(11, '0')}\0`);
    put(header, 136, '00000000000\0');
    put(header, 148, '        ');
    put(header, 156, type);
    put(header, 257, 'ustar\x0000');
    const sum = header.reduce((a, b) => a + b, 0) + (damaged ? 1 : 0);
    put(header, 148, `${sum.toString(8).padStart(6, '0')}\0 `);
    blocks.push(header, bytes, new Uint8Array((512 - (bytes.length % 512)) % 512));
  }
  if (end) blocks.push(new Uint8Array(1024));
  const out = new Uint8Array(blocks.reduce((sum, b) => sum + b.length, 0));
  blocks.reduce((at, b) => (out.set(b, at), at + b.length), 0);
  return out;
}

const tgz = (entries: Entry[], end = true) => new Uint8Array(gzipSync(tar(entries, end)));

const files = (root: string, m: WidgetManifest = manifest()): Entry[] => [
  { name: `${root}widget.json`, data: JSON.stringify(m) },
  { name: `${root}dist/widget.js`, data: 'run()' },
  { name: `${root}widget.css`, data: 'p {}' },
];

async function refused(bytes: Uint8Array, reason = 'invalid'): Promise<string> {
  const err = await readPackageFile(bytes).then(
    () => undefined,
    (e: unknown) => e,
  );
  expect(err).toBeInstanceOf(WidgetPackageError);
  expect((err as WidgetPackageError).reason).toBe(reason);
  return (err as Error).message;
}

describe('a package file', () => {
  it('is written as npm packs one, and reads back as the package, pinned by its SHA-256', async () => {
    const bytes = await writePackageFile(pkg());
    const { pkg: read, pin, size } = await readPackageFile(bytes);
    expect(read).toEqual(pkg());
    expect(pin).toEqual({ name: '@acme/candlestick', version: '1.2.0', sha256: await sha256Hex(bytes) });
    expect(pin.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(size).toBe(bytes.length);
  });

  it('is the same bytes for the same package', async () => {
    expect(await writePackageFile(pkg())).toEqual(await writePackageFile(pkg()));
  });

  it('keeps its files under package/, with npm\'s fixed time and no owner', async () => {
    const { gunzipSync } = await import('node:zlib');
    const raw = gunzipSync(await writePackageFile(pkg()));
    const name = (at: number) => new TextDecoder().decode(raw.subarray(at, at + 100)).replace(/\0.*$/s, '');
    expect(name(0)).toBe('package/dist/widget.js');
    const mtime = new TextDecoder().decode(raw.subarray(136, 147));
    expect(parseInt(mtime, 8)).toBe(499162500);
  });

  it('may keep its files at its root, or in any one top folder', async () => {
    expect((await readPackageFile(tgz(files('')))).pkg.script).toBe('run()');
    expect((await readPackageFile(tgz(files('./candlestick/')))).pkg.stylesheet).toBe('p {}');
  });

  it('gives every file it holds, with its root, where reading it gives only the ones its manifest names', async () => {
    const { root, files: held } = await packageFiles(tgz([...files('package/'), { name: 'package/extra.js', data: 'more()' }, { name: 'other/notes.txt', data: 'hi' }]));
    expect(root).toBe('package/');
    expect([...held.keys()]).toEqual(['package/widget.json', 'package/dist/widget.js', 'package/widget.css', 'package/extra.js', 'other/notes.txt']);
    expect(new TextDecoder().decode(held.get('package/extra.js'))).toBe('more()');
    await expect(packageFiles(new TextEncoder().encode('not a package'))).rejects.toThrow("the file isn't a package");
  });

  it('reads a path from a pax header or a GNU long name, and leaves out folders and links', async () => {
    const long = `package/${'deep/'.repeat(30)}widget.js`;
    const m = manifest({ script: long.slice('package/'.length), stylesheet: undefined });
    const pax = (path: string) => {
      const record = ` path=${path}\n`;
      let length = record.length;
      length += String(length + String(length).length).length;
      return `${length}${record}`;
    };
    const bytes = tgz([
      { name: 'package/', type: '5' },
      { name: 'package/widget.json', data: JSON.stringify(m) },
      { name: 'PaxHeader', type: 'x', data: pax(long) },
      { name: 'ignored-name', data: 'from pax' },
      { name: 'package/link.js', type: '2' },
    ]);
    expect((await readPackageFile(bytes)).pkg.script).toBe('from pax');
    const gnu = tgz([
      { name: 'package/widget.json', data: JSON.stringify(m) },
      { name: '././@LongLink', type: 'L', data: `${long}\0` },
      { name: 'cut', data: 'from a long name' },
    ]);
    expect((await readPackageFile(gnu)).pkg.script).toBe('from a long name');
  });

  it('refuses what isn\'t a gzipped tarball', async () => {
    expect(await refused(new TextEncoder().encode('{"manifestVersion": 1}'))).toMatch(/gzipped tarball/);
    expect(await refused(Uint8Array.from([0x1f, 0x8b, 8, 0, 0, 0, 0, 0, 0, 3, 1, 2, 3]))).toMatch(/isn't a gzipped tarball/);
  });

  it('refuses a damaged tarball', async () => {
    const damaged = files('package/');
    damaged[1] = { ...damaged[1]!, damaged: true };
    expect(await refused(tgz(damaged))).toMatch(/checksum/);
    // widget.json's header and data, then the script's header, and 2 of its 5 bytes
    const whole = tar(files('package/'));
    const script = 512 + Math.ceil(JSON.stringify(manifest()).length / 512) * 512;
    expect(await refused(new Uint8Array(gzipSync(whole.subarray(0, script + 512 + 2))))).toMatch(/ends inside a file/);
    expect(await refused(new Uint8Array(gzipSync(whole.subarray(0, script + 100))))).toMatch(/ends inside a header/);
  });

  it('refuses a file larger than the limit, and one that unzips into more than its limit', async () => {
    expect(await refused(new Uint8Array(MAX_PACKAGE_BYTES + 1))).toMatch(/more than the/);
    const bomb = tgz([...files('package/'), { name: 'package/zeros', data: new Uint8Array(51 * 1024 * 1024) }]);
    expect(bomb.length).toBeLessThan(MAX_PACKAGE_BYTES);
    expect(await refused(bomb)).toMatch(/unzips into more than/);
  });

  it('refuses a package without one widget.json', async () => {
    expect(await refused(tgz([{ name: 'package/x.js', data: '' }]))).toMatch(/has no widget\.json/);
    expect(await refused(tgz([...files('a/'), ...files('b/')]))).toMatch(/more than one folder: a\/, b\//);
  });

  it('refuses a manifest that isn\'t JSON or isn\'t valid, and says when one is newer', async () => {
    expect(await refused(tgz([{ name: 'widget.json', data: '{' }]))).toMatch(/isn't JSON/);
    const bad = files('', { ...manifest(), license: '' } as WidgetManifest);
    expect(await refused(tgz(bad))).toMatch(/widget\.json isn't valid: .*license/);
    const newer = files('', { ...manifest(), manifestVersion: 2 } as unknown as WidgetManifest);
    expect(await refused(tgz(newer), 'newer')).toMatch(/version 2, newer than 1/);
  });

  it('refuses a package without the files its manifest names, or with them twice, or not in UTF-8', async () => {
    const [json, script, css] = files('');
    expect(await refused(tgz([json!, css!]))).toMatch(/has no dist\/widget\.js, its manifest's script/);
    expect(await refused(tgz([json!, script!]))).toMatch(/has no widget\.css, its manifest's stylesheet/);
    expect(await refused(tgz([json!, script!, css!, script!]))).toMatch(/holds dist\/widget\.js twice/);
    expect(await refused(tgz([json!, { name: 'dist/widget.js', data: Uint8Array.of(0xff, 0xfe) }, css!]))).toMatch(/isn't UTF-8/);
  });

  it('is checked against its pin', async () => {
    const bytes = await writePackageFile(pkg());
    const { pin } = await readPackageFile(bytes);
    expect((await checkPackageFile(bytes, pin)).pkg).toEqual(pkg());
    const other = await writePackageFile({ ...pkg(), script: 'changed()' });
    await expect(checkPackageFile(other, pin)).rejects.toMatchObject({ reason: 'changed', message: expect.stringMatching(/isn't the package installed/) });
    await expect(checkPackageFile(bytes, { ...pin, version: '1.3.0' })).rejects.toMatchObject({ reason: 'changed', message: expect.stringMatching(/says it's @acme\/candlestick 1\.2\.0/) });
  });

  it('isn\'t written from an invalid manifest, or a stylesheet its manifest doesn\'t name', async () => {
    await expect(writePackageFile(pkg({ version: 'one' }))).rejects.toThrow(/manifest isn't valid/);
    await expect(writePackageFile({ ...pkg(), stylesheet: undefined })).rejects.toThrow(/stylesheet and its manifest's don't agree/);
  });

  it('is named as npm names it', () => {
    expect(packageFileName({ name: '@acme/candlestick', version: '1.2.0' })).toBe('acme-candlestick-1.2.0.tgz');
    expect(packageFileName({ name: 'gauge', version: '0.1.0-rc.1' })).toBe('gauge-0.1.0-rc.1.tgz');
  });
});

describe("a widget's folder in a dagboard repo", () => {
  const folder = 'widgets/Candlestick/';
  const text = (value: string) => new TextEncoder().encode(value);

  // The error readWidgetFolder() throws for these files
  function refusedFolder(files: Map<string, Uint8Array>, reason = 'invalid', at = folder): string {
    let err: unknown;
    try {
      readWidgetFolder(files, at);
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(WidgetPackageError);
    expect((err as WidgetPackageError).reason).toBe(reason);
    return (err as Error).message;
  }

  it('is named after its type, as a dagboard file is after its title', () => {
    expect(widgetFolder('Candlestick')).toBe(folder);
    expect(widgetFolder('P&L / day')).toBe('widgets/P&L %2F day/');
    expect(widgetFolder('con')).toBe('widgets/%63on/');
  });

  it('holds its widget.json and the script and stylesheet it names, as they are, and reads back as the package', () => {
    const files = widgetFolderFiles(pkg());
    expect([...files.keys()]).toEqual([`${folder}widget.json`, `${folder}dist/widget.js`, `${folder}widget.css`]);
    expect(new TextDecoder().decode(files.get(`${folder}widget.json`))).toBe(`${JSON.stringify(manifest(), null, 2)}\n`);
    expect(new TextDecoder().decode(files.get(`${folder}dist/widget.js`))).toBe(pkg().script);
    // Its sources in src/ and other files are left out
    files.set(`${folder}src/index.ts`, text('export {};\n'));
    expect(readWidgetFolder(files, folder)).toEqual(pkg());
    const plain = widgetFolderFiles(pkg({ stylesheet: undefined }));
    expect([...plain.keys()]).toEqual([`${folder}widget.json`, `${folder}dist/widget.js`]);
  });

  it('has a SHA-256 of its files that sha256sum gives in the folder, whatever gzip does', async () => {
    // sha256sum dist/widget.js widget.css widget.json | sha256sum
    const hex = (bytes: Uint8Array | string) => createHash('sha256').update(bytes).digest('hex');
    const files = widgetFolderFiles(pkg());
    const sums = ['dist/widget.js', 'widget.css', 'widget.json'].map((path) => `${hex(files.get(`${folder}${path}`)!)}  ${path}\n`).join('');
    expect(await widgetFilesSha256(pkg())).toBe(hex(sums));
    expect(await widgetFilesSha256({ ...pkg(), script: 'draw(2);\n' })).not.toBe(hex(sums));
    expect(await widgetFilesSha256(pkg())).not.toBe(await sha256Hex(await writePackageFile(pkg())));
  });

  it('has the SHA-256 of each of its files, by its path in the folder, in path order', async () => {
    const hex = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
    const files = widgetFolderFiles(pkg());
    const sums = await widgetFileSha256s(pkg());
    expect(Object.keys(sums)).toEqual(['dist/widget.js', 'widget.css', 'widget.json']);
    expect(sums).toEqual(Object.fromEntries(Object.keys(sums).map((path) => [path, hex(files.get(`${folder}${path}`)!)])));
    expect(await widgetFileSha256s({ ...pkg(), script: 'draw(2);\n' })).toEqual({ ...sums, 'dist/widget.js': hex(text('draw(2);\n')) });
  });

  it("is found among a repo's paths, one folder deep in widgets/ with a widget.json", () => {
    const paths = ['widgets/Gauge/widget.json', 'widgets/Candlestick/widget.json', 'widgets/Candlestick/src/widget.json', 'widgets/widget.json', 'dagboards/A.dgb', 'widgets/Map/map.js'];
    expect(widgetFolders(paths)).toEqual(['widgets/Candlestick/', 'widgets/Gauge/']);
  });

  it("refuses a folder without a valid widget.json of its type, or the files it names, and says when it's newer", () => {
    const files = widgetFolderFiles(pkg());
    const changed = (path: string, value: string | undefined) => {
      const copy = new Map(files);
      if (value === undefined) {
        copy.delete(path);
      } else {
        copy.set(path, text(value));
      }
      return copy;
    };
    const json = `${folder}widget.json`;
    expect(refusedFolder(changed(json, undefined))).toBe(`${folder} has no widget.json`);
    expect(refusedFolder(changed(json, '{'))).toMatch(/^widgets\/Candlestick\/widget.json isn't JSON: /);
    expect(refusedFolder(changed(json, JSON.stringify(manifest({ license: '' }))))).toMatch(/^widgets\/Candlestick\/widget.json isn't valid: \/license/);
    expect(refusedFolder(changed(json, JSON.stringify({ ...manifest(), manifestVersion: 2 })), 'newer')).toBe(
      `${json} is version 2, newer than the app reads: update the app to open it`,
    );
    expect(refusedFolder(files, 'invalid', 'widgets/Other/')).toBe('widgets/Other/ has no widget.json');
    const moved = new Map([...files].map(([path, bytes]) => [path.replace(folder, 'widgets/Other/'), bytes]));
    expect(refusedFolder(moved, 'invalid', 'widgets/Other/')).toBe('widgets/Other/widget.json is the widget "Candlestick", whose folder is widgets/Candlestick/');
    expect(refusedFolder(changed(`${folder}widget.css`, undefined))).toBe(`${json} names the stylesheet widget.css, which ${folder} doesn't have`);
    const latin1 = new Map(files).set(`${folder}dist/widget.js`, new Uint8Array([0xe9]));
    expect(refusedFolder(latin1)).toMatch(/^widgets\/Candlestick\/dist\/widget.js isn't UTF-8 text: /);
    expect(refusedFolder(changed(`${folder}dist/widget.js`, 'x'.repeat(MAX_SCRIPT_BYTES + 1)))).toBe(
      `${folder}dist/widget.js is larger than the ${MAX_SCRIPT_BYTES} bytes a widget's script may have`,
    );
  });
});

describe('installed widgets in the catalogue', () => {
  it("gives every built-in widget's slots the data types the catalogue has", () => {
    for (const widget of widgetCatalog) {
      for (const slot of [...widget.inputs, ...widget.outputs]) {
        expect(slotDataType(slot)).toEqual(slot.dataType);
      }
    }
    expect(slotDataType({ type: 'int', container: 'scalarmap' })).toEqual({ multimap: { values: 'INT', container: 'MAP' } });
  });

  it("is an installed package's widget, with its slots' data types and its package, which says whether it's the workspace's own", () => {
    const entry = installedWidgetEntry(manifest());
    expect(entry.inputs[0]!.dataType).toEqual({ series: { values: 'FLOAT', container: 'SERIES', index: [] } });
    expect(entry.package).toEqual({ name: '@acme/candlestick', version: '1.2.0', license: 'MIT', repository: 'https://github.com/acme/candlestick', own: false });
    expect(entry.subType).toBe('Candlestick');
    // The workspace's own widget, which the assistant made, with its description
    expect(installedWidgetEntry({ ...manifest(), description: 'Prices as candles.' }, true).package).toMatchObject({ description: 'Prices as candles.', own: true });
  });

  it('lists installed widgets beside the built-in ones, by subtype, and describes them by subtype', () => {
    const entry = installedWidgetEntry(manifest());
    const { widgets } = describeWidgets(null, [entry]);
    expect(widgets).toHaveLength(widgetCatalog.length + 1);
    const subtypes = widgets.map((w) => w.subType);
    expect(subtypes).toEqual([...subtypes].sort());
    expect(describeWidgets(['Candlestick', 'Line Chart'], [entry]).widgets.map((w) => w.subType)).toEqual(['Candlestick', 'Line Chart']);
    expect(() => describeWidgets(['Candlestick'])).toThrow(/unknown widget subtypes: "Candlestick"/);
  });
});
