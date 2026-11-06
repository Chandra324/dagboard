// An info icon beside a control of the brick picker or a node's editor, whose tooltip says what the
// control does. It opens on hover, on focus and on a tap, and a screen reader reads its
// text as the icon's description.
import { useId } from 'react';
import { ActionIcon, Tooltip, VisuallyHidden } from '@mantine/core';
import CustomIcon from '@microquant/ui-kit/core/custom/CustomIcon.tsx';
import { INFO_ICON } from '@microquant/ui-kit/core/utils/constants.ts';

export function InfoTip({
  label,
  text,
  testId,
}: {
  /** The icon's name, such as "More about the label" */
  label: string;
  /** One or two sentences */
  text: string;
  testId?: string;
}) {
  const id = useId();
  return (
    <Tooltip
      label={text}
      multiline
      w={280}
      withArrow
      events={{ hover: true, focus: true, touch: true }}
    >
      <ActionIcon
        variant="subtle"
        size="sm"
        aria-label={label}
        aria-describedby={id}
        data-testid={testId}
      >
        <CustomIcon icon={INFO_ICON} size="sm" />
        <VisuallyHidden id={id}>{text}</VisuallyHidden>
      </ActionIcon>
    </Tooltip>
  );
}
