import { t } from '@microquant/model/core/i18n/locale';
import {
  useEffect,
  useRef,
  useState,
  type JSX,
  type ReactNode,
} from 'react';
import {
  ActionIcon,
  Badge,
  Box,
  ColorPicker,
  Group,
  Input,
  Popover,
  Stack,
  Tooltip,
} from '@mantine/core';
import { useClickOutside } from '@mantine/hooks';
import { throttle } from 'lodash-es';

import CustomIcon from './CustomIcon.tsx';
import { cv } from '../utils/constants.ts';
import { CustomGroup } from './CustomGroup.tsx';
import CustomTextInput from './CustomTextInput.tsx';

interface Props {
  onBlur?: () => void;
  label?: ReactNode;
  error?: string | null;
  disabled?: boolean;
  max?: number;
  min?: number;
  readOnly?: boolean;
  'data-autofocus'?: boolean;
}

interface ControlledProps extends Props {
  value: string[];
  onChange: (colors: string[]) => void;
}

interface UncontrolledProps extends Props {
  defaultValue: string[];
}

function isControlled(props: Props): props is ControlledProps {
  return 'value' in props;
}

function isUncontrolled(props: Props): props is UncontrolledProps {
  return 'defaultValue' in props;
}

function generateRandomRGBA(): string {
  const red = Math.floor(Math.random() * 256);
  const green = Math.floor(Math.random() * 256);
  const blue = Math.floor(Math.random() * 256);

  return `rgba(${red}, ${green}, ${blue}, 1)`;
}

const DEFAULT_PICKER_COLOR = `rgba(62, 129, 133, 1)`;

export function CustomColorMultiSelect(props: ControlledProps): JSX.Element;
export function CustomColorMultiSelect(props: UncontrolledProps): JSX.Element;
export function CustomColorMultiSelect(
  props: ControlledProps | UncontrolledProps
) {
  // ** props ** //
  const {
    onBlur,
    label,
    error,
    disabled,
    max,
    min,
    readOnly = false,
    'data-autofocus': dataAutofocus = false,
  } = props;

  // ** local state ** //
  const [uncontrolledValue, setUncontrolledValue] = useState<string[]>(
    isUncontrolled(props) ? props.defaultValue : []
  );
  const [editOrNew, setEditOrNew] = useState<'edit' | 'new'>('new');
  const [colorToEditIdx, setColorToEditIdx] = useState<number | undefined>();
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [pickerColor, setPickerColor] = useState<string | undefined>(
    DEFAULT_PICKER_COLOR
  );
  const ref = useClickOutside(() => handleClosePopover());

  // ** local vars ** //
  const values = isControlled(props) ? props.value : uncontrolledValue;
  const setter = isControlled(props) ? props.onChange : setUncontrolledValue;
  const canAddNewColor = !max || values.length < max;
  const canRemoveColor = !min || values.length > min;

  const colorToEdit =
    colorToEditIdx !== undefined ? values[colorToEditIdx] : '';

  // ** handlers ** //
  const handleMoveColor = (from: number, to: number) => {
    if (readOnly) return;

    const newColors = [...values];
    const [removed] = newColors.splice(from, 1);
    newColors.splice(to, 0, removed!);
    setter(newColors);
  };

  const handleClosePopover = () => {
    setPopoverOpen(false);
    setColorToEditIdx(undefined);
  };

  const handleAddColor = (color: string) => {
    if (readOnly) return;

    const newColors = [...values, color];
    if (
      (max !== undefined && newColors.length > max) ||
      (min !== undefined && newColors.length < min)
    ) {
      return;
    }
    handleClosePopover();
    setter(newColors);
  };

  const handleEditColor = (color: string) => {
    if (readOnly) return;

    handleClosePopover();
    setter(
      values.map((c, i) => {
        if (i === colorToEditIdx) {
          return color;
        }
        return c;
      })
    );
  };

  const handleRemoveColor = (color: string) => {
    if (readOnly) return;

    const newColors = values.filter((c) => c !== color);

    if (
      (max !== undefined && newColors.length > max) ||
      (min !== undefined && newColors.length < min)
    ) {
      return;
    }

    handleClosePopover();
    setter(newColors);
  };

  const handleAddNewColor = () => {
    if (readOnly) return;

    setEditOrNew('new');
    setPopoverOpen(true);
    setPickerColor(DEFAULT_PICKER_COLOR);
    setColorToEditIdx(undefined);
  };

  return (
    <Input.Wrapper
      label={label}
      error={error}
      id={`color-input-${label}`}
      sx={() => ({
        '& .mantine-InputWrapper-label': {
          display: 'flex',
          alignItems: 'center',
        },
      })}
      labelElement="div"
    >
      <Popover opened={popoverOpen} position="bottom-start" trapFocus>
        <Popover.Target>
          <Input<'div'>
            component="div"
            multiline
            style={{
              overflow: 'hidden',
            }}
            onMouseDown={(e) => {
              e.preventDefault();
              canAddNewColor && handleAddNewColor();
            }}
            onBlur={() => {
              onBlur?.();
            }}
            disabled={disabled}
            error={error}
            id={`color-input-${label}`}
            sx={{
              '& .mantine-Input-input': {
                display: 'flex',
                alignItems: 'center',
                margin: 0,
                padding: '5.5px 8px',
              },
            }}
            {...(dataAutofocus ? { 'data-autofocus': true } : {})}
          >
            <CustomGroup
              align="center"
              wrap="nowrap"
              justify="space-between"
              w="100%"
            >
              <CustomGroup spacing="xs" align="center">
                {values?.map((color, i) => (
                  <ColorBadge
                    key={color + i}
                    color={color}
                    index={i}
                    colorToEdit={colorToEdit}
                    setPickerColor={setPickerColor}
                    setPopoverOpen={setPopoverOpen}
                    setEditOrNew={setEditOrNew}
                    setColorToEditIdx={setColorToEditIdx}
                    readOnly={readOnly}
                  />
                ))}
              </CustomGroup>

              {!readOnly && (
                <ColorInputRightSection
                  handleAddNewColor={handleAddNewColor}
                  canAddNewColor={canAddNewColor}
                />
              )}
            </CustomGroup>
          </Input>
        </Popover.Target>
        <Popover.Dropdown>
          <Box ref={ref}>
            <ColorPickerDropdown
              pickerColor={pickerColor || ''}
              setPickerColor={setPickerColor}
              handleAddColor={handleAddColor}
              handleRemoveColor={handleRemoveColor}
              handleEditColor={handleEditColor}
              handleMoveColor={handleMoveColor}
              setColorToEditIdx={setColorToEditIdx}
              colorToEditIdx={colorToEditIdx}
              valuesLength={values.length}
              editOrNew={editOrNew}
              canRemoveColor={canRemoveColor}
            />
          </Box>
        </Popover.Dropdown>
      </Popover>
    </Input.Wrapper>
  );
}

