// The results a dagboard last computed, and its picture.

import type { DagResultsJson } from '@microquant/contracts/shared/dag';
import type { DagboardRef } from './dagboards.ts';

/**
 * Snapshots: the results a dagboard last computed, kept beside it so that it shows them as it opens,
 * before its first compute ends, and its picture, which the home's cards show. Only
 * the single-user edition has them: backend-http has no Snapshots. A snapshot always matches the
 * DAG it's shown with, since saving or deleting a dagboard deletes it. A picture outlasts the saves,
 * until the app keeps another, and deleting the dagboard, or importing one over it, deletes it.
 */
export interface Snapshots {
  /** The dagboard's snapshot, or null when it has none. */
  get(ref: DagboardRef): Promise<DagResultsJson | null>;
  /** The dagboard's picture, an SVG of its first chart, or null when it has none. */
  preview(ref: DagboardRef): Promise<string | null>;
  /** Keeps `svg` as the dagboard's picture, in place of any it had. */
  keepPreview(ref: DagboardRef, svg: string): Promise<void>;
}
