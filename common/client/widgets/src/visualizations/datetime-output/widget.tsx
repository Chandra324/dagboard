import { Box, Text } from '@mantine/core';
import { dateToLocalText } from '@microquant/model/core/utils/date-utils';

import type { DatetimeVizWidgetProps } from './config.ts';
import { PRINT_FIT_CLASS } from '../../shared/report-layout.ts';

export default function DateTimeWidget({
  inputs: { '': timestamp },
  settings: { Format: dateFormatStr },
}: DatetimeVizWidgetProps) {
  const text = timestamp ? dateToLocalText(timestamp, dateFormatStr!, undefined, true) : '';

  return (
    <Box
      className={PRINT_FIT_CLASS}
      style={{
        display: 'flex',
        height: '100%',
        justifyContent: 'center',
        alignItems: 'center',
      }}
    >
      <Text>{text}</Text>
    </Box>
  );
}
