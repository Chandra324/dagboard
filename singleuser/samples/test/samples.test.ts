// The samples as the app's build packs them, with no Python: the index matches the
// committed files, each dagboard's file names the library's bricks by relative reference,
// each bundle is small enough and imports into a workspace with its snapshot,
// every node a snapshot has is in its dagboard's DAG, each has a small picture of its first
// chart, and no id has a slash, which its dagboard's URL would take as a folder.
// The answers recorded from web APIs are a sample's own, and any site may read them.

import 'fake-indexeddb/auto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { IDBFactory } from 'fake-indexeddb';
import { fromJson, type JsonValue } from '@bufbuild/protobuf';
import { IMPORT_BUNDLE } from '@microquant/contracts/bundles';
import { dgbPath } from '@microquant/contracts/repo-layout';
import { DagResultsSchema } from '@microquant/contracts/shared/dag';
import { DagboardSchema } from '@microquant/contracts/shared/dagboard';
import { readBundle } from '@microquant/monoserver/bundles';
import { readAnswers, RECORDING_ORIGIN } from '@microquant/monoserver/recorded-http';
import { createRouter } from '@microquant/monoserver/router';
import { ObjectStore } from '@microquant/monoserver/store';
import { afterEach, describe, expect, it } from 'vitest';
import { CATEGORIES, mixedSamples, SAMPLE_TAG, SAMPLES, sampleSections, type SampleCategory } from '../src/index.ts';
import {
  answersFolder, bundleName, dagboardFile, dagboardText, FOLDER, LIBRARY_FOLDER, packFolder, packIndex, packSample, previewName, readDagboard, readJson,
  samplePreview, snapshotFile,
} from '../src/pack.ts';

const KIB = 1024;
const files = (base: string, folder: string) => readdirSync(join(base, folder)).sort();
const context = { metadata: {}, signal: new AbortController().signal };

const stores: ObjectStore[] = [];
afterEach(() => stores.splice(0).forEach((store) => store.close()));

