import { t } from '@microquant/model/core/i18n/locale';
import {
  Code,
  statusOfRejection,
  type DagboardRepository,
  type SearchMetadataJson,
} from '@microquant/api-core';
import type { DagboardJson } from '@microquant/contracts/shared/dagboard';
import { NEW_PAGE_ID } from '@microquant/ui-kit/core/utils/constants.ts';
import { queryOptions, useQuery } from '@tanstack/react-query';

import { useBackend } from '../../core/backend/BackendProvider.tsx';

/** A new dagboard's, as it opens empty */
export const defaultSearchMetadata: SearchMetadataJson = {
  singleValue: { icon: 'tabler:layout-dashboard', description: '' },
  multiValue: { tags: { items: [] } },
};

/** A new dagboard, its first tab named in the language chosen as it's made */
export const defaultDashboard = (): DagboardJson => ({
  inputPanel: { inputWidgets: [], mergeInputsWithParent: true },
  defaultValues: {},
  settings: {
    refreshOnInputChange: true,
    automaticRefreshTimeout: 0,
    customCss: '',
    layoutModes: {
      customLayouts: [],
      large: {
        collapsibleOutputPanels: 'ALWAYS_COLLAPSIBLE',
        inputsMerging: 'ALWAYS_MERGE',
        name: '',
        settings: {
          gridLayout: { columns: 0, rowHeight: 0, widgetsHeight: 0 },
          showPanelTitle: false,
          showWidgetTitle: true,
        },
      },
      medium: {
        collapsibleOutputPanels: 'ALWAYS_COLLAPSIBLE',
        inputsMerging: 'ALWAYS_MERGE',
        name: '',
        settings: {
          gridLayout: { columns: 0, rowHeight: 0, widgetsHeight: 0 },
          showPanelTitle: false,
          showWidgetTitle: true,
        },
      },
      report: {
        orientation: 'PORTRAIT',
        settings: {
          gridLayout: { columns: 0, rowHeight: 0, widgetsHeight: 0 },
          showPanelTitle: false,
          showWidgetTitle: true,
        },
        size: 'LEGAL',
      },
      small: {
        collapsibleOutputPanels: 'ALWAYS_COLLAPSIBLE',
        inputsMerging: 'ALWAYS_MERGE',
        name: '',
        settings: {
          gridLayout: { columns: 0, rowHeight: 0, widgetsHeight: 0 },
          showPanelTitle: false,
          showWidgetTitle: true,
        },
      },
      xlarge: {
        collapsibleOutputPanels: 'ALWAYS_COLLAPSIBLE',
        inputsMerging: 'ALWAYS_MERGE',
        name: '',
        settings: {
          gridLayout: { columns: 0, rowHeight: 0, widgetsHeight: 0 },
          showPanelTitle: false,
          showWidgetTitle: true,
        },
      },
      xsmall: {
        collapsibleOutputPanels: 'ALWAYS_COLLAPSIBLE',
        inputsMerging: 'ALWAYS_MERGE',
        name: '',
        settings: {
          gridLayout: { columns: 0, rowHeight: 0, widgetsHeight: 0 },
          showPanelTitle: false,
          showWidgetTitle: true,
        },
      },
    },
  },
  tabs: [
    {
      name: t('Tab {number}', { number: 1 }),
      description: '',
      inputPanel: { inputWidgets: [], mergeInputsWithParent: true },
      outputPanels: [
        {
          title: '',
          collapsible: false,
          description: '',
          inputPanel: { inputWidgets: [], mergeInputsWithParent: true },
          visualizationWidgets: [],
        },
      ],
    },
  ],
  dag: { arcs: [], nodes: {} },
});

/**
 * A stored dagboard, as the page reads it: with its version, the stored object's hash, which each
 * save changes, and whether this page saved it, which a dagboard query holds after its save.
 */
export interface LoadedDagboard {
  dashboard: DagboardJson;
  searchMetadata?: SearchMetadataJson;
  version?: string;
  savedHere?: boolean;
}

/**
 * The dagboard read's error when the backend says there's no dagboard at the ref: it answers none, or
 * refuses with NOT_FOUND, which it keeps as the cause. Any other error is the repository's own.
 */
export class DagboardNotFoundError extends Error {
  constructor(options?: ErrorOptions) {
    super(t('Dagboard not found'), options);
    this.name = 'DagboardNotFoundError';
  }
}

/** Whether a rejection says the dagboard isn't there: a NOT_FOUND status, or a 404 answer without one. */
async function isNotFound(reason: unknown): Promise<boolean> {
  const status = await statusOfRejection(reason);
  return status !== undefined
    ? status.code === Code.NOT_FOUND
    : reason instanceof Response && reason.status === 404;
}

export const dashboardQueryOptions = (
  dagboardRepository: DagboardRepository,
  org?: string,
  bucket?: string,
  dashboardId?: string
) =>
  queryOptions({
    queryKey: ['dashboard', org, bucket, dashboardId],
    queryFn: async (): Promise<LoadedDagboard> => {
      const { dagboard, searchMetadata, version } = await dagboardRepository
        .get({
          org: org!,
          bucket: bucket!,
          id: dashboardId!,
        })
        .catch(async (reason: unknown) => {
          throw (await isNotFound(reason))
            ? new DagboardNotFoundError({ cause: reason })
            : reason;
        });
      if (dagboard == null) {
        throw new DagboardNotFoundError();
      }
      return { dashboard: dagboard, searchMetadata, version };
    },
    initialData: (): LoadedDagboard | undefined =>
      dashboardId === NEW_PAGE_ID
        ? {
            dashboard: defaultDashboard(),
            searchMetadata: defaultSearchMetadata,
          }
        : undefined,
    enabled: dashboardId !== NEW_PAGE_ID && !!dashboardId && !!bucket,
  });

/**
 * Whether the page tries a failed read again: up to 3 times, as queries do by default, and never
 * when the dagboard isn't there, since another read would say the same. A route's loader reads once.
 */
export const retryDagboardRead = (failureCount: number, error: Error) =>
  !(error instanceof DagboardNotFoundError) && failureCount < 3;

export function useDashboard(
  org?: string,
  bucket?: string,
  dashboardId?: string
) {
  const { dagboardRepository } = useBackend();
  return useQuery({
    ...dashboardQueryOptions(dagboardRepository, org, bucket, dashboardId),
    retry: retryDagboardRead,
  });
}
