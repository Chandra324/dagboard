import { t } from '@microquant/model/core/i18n/locale';
import { useMemo } from 'react';

import {
  useShellSlotsIfAny,
  type DagboardGrouping,
} from '../../../../../core/layouts/main-layout/ShellSlots.tsx';

/** The grouping by bucket, which every edition's list offers. */
const BY_BUCKET: DagboardGrouping = {
  value: 'bucket',
  get label() {
    return t('Bucket');
  },
};

const NONE: DagboardGrouping[] = [];

/** No groupings of the edition's own. */
const useNoGroupings = (): DagboardGrouping[] => NONE;

/** The groupings that the Group by picker offers: the edition's own, then Bucket. */
export function useDagboardGroupings(): DagboardGrouping[] {
  const { useDagboardGroupings = useNoGroupings } = useShellSlotsIfAny();
  const own = useDagboardGroupings();
  return useMemo(() => [...own, BY_BUCKET], [own]);
}
