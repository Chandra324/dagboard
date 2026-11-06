import type { SearchMetadataJson } from '@microquant/api-core';
import type { DagboardJson } from '@microquant/contracts/shared/dagboard';
import fromDashboard from '@microquant/model/dashboards/utils/converters/dashboard-converter/dashboard-converter';
import type { WidgetRegistry } from '@microquant/model/dashboards/widgets/WidgetRegistry';
import { cloneDeep } from 'lodash-es';
import { useMemo } from 'react';

/** The dagboard as loaded, in the form its store holds, made anew when what it's made from changes */
export function useWrappedDagboard({
  org,
  bucket,
  dashboardId,
  dashboard,
  searchMetadata,
  widgets,
}: {
  org: string;
  bucket: string;
  dashboardId: string;
  dashboard: DagboardJson;
  searchMetadata: SearchMetadataJson | undefined;
  widgets: WidgetRegistry;
}) {
  return useMemo(
    () =>
      fromDashboard(
        org,
        bucket,
        dashboardId,
        // the wrapper keeps parts of the dagboard as loaded, and the store freezes what it holds
        cloneDeep(dashboard),
        searchMetadata || {},
        widgets
      ),
    [org, bucket, dashboardId, dashboard, searchMetadata, widgets]
  );
}
