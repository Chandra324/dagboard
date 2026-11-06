import { t } from '@microquant/model/core/i18n/locale';
import type { ReactNode } from 'react';
import { Box, Group, Switch } from '@mantine/core';
import CustomIcon from '@microquant/ui-kit/core/custom/CustomIcon.tsx';
import CustomTooltip from '@microquant/ui-kit/core/custom/CustomTooltip.tsx';

import { InfoTip } from '../InfoTip.tsx';

interface ReferenceToggleWrapperProps {
  children: ReactNode;
  isRef: boolean;
  disableRef?: boolean;
  onToggle: () => void;
}

/**
 * An input's switch between a link, to another node's output, and a fixture, a fixed value typed
 * in, beside the input's field, with an info icon that says which is which. The field takes
 * the room the switch and the icon leave, so the row fits a phone's dialog too.
 */
export default function ReferenceToggleWrapper({
  children,
  isRef,
  onToggle,
  disableRef = false,
}: ReferenceToggleWrapperProps) {
  return (
    <Group align="flex-end" gap="xs" wrap="nowrap">
      <Box style={{ flex: 1, minWidth: 0 }}>{children}</Box>
      <Group gap="xs" wrap="nowrap" style={{ flexShrink: 0 }}>
        <CustomTooltip
          label={
            disableRef
              ? t('There are currently no nodes to link with')
              : undefined
          }
        >
          <Box>
            <Switch
              wrapperProps={{ 'data-tour': 'reference-toggle' }}
              size="lg"
              checked={isRef}
              onChange={() => onToggle()}
              onLabel={<CustomIcon icon="tabler:link" />}
              offLabel={<CustomIcon icon="tabler:hand-finger" />}
              aria-label={t('Toggle reference mode')}
              disabled={disableRef}
            />
          </Box>
        </CustomTooltip>
        <InfoTip
          label={t('More about linked and fixed inputs')}
          text={t(
            "On, the input takes its value from another brick's or widget's output, which you pick in its list. Off, it takes a fixed value that you enter, the same on every run."
          )}
          testId="reference-toggle-info"
        />
      </Group>
    </Group>
  );
}
