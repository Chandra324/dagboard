import { t } from '@microquant/model/core/i18n/locale';
import {
  forwardRef,
  useCallback,
  useState,
  type FocusEventHandler,
} from 'react';
import {
  Box,
  CloseButton,
  Combobox,
  InputBase,
  ScrollArea,
  Stack,
  Text,
  useCombobox,
  type InputBaseProps,
} from '@mantine/core';

import { CustomGroup } from './CustomGroup.tsx';
import CustomIconWrapper from './CustomIcon.tsx';
import type { CustomComboboxItem } from './CustomMultiSelect.tsx';

interface CustomSelectProps extends InputBaseProps {
  value?: string | null;
  placeholder?: string;
  preventDeselect?: boolean;
  data: CustomComboboxItem[];
  creatable?: boolean;
  withoutPortal?: boolean;
  readOnly?: boolean;
  onChange?(value: string | null): void;
  onCreate?(value: string): void;
  onKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  onBlur?: FocusEventHandler<HTMLInputElement>;
  onFocus?: FocusEventHandler<HTMLInputElement>;
}

const CustomSelect = forwardRef<HTMLInputElement, CustomSelectProps>(
  (props, ref) => (
    <CustomSelectContents key={props.value} ref={ref} {...props} />
  )
);

/**
 * The items that the search finds: those whose label has it, and then, in each group, those whose
 * description has each of its words, such as a brick's doc, so that a brick is found by what it
 * does as well as by its name.
 */
export function matching(
  data: CustomComboboxItem[],
  search: string
): CustomComboboxItem[] {
  const typed = search.toLowerCase().trim();
  const words = typed.split(/\s+/).filter((word) => word !== '');
  const byLabel = (item: CustomComboboxItem) =>
    item.label.toLowerCase().includes(typed);
  const byDescription = (item: CustomComboboxItem) => {
    const description = item.description?.toLowerCase();
    return (
      description !== undefined &&
      words.length > 0 &&
      words.every((word) => description.includes(word))
    );
  };
  const found = data.filter((item) => byLabel(item) || byDescription(item));
  if (found.every(byLabel)) {
    return found;
  }
  // Each group stays where its first item is, with its items found by their label first
  const groups = [...new Set(found.map((item) => item.group))];
  const rank = (item: CustomComboboxItem) =>
    groups.indexOf(item.group) * 2 + (byLabel(item) ? 0 : 1);
  return found
    .map((item, at) => ({ item, at, rank: rank(item) }))
    .sort((a, b) => a.rank - b.rank || a.at - b.at)
    .map(({ item }) => item);
}

/** What an option shows of its description: its first paragraph, such as a docstring's summary. */
function summaryOf(description: string): string {
  return (description.trim().split(/\n\s*\n/)[0] ?? '').replace(/\s+/g, ' ');
}

