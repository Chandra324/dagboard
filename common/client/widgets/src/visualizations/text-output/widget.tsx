import { Box, Text } from '@mantine/core';

import type { TextVizWidgetProps } from './config.ts';
import { PRINT_FIT_CLASS } from '../../shared/report-layout.ts';

export default function TextOutputWidget({
  inputs: { '': text },
}: TextVizWidgetProps) {
  // below, we explicitely convert the string to a string b/c sometimes this widget is used for non-string values
  // which seems odd... maybe we can look into it at some point (check 'OutputValueVisualization' for where it is forcing all scalars to be TextOutputWidget)
  return (
    <Box
      className={PRINT_FIT_CLASS}
      style={{
        display: 'flex',
        height: '100%',
        justifyContent: 'center',
        alignItems: 'center',
        overflow: 'auto',
      }}
    >
      {/* Blank when missing, as Int Output; other values as text */}
      {/* In its own text's direction, right to left for Arabic or Hebrew */}
      <Text maw="100%" dir="auto">
        {text === null || text === undefined ? null : `${text}`}
      </Text>
    </Box>
  );
}
