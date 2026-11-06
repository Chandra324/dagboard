// The sample dagboards, which the build puts in <base>samples/ (vite/samples.ts):
// the index, and opening a sample by importing its bundle into the workspace, from the app's own
// files only. A sample's dagboard, once imported, has the sample's picture.
import type { Backend, BundleConflicts } from '@microquant/api-core';
import type { PreviewChart } from '@microquant/app-shell/preview.ts';
import { refreshImported } from '@microquant/ui-core/core/bundles/imported-queries.ts';
import type { Source, SourceSample } from '@microquant/contracts/sources';
import type { SampleCategory } from '@microquant/samples';
import { queryOptions, type QueryClient } from '@tanstack/react-query';
import { APP_BASE } from './app-origin.ts';
import { APP_LINKS, APP_SCOPE } from './scope.ts';

/** A sample, as `samples/index.json` lists it (@microquant/samples' packIndex). */
export interface Sample {
  /** Its dagboard's id, which is its title. */
  id: string;
  /** Its file name, which its link names: /samples/<file>. */
  file: string;
  line: string;
  tags: string[];
  /** Where its data comes from, and the data's licence. */
  credit: string;
  licence: string;
  /** Its section in the gallery. */
  category: SampleCategory;
  /** Its bundle's name in samples/. */
  bundle: string;
  /** Its picture's name in samples/, an SVG of its first chart, and what that chart is. */
  preview?: string;
  chart?: PreviewChart;
  /** Its place in the welcome's one row, 1 first, when it's featured. */
  featured?: number;
}

/** Where the build puts the samples, on the app's origin, which is another one in an AI client's frame. */
export const SAMPLES_URL = `${APP_BASE}samples/`;

/** The tag every sample has, which tells a sample's dagboard from the user's own. */
export const SAMPLE_TAG = 'sample';

async function fetchSamples(name: string): Promise<Response> {
  const response = await fetch(`${SAMPLES_URL}${name}`);
  if (!response.ok) {
    throw new Error(`The app's samples/${name} answered ${response.status} ${response.statusText}`.trimEnd());
  }
  return response;
}

/** The samples, in the gallery's order. The index changes only with the app, so it's read once. */
export const samplesQueryOptions = queryOptions({
  queryKey: ['samples'],
  queryFn: async (): Promise<Sample[]> => ((await (await fetchSamples('index.json')).json()) as { samples: Sample[] }).samples,
  staleTime: Infinity,
});

/**
 * The samples the welcome's row shows, `count` at most: the featured, by their places, then the
 * others, in the gallery's order.
 */
export function welcomeSamples<T extends Pick<Sample, 'featured'>>(samples: readonly T[], count: number): T[] {
  const place = ({ featured }: T) => featured ?? Number.MAX_SAFE_INTEGER;
  // A stable sort keeps the gallery's order among samples of the same place
  return [...samples].sort((a, b) => place(a) - place(b)).slice(0, count);
}

/** The link that opens a sample. */
export const sampleLink = (sample: Pick<Sample, 'file'>) => `/samples/${sample.file}`;

/** Where the sample's dagboard opens, once imported, for the router to navigate to. */
export const sampleDagboard = (sample: Pick<Sample, 'id'>) => ({
  to: APP_LINKS.storedDashboard(APP_SCOPE.org, APP_SCOPE.privateBucket, sample.id),
});

/** Where a source's sample opens: its dagboard in the source, as the source's dagboards open. */
export const sourceSampleDagboard = (source: Pick<Source, 'namespace'>, sample: Pick<SourceSample, 'id'>) => ({
  to: APP_LINKS.storedDashboard(APP_SCOPE.org, source.namespace, sample.id),
});

/**
 * Imports the sample's bundle into the workspace, with its dagboard's snapshot, and refreshes what
 * the import wrote. With `skip`, a sample the workspace has stays as the user left it; `replace`
 * starts it over. A dagboard it writes keeps the sample's picture, until a save after a compute
 * draws its own; a picture that doesn't load is left out.
 */
export async function importSample(backend: Backend, queryClient: QueryClient, sample: Sample, conflicts: BundleConflicts) {
  const bytes = new Uint8Array(await (await fetchSamples(sample.bundle)).arrayBuffer());
  const { imported } = await backend.bundles!.import(bytes, conflicts);
  if (sample.preview !== undefined && backend.snapshots !== undefined && imported.dagboards.includes(sample.id)) {
    const ref = { org: APP_SCOPE.org, bucket: APP_SCOPE.privateBucket, id: sample.id };
    await fetchSamples(sample.preview)
      .then(async (response) => backend.snapshots!.keepPreview(ref, await response.text()))
      .catch((err: unknown) => console.error("Error keeping the sample's picture", err));
  }
  refreshImported(queryClient);
}