const CustomSelectContents = forwardRef<HTMLInputElement, CustomSelectProps>(
  (
    {
      value: initValue,
      onChange,
      data,
      onCreate,
      disabled,
      onBlur,
      onFocus,
      onKeyDown,
      creatable,
      preventDeselect = false,
      rightSection,
      withoutPortal = false,
      readOnly = false,
      ...props
    },
    ref
  ) => {
    const getLabel = useCallback(
      (value: string | null | undefined) =>
        (value ? data.find((item) => item.value === value)?.label : value) ||
        '',
      [data]
    );
    const combobox = useCombobox({
      onDropdownClose: () => combobox.resetSelectedOption(),
    });

    const [value, setUncontrolledValue] = useState<string | null>(
      initValue || null
    );

    const setValue = onChange || setUncontrolledValue;
    const [search, setSearch] = useState(getLabel(initValue) || '');

    // What Create picks: the text typed, without the spaces around it, which isn't offered when an
    // option has it already, whatever its case (for CustomMultiSelect)
    const created = search.trim();
    const exactOptionMatch = data.some(
      (item) => item.label.toLowerCase() === created.toLowerCase()
    );
    const filteredOptions =
      getLabel(value) === search && data.some((item) => item.label === search)
        ? data
        : matching(data, search);

    const optionOf = (item: CustomComboboxItem) => (
      <Combobox.Option value={item.value} key={item.value}>
        <CustomGroup gap="sm" justify="space-between" clamped wrap="nowrap">
          {item.description ? (
            <Stack gap={0} miw={0}>
              {item.label}
              <Text
                size="xs"
                c="dimmed"
                lineClamp={2}
                data-testid="custom-select-option-description"
              >
                {summaryOf(item.description)}
              </Text>
            </Stack>
          ) : (
            item.label
          )}
          <Box>
            {item.rightSection && item.rightSection}
            {item.value === value && (
              <CustomIconWrapper
                icon="tabler:check"
                size="sm"
                style={{ marginRight: '8px' }}
              />
            )}
          </Box>
        </CustomGroup>
      </Combobox.Option>
    );
    // Consecutive items of a group go under its name
    const runs = filteredOptions.reduce<
      { group?: string; items: CustomComboboxItem[] }[]
    >((all, item) => {
      const last = all.at(-1);
      if (last !== undefined && last.group === item.group) {
        last.items.push(item);
      } else {
        all.push({ group: item.group, items: [item] });
      }
      return all;
    }, []);
    const options = runs.map(({ group, items }, i) =>
      group === undefined ? (
        items.map(optionOf)
      ) : (
        <Combobox.Group key={`${i}:${group}`} label={group}>
          {items.map(optionOf)}
        </Combobox.Group>
      )
    );
    return (
      <Combobox
        store={combobox}
        withinPortal={!withoutPortal}
        position="bottom"
        onOptionSubmit={(val) => {
          if (val === '$create') {
            if (created === '') return;
            setValue(created);
            setSearch(created);
            onCreate?.(created);
          } else {
            setValue(val);
            setSearch(getLabel(val));
          }

          combobox.closeDropdown();
        }}
      >
        <Combobox.Target>
          <InputBase
            ref={ref}
            {...props}
            rightSectionPointerEvents={
              disabled
                ? 'none'
                : rightSection
                  ? undefined
                  : preventDeselect || value === null
                    ? 'none'
                    : undefined
            }
            rightSection={
              disabled ? null : rightSection ? (
                rightSection
              ) : preventDeselect || value === null || readOnly ? (
                <Combobox.Chevron />
              ) : (
                <CloseButton
                  size="sm"
                  onClick={() => {
                    setValue(null);
                    setSearch('');
                  }}
                  disabled={disabled}
                  aria-label={t('Clear value')}
                ></CloseButton>
              )
            }
            value={search}
            onChange={(event) => {
              if (readOnly) return;

              combobox.openDropdown();
              combobox.updateSelectedOptionIndex();
              setSearch(event.currentTarget.value);
            }}
            onClick={() => {
              if (readOnly) return;

              combobox.openDropdown();
            }}
            onFocus={(event) => {
              if (readOnly) return;

              combobox.openDropdown();
              onFocus?.(event);
            }}
            onBlur={(event) => {
              if (readOnly) return;

              combobox.closeDropdown();
              setSearch(getLabel(value));
              onBlur?.(event);
            }}
            disabled={disabled}
            onKeyDown={onKeyDown}
            readOnly={readOnly}
          />
        </Combobox.Target>

        <Combobox.Dropdown>
          <Combobox.Options>
            <ScrollArea.Autosize
              type="scroll"
              mah={300}
              scrollbars="y"
              style={{ overflow: 'hidden' }}
            >
              {options}
              {(onCreate !== undefined || creatable) &&
                !exactOptionMatch &&
                created.length > 0 && (
                  <Combobox.Option value="$create">
                    {t('+ Create {search}', { search: created })}
                  </Combobox.Option>
                )}
            </ScrollArea.Autosize>
          </Combobox.Options>
        </Combobox.Dropdown>
      </Combobox>
    );
  }
);
CustomSelect.displayName = 'CustomSelect';
CustomSelectContents.displayName = 'CustomSelectContents';
export default CustomSelect;
