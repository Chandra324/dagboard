// The node editor's Outputs tab: an alias for each of the node's outputs, with its error.
import { t } from '@microquant/model/core/i18n/locale';
import { Box, Tooltip } from '@mantine/core';
import CustomTextInput from '@microquant/ui-kit/core/custom/CustomTextInput.tsx';

import type { OutputAlias } from '../node-edits.ts';

export function OutputsEditor({
  outputsWithAlias,
  updateAlias,
}: {
  outputsWithAlias: OutputAlias[];
  updateAlias: (alias: string, slotKey: string) => void;
}) {
  return (
    <>
      {outputsWithAlias.map(({ output, alias, error }) => {
        const { type: dataType, name, container: objectType } = output;

        return (
          <Box key={name} pt="xs">
            <Tooltip
              label={`${dataType} ${objectType}`}
              position="top-start"
              withinPortal
            >
              <CustomTextInput
                label={name}
                placeholder={t('Alias')}
                value={alias || ''}
                error={error}
                onChange={(e) => {
                  updateAlias(e.target.value, name);
                }}
              />
            </Tooltip>
          </Box>
        );
      })}
    </>
  );
}
