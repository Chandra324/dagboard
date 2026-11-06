import { Box, Text } from '@mantine/core';

import { formatNumber } from '../../shared/utils/col-utils.ts';
import type { FloatVizWidgetProps } from './config.ts';
import { PRINT_FIT_CLASS } from '../../shared/report-layout.ts';

export default function FloatOutputWidget({
  inputs: { '': text },
  settings: { 'Number Format': formatStr },
}: FloatVizWidgetProps) {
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
      <Text>
        {/* NaN when missing; zero is a number to format too */}
        {text === null || isNaN(text) ? 'NaN' : formatNumber(text, formatStr!)}
      </Text>
    </Box>
  );
}
