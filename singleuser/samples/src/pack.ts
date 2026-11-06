// Packs the samples for the app's build, with no Python: each sample's dagboard, read
// from the default library's release, and its snapshot, as a bundle in format v1 with the
// monoserver's runtime lock, its picture, an SVG of its first chart drawn from its snapshot,
// and the index that lists them.

import { readFileSync } from 'node:fs';
import { fromJson, type JsonValue } from '@bufbuild/protobuf';
import { dagboardPreview, type Preview } from '@microquant/app-shell/preview.ts';
import { DagResultsSchema, type DagResultsJson } from '@microquant/contracts/shared/dag';
import { DagboardSchema } from '@microquant/contracts/shared/dagboard';
import { canonicalJson, writeBundle } from '@microquant/monoserver/bundles';
import { PYODIDE_PYTHON } from '@microquant/monoserver/runtimes';
import { readDagboard } from './dagboards.ts';
import { FOLDER, LIBRARY_FOLDER, snapshotFile } from './files.ts';
import { SAMPLES, type Sample } from './index.ts';

export { dagboardText, readDagboard } from './dagboards.ts';
export { answersFile, answersFolder, dagboardFile, FOLDER, LIBRARY_FOLDER, snapshotFile } from './files.ts';

/** The icon a sample's dagboard has: ui-core's for a new dagboard. */
const ICON = 'tabler:layout-dashboard';

/** The name of the sample's bundle in the app's samples/. */
export const bundleName = (sample: Sample): string => `${sample.file}.zip`;

/** The name of the sample's picture in the app's samples/. */
export const previewName = (sample: Sample): string => `${sample.file}.svg`;

export const readJson = (path: string): JsonValue => JSON.parse(readFileSync(path, 'utf8')) as JsonValue;

/**
 * The sample as a bundle that `build` wrote: its dagboard, from the library's samples in `library`,
 * described by its line and credit and tagged with its tags, and its snapshot, from `folder`.
 */
export function packSample(sample: Sample, build: string, folder = FOLDER, library = LIBRARY_FOLDER): Uint8Array {
  return writeBundle({
    build,
    runtimes: [PYODIDE_PYTHON],
    dagboards: [{
      id: sample.id,
      dagboard: fromJson(DagboardSchema, readDagboard(sample, library) as JsonValue),
      searchMetadata: { singleValue: { description: `${sample.line} ${sample.credit}`, icon: ICON }, multiValue: { tags: { items: sample.tags } } },
      snapshot: fromJson(DagResultsSchema, readJson(snapshotFile(sample, folder))),
    }],
    functions: [],
    data: [],
  });
}

/** The sample's picture, drawn from its snapshot, or undefined when its dagboard has no chart to draw. */
export function samplePreview(sample: Sample, folder = FOLDER, library = LIBRARY_FOLDER): Preview | undefined {
  return dagboardPreview(readDagboard(sample, library), readJson(snapshotFile(sample, folder)) as DagResultsJson);
}

/**
 * The index, the app's samples/index.json: each sample, in order, with its category, its bundle's
 * name, its picture's with what its chart is, when it has one, and its place in the welcome's row,
 * when it's featured.
 */
export function packIndex(samples: Sample[] = SAMPLES, folder = FOLDER, library = LIBRARY_FOLDER): Uint8Array {
  return canonicalJson({
    samples: samples.map((sample) => {
      const { id, file, line, tags, credit, licence, category, featured } = sample;
      const preview = samplePreview(sample, folder, library);
      return {
        id, file, line, tags, credit, licence, category, bundle: bundleName(sample), ...(preview && { preview: previewName(sample), chart: preview.chart }),
        ...(featured !== undefined && { featured }),
      };
    }),
  });
}

/** The app's samples/ folder, by file name: index.json, and each sample's bundle that `build` wrote, and its picture. */
export function packFolder(build: string, samples: Sample[] = SAMPLES): Map<string, Uint8Array> {
  const folder = new Map([['index.json', packIndex(samples)]]);
  for (const sample of samples) {
    folder.set(bundleName(sample), packSample(sample, build));
    const preview = samplePreview(sample);
    if (preview) {
      folder.set(previewName(sample), new TextEncoder().encode(preview.svg));
    }
  }
  return folder;
}
