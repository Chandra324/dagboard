// The spotlight's results, as the actions its list shows: a dagboard's, which opens it, and a
// brick's, which opens its page in a new tab.
import { Text } from '@mantine/core';
import { displayRef } from '@microquant/contracts/names';
import type { DashboardSearchData } from '@microquant/model/dashboards/types/DashboardSearchData';
import CustomIcon from '@microquant/ui-kit/core/custom/CustomIcon.tsx';
import { NEW_PAGE_ID } from '@microquant/ui-kit/core/utils/constants.ts';

import {
  signatureText,
  type BrickPlace,
} from '../../../functions/utils/brick-signature.ts';
import {
  BRICK_KINDS,
  functionNameToInfo,
} from '../../../functions/utils/fn-utils.ts';
import type { Scope } from '../../tenant/scope.ts';
import { favoriteDashboardKey } from '../../user-settings/index.ts';
import type { CustomSpotlightAction } from './SpotlightAction.tsx';
import type { BrickData } from './useFunctionData.ts';

/** A result of the list. */
export type SpotlightResult = CustomSpotlightAction & {
  /** Where a brick is kept, which the list groups its bricks by. */
  place?: BrickPlace;
};

/** A dagboard's result, with its origin on its right and a star if it's a favorite. */
export const buildDashboardAction = (
  data: DashboardSearchData,
  favoriteDashboards: string[],
  scope: Scope
): SpotlightResult => {
  const { org, bucket, dashboardId, description, icon } = data;

  return {
    label: dashboardId === NEW_PAGE_ID ? 'Untitled Dagboard' : dashboardId,
    description,
    leftSection: <CustomIcon icon={icon || 'tabler:layout-dashboard'} />,
    rightSection: (
      <Text c="dimmed" size="xs">
        {displayRef({ kind: 'dagboard', org, bucket, name: dashboardId })
          .origin ?? 'private'}
      </Text>
    ),
    closeSpotlightOnTrigger: true,
    href: scope.links.storedDashboard(org, bucket, dashboardId),
    favorite: favoriteDashboards.includes(
      favoriteDashboardKey(org, bucket, dashboardId)
    ),
    // Two buckets, such as two sources side by side, may each have a dagboard of the same name
    id: `${org}.${bucket}.${dashboardId}`,
  };
};

/** A brick's result, with its signature and its place. */
export const buildFunctionAction = (
  data: BrickData,
  scope: Scope
): SpotlightResult => {
  const fnInfo = functionNameToInfo(data.fnModule, scope);

  return {
    // Its own name, under its place's header, which names its module
    label: data.place.name,
    description: data.doc,
    signature: signatureText(data.signature),
    place: data.place,
    leftSection: <CustomIcon icon={BRICK_KINDS[data.kind].icon} />,
    href: scope.links.function(fnInfo),
    target: '_blank',
    id: data.fnModule,
  };
};