const ColorInputRightSection = ({
  handleAddNewColor,
  canAddNewColor,
}: {
  handleAddNewColor: () => void;
  canAddNewColor: boolean;
}) => {
  return canAddNewColor ? (
    <ActionIcon onClick={handleAddNewColor} aria-label={t('Add new color')}>
      <CustomIcon icon="tabler:plus" size="sm" />
    </ActionIcon>
  ) : null;
};

// matches hex, rgb, and rgba colors
const VALID_COLOR_REGEX =
  '#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})|rgb\\(\\s*(1?[0-9]{1,2}|2[0-4][0-9]|25[0-5])\\s*,\\s*(1?[0-9]{1,2}|2[0-4][0-9]|25[0-5])\\s*,\\s*(1?[0-9]{1,2}|2[0-4][0-9]|25[0-5])\\s*\\)|rgba\\(\\s*(1?[0-9]{1,2}|2[0-4][0-9]|25[0-5])\\s*,\\s*(1?[0-9]{1,2}|2[0-4][0-9]|25[0-5])\\s*,\\s*(1?[0-9]{1,2}|2[0-4][0-9]|25[0-5])\\s*,\\s*(0|0?\\.\\d+|1(\\.0)?)\\s*\\)';

const isValidColor = (color: string): boolean => {
  return new RegExp(VALID_COLOR_REGEX).test(color);
};

