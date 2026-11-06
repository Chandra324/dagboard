import { Box, Text } from '@mantine/core';
import { dateToUtcText } from '@microquant/model/core/utils/date-utils';

import type { DateVizWidgetProps } from './config.ts';
import { PRINT_FIT_CLASS } from '../../shared/report-layout.ts';

export default function DateWidget({
  inputs: { '': timestamp },
  settings: { Format: dateFormatStr },
}: DateVizWidgetProps) {
  const text = timestamp ? dateToUtcText(timestamp, dateFormatStr!, true) : '';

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