describe('the samples', () => {
  it("are in the library's index, each with its dagboard there and its snapshot here, and no other file", () => {
    expect(files(LIBRARY_FOLDER, 'dagboards')).toEqual(['README.md', 'index.json', ...SAMPLES.map(({ id }) => basename(dgbPath(id)))].sort());
    expect(files(FOLDER, 'snapshots')).toEqual(SAMPLES.map(({ file }) => `${file}.json`).sort());
    expect(new Set(SAMPLES.map(({ id }) => id)).size).toBe(SAMPLES.length);
    for (const sample of SAMPLES) {
      expect(sample.tags).toContain(SAMPLE_TAG);
      expect(sample.file).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(sample.line).not.toContain('\n');
      expect(Object.keys(sample).filter((key) => !['id', 'file', 'line', 'tags', 'credit', 'licence', 'featured', 'category'].includes(key))).toEqual([]);
    }
  });

  it("have the answers web APIs gave their bricks, if any, each a success that any site may read, as a browser's request needs", () => {
    const names = new Set(SAMPLES.map(({ file }) => `${file}.json`));
    const answered = existsSync(answersFolder()) ? files(LIBRARY_FOLDER, 'answers') : [];
    expect(answered.filter((name) => !names.has(name))).toEqual([]);
    for (const [key, { status, headers }] of readAnswers(answersFolder())) {
      expect(key).toMatch(/^GET https:\/\//);
      expect(status, key).toBe(200);
      expect(['*', RECORDING_ORIGIN], key).toContain(headers['access-control-allow-origin']);
    }
  });

  it('are listed in the index the app serves, in order, with their bundles and pictures', () => {
    const { samples } = JSON.parse(new TextDecoder().decode(packIndex())) as { samples: { id: string; bundle: string; preview: string; chart: string }[] };
    expect(samples.map(({ id, bundle, preview }) => ({ id, bundle, preview })))
      .toEqual(SAMPLES.map((sample) => ({ id: sample.id, bundle: bundleName(sample), preview: previewName(sample) })));
    expect(samples.map(({ chart }) => chart)).toEqual(['candles', 'rings', 'lines', 'heatmap', 'lines', 'lines', 'lines', 'lines', 'lines', 'lines', 'lines', 'lines', 'lines', 'lines', 'lines', 'lines', 'points', 'points', 'points', 'lines', 'lines', 'points', 'points', 'lines', 'heatmap', 'lines', 'lines', 'lines', 'points', 'lines', 'points', 'points', 'bars', 'lines',
      'points', 'points']);
  });

  it("rank the welcome's row with their featured places, 1 to 4, each once, which the index gives", () => {
    const featured = SAMPLES.filter((sample) => sample.featured !== undefined);
    expect(featured.map(({ featured: place }) => place).sort()).toEqual([1, 2, 3, 4]);
    const { samples } = JSON.parse(new TextDecoder().decode(packIndex())) as { samples: { id: string; featured?: number }[] };
    expect(samples.map(({ id, featured: place }) => [id, place])).toEqual(SAMPLES.map(({ id, featured: place }) => [id, place]));
  });

  it('have a category each, which the index gives, and the gallery opens on one that isn\'t Finance', () => {
    expect(CATEGORIES[0]).not.toBe('Finance');
    for (const sample of SAMPLES) expect(CATEGORIES).toContain(sample.category);
    const { samples } = JSON.parse(new TextDecoder().decode(packIndex())) as { samples: { id: string; category: string }[] };
    expect(samples.map(({ id, category }) => [id, category])).toEqual(SAMPLES.map(({ id, category }) => [id, category]));
  });

  it('are shown by category, in its order, and mixed across the categories for the home', () => {
    const fixture = (['Finance', 'Sport', 'Finance', 'Health', 'Finance', 'Sport'] as SampleCategory[]).map((category, at) => ({ id: `${category} ${at}`, category }));
    expect(sampleSections(fixture).map(({ category, samples }) => [category, samples.map(({ id }) => id)])).toEqual([
      ['Sport', ['Sport 1', 'Sport 5']],
      ['Health', ['Health 3']],
      ['Finance', ['Finance 0', 'Finance 2', 'Finance 4']],
    ]);
    expect(mixedSamples(fixture).map(({ id }) => id)).toEqual(['Sport 1', 'Health 3', 'Finance 0', 'Sport 5', 'Finance 2', 'Finance 4']);
    expect(mixedSamples([])).toEqual([]);
    // Every sample is in one section, and in the mix once
    expect(sampleSections(SAMPLES).flatMap(({ samples }) => samples)).toHaveLength(SAMPLES.length);
    expect(new Set(mixedSamples(SAMPLES)).size).toBe(SAMPLES.length);
  });

  it("are the app's samples/ folder: the index, and each one's bundle and picture", () => {
    const folder = packFolder('test');
    expect([...folder.keys()].sort()).toEqual(['index.json', ...SAMPLES.flatMap((sample) => [bundleName(sample), previewName(sample)])].sort());
    for (const sample of SAMPLES) {
      expect(new TextDecoder().decode(folder.get(previewName(sample)))).toBe(samplePreview(sample)!.svg);
    }
  });

  for (const sample of SAMPLES) {
    describe(sample.id, () => {
      it("has no slash in its id, which names its dagboard and goes in the dagboard's URL as it is", () => {
        expect(sample.id).not.toContain('/');
      });

      it("has a .dgb file as the app writes it, which names the library's bricks by their module path from its root", () => {
        const text = readFileSync(dagboardFile(sample), 'utf8');
        expect(dagboardText(sample, readDagboard(sample))).toBe(text);
        const refs = [...text.matchAll(/"functionId": "([^"]*)"/g)].map(([, ref]) => ref!);
        expect(refs.length).toBeGreaterThan(0);
        for (const ref of refs) expect(ref).toMatch(/^(brickutils|examples|rexamples)\.[a-z0-9_.]+$/);
      });

      it('has a snapshot of nodes its DAG has, each with results', () => {
        const nodes = fromJson(DagboardSchema, readDagboard(sample) as JsonValue).dag?.nodes ?? {};
        const { results } = fromJson(DagResultsSchema, readJson(snapshotFile(sample)));
        expect(results.length).toBeGreaterThan(0);
        for (const { id, output } of results) {
          expect(nodes[id], `node ${id}`).toBeDefined();
          expect(output.case, `node ${id}`).toBe('results');
        }
      });

      it("has a picture of its first chart, drawn from its snapshot, an SVG of at most 8 KiB", () => {
        const preview = samplePreview(sample);
        expect(preview).toBeDefined();
        const { svg } = preview!;
        expect(svg.length).toBeLessThanOrEqual(8 * KIB);
        expect(svg).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 240 100" fill="none">.+<\/svg>$/);
        // Drawn, with no text and nothing else to load
        expect(svg).toMatch(/<(polyline|rect|circle) /);
        expect(svg).not.toMatch(/<(text|image|script|use)\b|href=/);
      });

      it('packs as a bundle of at most 512 KiB, with its dagboard and snapshot', () => {
        const bytes = packSample(sample, 'test');
        expect(bytes.length).toBeLessThanOrEqual(512 * KIB);
        const { build, runtimes, dagboards } = readBundle(bytes);
        expect({ build, runtimes: runtimes.map(({ id }) => id?.name) }).toEqual({ build: 'test', runtimes: ['pyodide'] });
        expect(dagboards.map(({ id, searchMetadata, snapshot }) => ({ id, tags: searchMetadata?.multiValue.tags?.items, snapshot: snapshot !== undefined })))
          .toEqual([{ id: sample.id, tags: sample.tags, snapshot: true }]);
      });

      it('imports into a workspace with its snapshot', async () => {
        const store = new ObjectStore({ indexedDB: new IDBFactory(), persist: async () => true });
        stores.push(store);
        const router = createRouter({ store });
        await expect(router.unary(IMPORT_BUNDLE, { bundle: packSample(sample, 'test'), conflicts: 'skip' }, context))
          .resolves.toMatchObject({ imported: { dagboards: [sample.id] } });
        const get = (objectType: string) => router.unary('mq.object_store.SimpleObjectStore/GetObject', {
          objectRef: { bucket: { org: '_root', name: '_private', objectType }, ref: { objectId: sample.id } },
        }, context) as Promise<{ object: JsonValue; metadata: { searchMetadata: unknown } }>;
        const dagboard = await get('mq.dagboard.Dagboard');
        expect(dagboard.metadata.searchMetadata).toMatchObject({ singleValue: { description: `${sample.line} ${sample.credit}` } });
        const { object: snapshot } = await get('mq.dag.DagResults');
        expect(fromJson(DagResultsSchema, snapshot, { ignoreUnknownFields: true }).results.length)
          .toBe(fromJson(DagResultsSchema, readJson(snapshotFile(sample))).results.length);
      });
    });
  }
});
