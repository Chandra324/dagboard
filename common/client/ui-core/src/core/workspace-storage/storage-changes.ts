// The workspace's changes under the page: bricks that a sync brings in from the folder, the
// drive's folder or the repo, or that another tab saves, as the backend's storage port tells them,
// and dagboards too, in the workspace and in the sources beside it, the sources themselves
// that another tab adds, changes or removes, and the widget packages another tab installs or
// removes, with their sources and the publishers allowed, and the storage's status, as when a sync
// stops for the user's word. Their queries read again: those shown at once, such as an open brick's
// page, and the others when they're shown. Without the port, or a backend that tells none, nothing
// changes under the page.
import { useEffect } from 'react';
import type { WorkspaceChanges } from '@microquant/api-core';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';

import { useBackend } from '../backend/BackendProvider.tsx';
import { refreshSources } from '../sources/workspace-sources.ts';
import { refreshStorageStatus } from './workspace-storage.ts';

// The widget packages' queries (installedWidgets.tsx), kept until they change
const WIDGET_QUERIES = [
  ['installed-widgets'],
  ['package-sources'],
  ['allowed-publishers'],
];

/**
 * Reads again the queries of the bricks and the dagboards that changed, and their lists, or the
 * sources and all they show, or the widget packages, or the storage's status, once they changed.
 */
export function refreshChanged(
  queryClient: QueryClient,
  { bricks, dagboards = [], all, sources, widgets, status }: WorkspaceChanges
) {
  if (status) {
    refreshStorageStatus(queryClient);
  }
  if (sources) {
    refreshSources(queryClient);
  }
  if (widgets) {
    for (const queryKey of WIDGET_QUERIES) {
      void queryClient.invalidateQueries({ queryKey });
    }
  }
  refreshDagboards(queryClient, all ? 'all' : dagboards);
  if (!all && bricks.length === 0) return;
  void queryClient.invalidateQueries({ queryKey: ['functions'] });
  if (all) {
    void queryClient.invalidateQueries({ queryKey: ['function'] });
    return;
  }
  for (const id of bricks) {
    void queryClient.invalidateQueries({ queryKey: ['function', id] });
  }
}

/**
 * Reads again the dagboards that changed, by their buckets and ids, such as `_private/prices`, or
 * all of them, and the Dagboards list. An open dagboard follows the one read, unless it has
 * unsaved changes (DagboardChangedElsewhere).
 */
export function refreshDagboards(
  queryClient: QueryClient,
  dagboards: string[] | 'all'
) {
  if (dagboards !== 'all' && dagboards.length === 0) return;
  const changed = dagboards === 'all' ? undefined : new Set(dagboards);
  void queryClient.invalidateQueries({ queryKey: ['dashboard-search-data'] });
  void queryClient.invalidateQueries({
    queryKey: ['dashboard'],
    predicate: ({ queryKey: [, , bucket, id] }) =>
      changed === undefined || changed.has(`${String(bucket)}/${String(id)}`),
  });
}

/** Follows the workspace's changes while the component that calls it is mounted. */
function useStorageChanges() {
  const { storage } = useBackend();
  const queryClient = useQueryClient();
  useEffect(
    () =>
      storage?.onChange?.((changes) => refreshChanged(queryClient, changes)),
    [storage, queryClient]
  );
}

/** Follows the workspace's changes, and shows nothing. */
export function StorageChanges() {
  useStorageChanges();
  return null;
}
