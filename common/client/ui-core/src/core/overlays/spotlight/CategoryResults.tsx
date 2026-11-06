import { Fragment } from 'react';
import { Group, Skeleton, Stack, Text, Tooltip } from '@mantine/core';

import type { BrickPlace } from '../../../functions/utils/brick-signature.ts';
import { placeKey } from './place-key.ts';
import type { SpotlightResult } from './result-actions.tsx';
import { SpotlightAction } from './SpotlightAction.tsx';

/**
 * A category's results, under a header for each place their bricks are kept in, or, while they
 * load, three rows' skeletons.
 */
export const CategoryResults = ({
  actions,
  loading,
}: {
  actions: SpotlightResult[];
  loading: boolean;
}) =>
  loading ? (
    <Stack gap="1px">
      {Array.from({ length: 3 }).map((_, i) => (
        <Group key={i} h={48.8} py="sm" px="md">
          <Skeleton h={24} w={24} />
          <Skeleton
            h={24}
            w={Math.floor(Math.random() * (150 - 50 + 1)) + 50}
          />
        </Group>
      ))}
    </Stack>
  ) : (
    actions.length > 0 &&
    actions.map((action, i) => (
      <Fragment key={i}>
        {action.place !== undefined &&
          placeKey(action.place) !== placeKey(actions[i - 1]?.place) && (
            <PlaceHeader place={action.place} />
          )}
        <SpotlightAction {...action} />
      </Fragment>
    ))
  );

/** The header over the bricks kept in one place: its parts, outside in, and what its source is. */
const PlaceHeader = ({ place }: { place: BrickPlace }) => (
  <Tooltip label={place.about} position="top-start">
    <Text
      c="dimmed"
      size="xs"
      fw={600}
      px="md"
      pt={6}
      truncate="end"
      data-testid="brick-place"
    >
      {place.path.join(' › ')}
    </Text>
  </Tooltip>
);
