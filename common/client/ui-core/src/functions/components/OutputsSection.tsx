import { t } from '@microquant/model/core/i18n/locale';
import { Badge, Group, Stack, Tooltip } from '@mantine/core';
import type { NamedVariable } from '@microquant/model/dashboards/types/LatestWidgetConfig';

import OutputValueVisualization from './OutputValueVisualization.tsx';

interface OutputsSectionProps {
  outputs: NamedVariable[];
  results: NamedVariable[];
  isComputing: boolean;
  /** Whether the results came from code that isn't saved. */
  isPreview?: boolean;
}

export const OutputsSection = ({
  outputs,
  results,
  isComputing,
  isPreview = false,
}: OutputsSectionProps) => {
  // ** global state ** //

  // ** local state ** //

  // ** local vars ** //

  // ** handlers ** //
  return (
    <Stack h="100%">
      {isPreview && (
        <Group justify="flex-end">
          <Tooltip label={t("These results come from the code in the editor, which isn't saved. Save keeps it.")}>
            <Badge size="sm" variant="light" color="orange">
              {t('Preview — not saved')}
            </Badge>
          </Tooltip>
        </Group>
      )}
      {outputs.map((outputNamedValue) => {
        const matchingResult = results.find(
          (result) => result.name == outputNamedValue.name
        );
        return (
          <OutputValueVisualization
            key={outputNamedValue.name}
            outputNamedValue={outputNamedValue}
            resultNamedValue={matchingResult}
            isComputing={isComputing}
          />
        );
      })}
    </Stack>
  );
};
