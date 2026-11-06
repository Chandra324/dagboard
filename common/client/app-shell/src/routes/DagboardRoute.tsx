// The dagboard the route's loader found, which the sidebar's record of what was opened gets
import DashboardPage from '@microquant/ui-core/dashboards/DashboardPage.tsx';
import { NEW_PAGE_ID } from '@microquant/ui-kit/core/utils/constants.ts';
import { useLoaderData } from '@tanstack/react-router';
import { dagboardKey, useRecordOpened } from '../sidebar/recent.ts';

export default function DagboardRoute() {
  const { org, bucket, dashboardId } = useLoaderData({ strict: false }) as {
    org: string;
    bucket: string;
    dashboardId: string;
  };
  useRecordOpened('dagboards', dashboardId === NEW_PAGE_ID ? undefined : dagboardKey(bucket, dashboardId));
  return <DashboardPage org={org} bucket={bucket} dashboardId={dashboardId} />;
}
