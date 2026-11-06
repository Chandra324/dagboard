// Where dagboards are stored, and the repository that reads and writes them.

import type { DagboardJson } from '@microquant/contracts/shared/dagboard';
import type { NamedObjectMetadataJson, SearchMetadataJson } from '@microquant/contracts/shared/object_store_subset';

/** Where a dagboard is stored. */
export interface DagboardRef {
  org: string;
  bucket: string;
  id: string;
}

export interface DagboardRepository {
  /**
   * Resolves with the dagboard, cleaned of references to nodes and slots it no longer has
   * (cleanDagboard), and its version: the stored object's hash, which each save changes.
   */
  get(ref: DagboardRef): Promise<{ dagboard: DagboardJson | null; searchMetadata?: SearchMetadataJson; version?: string }>;
  /**
   * Saves the dagboard, and resolves with the version it saved, when the backend answers one.
   * With `disallowOverwrite`, as a new dagboard's save has, it refuses with
   * ALREADY_EXISTS where its place has a dagboard with its id already.
   */
  put(ref: DagboardRef, dagboard: DagboardJson, searchMetadata: SearchMetadataJson, options?: { disallowOverwrite?: boolean }): Promise<{ version?: string } | void>;
  delete(ref: DagboardRef): Promise<void>;
  /** Lists the stored metadata of every dagboard in the org, in all its buckets, private ones included. */
  listSummaries(org: string): Promise<NamedObjectMetadataJson[]>;
}
