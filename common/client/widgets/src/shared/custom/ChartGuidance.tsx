import { Group, Stack, Text } from '@mantine/core';
import CustomIcon from '@microquant/ui-kit/core/custom/CustomIcon.tsx';
import { cv, INFO_ICON } from '@microquant/ui-kit/core/utils/constants.ts';

/**
 * A chart's note on a table it can't draw: what the chart needs and how to get there, as
 * a calm note in the chart's place rather than an error.
 */
export function ChartGuidance({ message }: { message: string }) {
  return (
    <Stack
      h="100%"
      align="center"
      justify="center"
      p="md"
      data-testid="chart-guidance"
    >
      <Group wrap="nowrap" align="flex-start" gap="xs" maw={520}>
        <CustomIcon
          icon={INFO_ICON}
          color={cv.primary}
          style={{ flexShrink: 0 }}
        />
        <Text size="sm" c="dimmed">
          {message}
        </Text>
      </Group>
    </Stack>
  );
}
