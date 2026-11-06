import { memo, useMemo, useState } from 'react';
import { Box, deepMerge } from '@mantine/core';
import type { ValueMapJson } from '@microquant/contracts/shared/wire_types';
import { isEqual } from 'lodash-es';

import { CommonLoadingScreen } from '../../../../core/common/common-loaders/CommonLoadingScreen.tsx';
import Dashboard from '../../Dashboard.tsx';
import { DagboardLoadFailed } from '../../DagboardLoadFailed.tsx';
import { NoDagboardFound } from '../../NoDagboardFound.tsx';
import {
  DagboardNotFoundError,
  useDashboard,
} from '../../../hooks/useDashboard.ts';
import DagboardProvider from '../../../providers/DagboardProvider/DagboardProvider.tsx';
import { subdagboardFixtures } from './subdagboard-fixtures.ts';

function SubdashboardDataLoader({
  org,
  dashboardId,
  bucket,
  outputFixtures: initOutputFixtures,
  root = false,
  isSubdagboard = false,
}: {
  org: string;
  dashboardId: string;
  bucket: string;
  outputFixtures: Record<string, ValueMapJson>;
  root?: boolean;
  isSubdagboard?: boolean;
}) {
  // ** global state ** //
  const {
    data: dashboardAndSearchMetadata,
    status,
    error,
    isFetching,
    refetch,
  } = useDashboard(org, bucket, dashboardId);
  const { dashboard, searchMetadata } = dashboardAndSearchMetadata || {};

  // ** local state ** //
  // The values passed, as they were first passed while they hold the same: a parent's run that
  // picks this subdagboard again with the same values passes new objects, and the subdagboard keeps
  // its store, with the inputs the user changed and its results. Other values, or another stored
  // dagboard, open it anew.
  const [passed, setPassed] = useState(initOutputFixtures);
  if (passed !== initOutputFixtures && !isEqual(passed, initOutputFixtures)) {
    setPassed(initOutputFixtures);
  }

  // ** local vars ** //
  const opened = useMemo(() => {
    if (dashboard === undefined) {
      return undefined;
    }
    const { outputFixtures, hiddenNodeIds } = subdagboardFixtures(
      dashboard,
      passed,
      dashboardId
    );
    return {
      dashboard: deepMerge(dashboard, { defaultValues: outputFixtures }),
      hiddenNodeIds,
    };
  }, [dashboard, passed, dashboardId]);

  if (status === 'pending') {
    return (
      <Box pos="relative" h="100%" w="100%">
        <CommonLoadingScreen />
      </Box>
    );
  }

  // A read that failed for another reason than the dagboard's not being there, such as the
  // network being down, says so and offers to read it again
  if (status === 'error' && !(error instanceof DagboardNotFoundError)) {
    return (
      <DagboardLoadFailed
        org={org}
        bucket={bucket}
        dashboardId={dashboardId}
        error={error}
        retrying={isFetching}
        onRetry={() => void refetch()}
      />
    );
  }

  if (!org || !bucket || !dashboardId || status === 'error' || !opened) {
    return (
      <NoDagboardFound org={org} bucket={bucket} dashboardId={dashboardId} />
    );
  }

  return (
    <DagboardProvider
      org={org}
      bucket={bucket!}
      dashboardId={dashboardId!}
      dashboard={opened.dashboard}
      searchMetadata={searchMetadata}
      isRootDagboard={root}
      isSubdagboard={isSubdagboard}
      hiddenNodeIds={opened.hiddenNodeIds}
    >
      <Dashboard />
    </DagboardProvider>
  );
}
export default memo(SubdashboardDataLoader);
