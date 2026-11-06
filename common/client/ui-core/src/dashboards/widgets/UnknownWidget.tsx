import { t } from '@microquant/model/core/i18n/locale';
import { createContext, useContext } from 'react';
import { Group, Input, Stack, Text } from '@mantine/core';
import CustomIcon from '@microquant/ui-kit/core/custom/CustomIcon.tsx';

/** The icon of a widget whose type the app doesn't have */
export const UNKNOWN_WIDGET_ICON = 'tabler:puzzle-off';

// Why an installed widget isn't drawn, by its type, where its package says why, such as a version
// blocked on a notice
const UnavailableWidgetsContext = createContext<ReadonlyMap<string, string>>(
  new Map()
);

/** Gives the placeholders the reasons installed widgets aren't drawn, by their types. */
export const UnavailableWidgetsProvider = UnavailableWidgetsContext.Provider;

/**
 * What a dagboard shows in place of a widget whose type the app doesn't have: its type, and for an input its label, as
 * every input in an input panel shows one. A visualization's frame shows its label. Where an installed widget of the
 * type isn't drawn, it says why.
 */
export function UnknownWidget({
  subType,
  label,
}: {
  subType: string;
  label?: string;
}) {
  const reason = useContext(UnavailableWidgetsContext).get(subType);
  const placeholder = (
    <Stack
      align="center"
      justify="center"
      gap={2}
      h="100%"
      p="xs"
      style={{
        border: '1px dashed var(--mantine-color-default-border)',
        borderRadius: 'var(--mantine-radius-sm)',
      }}
    >
      <Group gap={6} wrap="nowrap">
        <CustomIcon icon={UNKNOWN_WIDGET_ICON} size="sm" />
        <Text size="sm" fw={500}>
          {subType}
        </Text>
      </Group>
      <Text size="xs" c="dimmed" ta="center">
        {reason ?? t("This brick isn't available here.")}
      </Text>
    </Stack>
  );
  return label == undefined ? (
    placeholder
  ) : (
    <Input.Wrapper label={label}>{placeholder}</Input.Wrapper>
  );
}