const ColorPickerDropdown = ({
  pickerColor,
  setPickerColor,
  handleAddColor,
  handleRemoveColor,
  handleEditColor,
  handleMoveColor,
  setColorToEditIdx,
  valuesLength,
  colorToEditIdx,
  editOrNew,
  canRemoveColor,
}: {
  pickerColor: string;
  setPickerColor: (color: string) => void;
  handleAddColor: (color: string) => void;
  handleRemoveColor: (color: string) => void;
  handleEditColor: (color: string) => void;
  handleMoveColor: (from: number, to: number) => void;
  setColorToEditIdx: (idx: number) => void;
  colorToEditIdx: number | undefined;
  valuesLength: number;
  editOrNew: 'edit' | 'new';
  canRemoveColor: boolean;
}) => {
  // ** local state ** //
  const [colorTextInput, setColorTextInput] = useState<string>(pickerColor);
  const throttledSetPickerColor = useRef(
    throttle((color: string) => setPickerColor(color), 150)
  );

  // ** handlers ** //
  const validateTextInput = () => {
    if (isValidColor(colorTextInput)) {
      setPickerColor(colorTextInput);
    } else {
      setColorTextInput(pickerColor);
    }
  };

  // ** effects ** //
  useEffect(() => {
    setColorTextInput(pickerColor);
  }, [pickerColor]);

  return (
    <Stack align="center">
      <ColorPicker
        onChange={(color) => throttledSetPickerColor.current(color)}
        value={pickerColor}
        format="rgba"
      />

      <CustomTextInput
        key={pickerColor}
        value={colorTextInput}
        onChange={(e) => setColorTextInput(e.target.value)}
        onBlur={validateTextInput}
      />

      <Group wrap="nowrap" justify="space-between" w="100%">
        <Group>
          <Tooltip label={t('Random Color')}>
            <ActionIcon
              onClick={() => setPickerColor(generateRandomRGBA())}
              aria-label={t('Random Color')}
            >
              <CustomIcon icon="tabler:arrows-random" />
            </ActionIcon>
          </Tooltip>

          {colorToEditIdx !== undefined && (
            <Tooltip label={t('Move Color Left')}>
              <ActionIcon
                disabled={colorToEditIdx === 0}
                onClick={() => {
                  if (colorToEditIdx !== undefined) {
                    handleMoveColor(colorToEditIdx, colorToEditIdx - 1);
                    setColorToEditIdx(colorToEditIdx - 1);
                  }
                }}
                aria-label={t('Move Color Left')}
              >
                <CustomIcon icon="tabler:arrow-left" />
              </ActionIcon>
            </Tooltip>
          )}

          {colorToEditIdx !== undefined && (
            <Tooltip label={t('Move Color Right')}>
              <ActionIcon
                disabled={colorToEditIdx === valuesLength - 1}
                onClick={() => {
                  if (colorToEditIdx !== undefined) {
                    handleMoveColor(colorToEditIdx, colorToEditIdx + 1);
                    setColorToEditIdx(colorToEditIdx + 1);
                  }
                }}
                aria-label={t('Move Color Right')}
              >
                <CustomIcon icon="tabler:arrow-right" />
              </ActionIcon>
            </Tooltip>
          )}
        </Group>
        <Group>
          {canRemoveColor && (
            <Tooltip label={t('Delete Color')}>
              <ActionIcon
                onClick={() => {
                  if (pickerColor && canRemoveColor) {
                    handleRemoveColor(pickerColor);
                  }
                }}
                aria-label={t('Delete Color')}
              >
                <CustomIcon icon="tabler:trash" />
              </ActionIcon>
            </Tooltip>
          )}

          {editOrNew === 'new' ? (
            <Tooltip label={t('Add Color')}>
              <ActionIcon
                onClick={() => {
                  if (pickerColor) {
                    handleAddColor(pickerColor);
                  }
                }}
                aria-label={t('Add Color')}
              >
                <CustomIcon icon="tabler:device-floppy" />
              </ActionIcon>
            </Tooltip>
          ) : (
            <Tooltip label={t('Edit Color')}>
              <ActionIcon
                onClick={() => {
                  if (pickerColor) {
                    handleEditColor(pickerColor);
                  }
                }}
                aria-label={t('Edit Color')}
              >
                <CustomIcon icon="tabler:device-floppy" />
              </ActionIcon>
            </Tooltip>
          )}
        </Group>
      </Group>
    </Stack>
  );
};

const ColorBadge = ({
  color,
  colorToEdit,
  index,
  readOnly,
  setPickerColor,
  setPopoverOpen,
  setEditOrNew,
  setColorToEditIdx,
}: {
  color: string;
  colorToEdit: string | undefined;
  index: number;
  readOnly: boolean;
  setPickerColor: (color: string) => void;
  setPopoverOpen: (isOpen: boolean) => void;
  setEditOrNew: (editOrNew: 'edit' | 'new') => void;
  setColorToEditIdx: (idx: number) => void;
}) => {
  return (
    <Badge
      onClick={() => {
        if (readOnly) return;

        setPickerColor(color);
        setPopoverOpen(true);
        setEditOrNew('edit');
        setColorToEditIdx(index);
      }}
      sx={(theme, u) => {
        return {
          outline: color === colorToEdit ? `2px solid ${cv.primary}` : 'none',
          outlineOffset: '2px',
          display: 'flex',
          justifyContent: 'center',
          background: color,
          width: '30px',
          [u.dark]: {
            color: theme.colors.dark[0],
            border: `0.0625rem solid ${theme.colors.dark[3]}`,
          },
          [u.light]: {
            color: theme.black,
            border: `0.0625rem solid ${theme.colors.gray[4]}`,
          },
          height: '22px',
          fontSize: '0.75rem',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
          fontWeight: 300,
          lineHeight: 1.55,
          textTransform: 'none',
          borderRadius: `${theme.radius.sm}!important`,
          padding: 0,
          cursor: readOnly ? undefined : 'pointer',
          pointerEvents: 'auto',

          paddingLeft: 'calc(0.75rem / 1.5)',
          '& .mantine-Badge-rightSection': {
            display: 'flex',
            alignItems: 'center',
          },
        };
      }}
    />
  );
};
