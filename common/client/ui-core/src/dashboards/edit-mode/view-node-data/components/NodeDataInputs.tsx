import { t } from '@microquant/model/core/i18n/locale';
import {
  ActionIcon,
  Box,
  Center,
  Group,
  Stack,
  Text,
  Tooltip,
} from '@mantine/core';
import type {
  ErrorOrNamedVariableWithValues,
  NodeType,
} from '@microquant/model/dashboards/types/DashboardWrapper';
import CustomIconWrapper from '@microquant/ui-kit/core/custom/CustomIcon.tsx';
import { isEqual } from 'lodash-es';

import { FormField } from '../../../../core/common/CommonForm/components/FormField.tsx';

interface NodeDataInputsProps {
  node: NodeType;
  initInputs: ErrorOrNamedVariableWithValues | undefined;
  currentInputs: ErrorOrNamedVariableWithValues | undefined;
  onInputChange: (fieldName: string, value: unknown) => void;
}

export const NodeDataInputs = ({
  node,
  initInputs,
  currentInputs,
  onInputChange,
}: NodeDataInputsProps) => {
  if (currentInputs === undefined || currentInputs.values.length === 0) {
    return <NoInputs />;
  }

  if (currentInputs.error) {
    const { code, msg } = currentInputs.error;
    return (
      <Center>
        <Text c="red">
          {t('Error {code}: {message}', { code, message: msg })}
        </Text>
      </Center>
    );
  }

  // this is so only the first table in this section will be expanded AND mounted
  const firstTableIndex = node.inputs.findIndex(
    (value) => value.container === 'series' || value.container === 'dataframe'
  );

  return (
    <Stack>
      {node.inputs.map((value, i) => {
        // ^ map node.inputs instead of currentInputs to ensure correct order

        const matchingInput = currentInputs.values.find(
          (v) => v.name === value.name
        );

        if (!matchingInput) {
          console.warn(
            `No matching input found for ${value.name} of type ${value.type} and container`
          );

          return null;
        }

        const fieldCurrentValue = matchingInput.value;
        const fieldInitValue = initInputs?.values.find(
          (v) => v.name === value.name
        )?.value;

        return (
          <Group key={i} w="100%" wrap="nowrap" align="flex-end">
            <Box w="100%">
              <FormField
                field={matchingInput}
                value={fieldCurrentValue}
                readOnly={node.type !== 'function'}
                onChange={onInputChange}
                withTypeHints
                sectionsDefaultClosed={i === firstTableIndex ? false : true}
                styleProps={{
                  mah: 300,
                }}
              />
            </Box>

            <Tooltip label={t('Reset value')}>
              <ActionIcon
                // Its name, which the tooltip doesn't give it
                aria-label={t('Reset value')}
                variant="default"
                onClick={() => {
                  if (fieldInitValue) {
                    onInputChange(value.name, fieldInitValue);
                  }
                }}
                disabled={isEqual(fieldCurrentValue, fieldInitValue)}
              >
                <CustomIconWrapper icon="tabler:arrow-back-up" />
              </ActionIcon>
            </Tooltip>
          </Group>
        );
      })}
    </Stack>
  );
};

const NoInputs = () => (
  <Center>
    <Text>{t('No Inputs')}</Text>
  </Center>
);
