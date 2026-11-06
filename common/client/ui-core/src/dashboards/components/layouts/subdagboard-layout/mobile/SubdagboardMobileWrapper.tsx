import { useMemo } from 'react';
import { Accordion } from '@mantine/core';
import type { ValueMapJson } from '@microquant/contracts/shared/wire_types';
import { toWireTypesValue } from '@microquant/model/core/utils/converters/wire-types-value-converter';
import type { NamedVariable } from '@microquant/model/dashboards/types/LatestWidgetConfig';

import { split } from '../../../../../core/utils/string-utils.ts';
import { NoDagboardFound } from '../../../NoDagboardFound.tsx';
import SubdashboardDataLoader from '../SubdashboardDataLoader.tsx';

interface SubdagboardMobileWrapperProps {
  selectorOutput: NamedVariable[] | undefined;
  index: number;
  singleSubdagboard: boolean;
}

const SubdagboardMobileWrapper = ({
  selectorOutput,
  index,
  singleSubdagboard,
}: SubdagboardMobileWrapperProps) => {
  // ** global state ** //

  // ** local state ** //

  // ** local vars ** //
  const targetOutput = selectorOutput?.find((v) => v.name === '_target');
  const targetOutputValue = targetOutput?.value as string | undefined;
  const targetSegments = targetOutputValue?.split('/').map((s) => s.trim());
  const [targetOrgAndBucket, targetId] = targetSegments ?? [];
  const [targetOrg, targetBucket] = targetOrgAndBucket
    ? split(targetOrgAndBucket, '.', 2)
    : [];
  const selectorHasTarget = !!targetOutputValue;

  const targetValues = useMemo(
    () => selectorOutput?.filter((v) => v.name !== '_target'),
    [selectorOutput]
  );

  const convertedTargetValues: Record<string, ValueMapJson> = useMemo(
    () => ({
      '-1': {
        items: targetValues?.map((v) => {
          return {
            name: v.name,
            value: toWireTypesValue(v),
          };
        }),
      },
    }),
    [targetValues]
  );

  if (!targetId || !targetBucket || !targetOrg) {
    return (
      <NoDagboardFound
        org={targetOrg}
        bucket={targetBucket}
        dashboardId={targetId}
      />
    );
  }

  // ** handlers ** //
  return selectorHasTarget ? (
    <Accordion.Item value={index.toString()}>
      {!singleSubdagboard && <Accordion.Control>{targetId}</Accordion.Control>}
      <Accordion.Panel>
        <SubdashboardDataLoader
          org={targetOrg}
          dashboardId={targetId}
          bucket={targetBucket}
          outputFixtures={convertedTargetValues}
          isSubdagboard={true}
        />
      </Accordion.Panel>
    </Accordion.Item>
  ) : null;
};
export default SubdagboardMobileWrapper;
