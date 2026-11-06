import { t } from '@microquant/model/core/i18n/locale';
import { useEffect, useRef, type ReactNode } from 'react';
import {
  ActionIcon,
  Box,
  Fieldset,
  Input,
  Stack,
  Tooltip,
} from '@mantine/core';
import type {
  ScalarMap,
  ScalarMapValueTypes,
} from '@microquant/model/dashboards/types/LatestWidgetConfig';
import { isEqual } from 'lodash-es';
import { type ItemProps, Virtuoso } from 'react-virtuoso';

import { ADD_ICON, cv } from '../../utils/constants.ts';
import CustomIconWrapper from '../CustomIcon.tsx';
import { useOnBlur } from './hooks/useOnBlur.ts';
import { useScalarMap } from './hooks/useScalarMap.ts';
import { ScalarMapInputEntry } from './ScalarMapInputEntry.tsx';

export interface ScalarMapInputProps {
  value: ScalarMap;
  onChange: (value: ScalarMap) => void;
  onBlur?: () => void;
  error?: ReactNode;
  label?: ReactNode;
  disabled?: boolean;
  disableKeys?: boolean;
  disableValues?: boolean;
  allowAddEntry?: boolean;
  allowRemoveEntry?: boolean;
  valueSuggestions?: string[];
  valueType?: ScalarMapValueTypes;
  readOnly?: boolean;
  'data-autofocus'?: boolean;

  /* 
  /  apply this prop when using the STRING_MAP_VALIDATION_METHODS.uniqueKeys
  /  this will tell the component to validate the individual entries internally
  /  and will display the error on the specific input component where the error occurred
  */
  uniqueKeys?: boolean;
}

const INPUT_HEIGHT = 30;
const ROW_HEIGHT = INPUT_HEIGHT + 10;
const MAX_LIST_HEIGHT = 300;

export const ScalarMapInput = ({
  value,
  onChange,
  onBlur,
  label,
  error,
  disabled,
  disableKeys,
  disableValues,
  allowAddEntry = true,
  allowRemoveEntry = true,
  valueSuggestions = [],
  valueType = 'str',
  uniqueKeys = true,
  readOnly = false,
  'data-autofocus': dataAutofocus = false,
}: ScalarMapInputProps) => {
  // ** global state ** //

  // ** local state ** //
  const { entries, onEntryChange, onAdd, onRemove, commit } = useScalarMap({
    value,
    valueType,
    uniqueKeys,
    onCommit: onChange,
  });

  const inputTouchedRef = useRef<boolean>(false);
  const prevValueRef = useRef<ScalarMap>(value);

  const fieldsetRef = useOnBlur(() => {
    commit();
    inputTouchedRef.current = true;
  }, [entries, onBlur, commit]);

  // ** local vars ** //
  const listHeight = Math.min(entries.length * ROW_HEIGHT, MAX_LIST_HEIGHT);

  // ** handlers ** //

  // ** effects ** //
  useEffect(() => {
    if (inputTouchedRef.current && !isEqual(value, prevValueRef.current)) {
      prevValueRef.current = value;
      onBlur?.();
    }
  }, [value, onBlur, commit]);

  return (
    <Input.Wrapper error={error}>
      <Fieldset
        ref={fieldsetRef}
        legend={label}
        disabled={disabled}
        w="100%"
        styles={{
          root: {
            borderColor: error ? cv.error : undefined,
          },
          legend: {
            color: error ? cv.error : undefined,
          },
        }}
      >
        <Stack gap="xs" h="100%">
          <Box style={{ height: listHeight }}>
            <Virtuoso
              data={entries}
              style={{ height: '100%', width: '100%' }}
              components={{
                Item: RowWrapper,
              }}
              itemContent={(index, entry) => (
                <ScalarMapInputEntry
                  entry={entry}
                  entryIdx={index}
                  handleEntryChange={onEntryChange}
                  handleRemoveEntry={onRemove}
                  disableKeys={disableKeys}
                  disableValues={disableValues}
                  allowRemoveEntry={allowRemoveEntry}
                  valueSuggestions={valueSuggestions}
                  valueType={valueType}
                  readOnly={readOnly}
                  dataAutofocus={dataAutofocus}
                />
              )}
            />
          </Box>

          {allowAddEntry && !readOnly && (
            <Tooltip label={t('Add new entry')}>
              <ActionIcon
                onClick={onAdd}
                aria-label={t('Add new entry')}
                {...(dataAutofocus ? { 'data-autofocus': true } : {})}
              >
                <CustomIconWrapper icon={ADD_ICON} />
              </ActionIcon>
            </Tooltip>
          )}
        </Stack>
      </Fieldset>
    </Input.Wrapper>
  );
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const RowWrapper = (props: ItemProps<any>) => <Box {...props} pb="xs" />;
