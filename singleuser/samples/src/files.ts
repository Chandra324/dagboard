// Where the samples' files are: each one's dagboard, a .dgb file, and the answers that web
// APIs gave its bricks when its snapshot was recorded in the default library's release,
// which the Pyodide host's build/library.ts says where to find, and its snapshot here. Node loads
// this module as it is, with nothing generated to import, for the site's build and the app's
// browser tests.

import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dgbPath } from '@microquant/contracts/repo-layout';
import { releasedSamples } from '@microquant/pyodide-host/library';
import type { Sample } from './index.ts';

/** This package's folder, which holds snapshots/. */
export const FOLDER = fileURLToPath(new URL('..', import.meta.url));

/** The folder of the library's samples, in its release: dagboards/, with their index.json, and answers/. */
export const LIBRARY_FOLDER = releasedSamples();

/** The sample's dagboard's file, dagboards/<title>.dgb as a repo lays it out, in the library's samples in `folder`. */
export const dagboardFile = (sample: Pick<Sample, 'id'>, folder = LIBRARY_FOLDER): string => join(folder, dgbPath(sample.id));

/** The sample's snapshot's file, in the snapshots in `folder`. */
export const snapshotFile = (sample: Pick<Sample, 'file'>, folder = FOLDER): string => join(folder, 'snapshots', `${sample.file}.json`);

/** The folder of the answers that web APIs gave the samples' bricks when their snapshots were recorded. */
export const answersFolder = (folder = LIBRARY_FOLDER): string => join(folder, 'answers');

/** The answers that web APIs gave a sample's bricks when its snapshot was recorded, if they called any. */
export const answersFile = (sample: Pick<Sample, 'file'>, folder = LIBRARY_FOLDER): string => join(answersFolder(folder), `${sample.file}.json`);
