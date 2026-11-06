import { useState, type ReactNode } from 'react';
import { Badge, Popover, useMatches } from '@mantine/core';
import CustomButton from '@microquant/ui-kit/core/custom/CustomButton.tsx';
import CustomIconWrapper from '@microquant/ui-kit/core/custom/CustomIcon.tsx';

interface DataControlButtonProps {
  icon: string;
  label: string;
  count: number;
  children: ReactNode;
}

export const DataProcessingButton = ({
  icon,
  label,
  count,
  children,
}: DataControlButtonProps) => {
  // ** global state ** //

  // ** local state ** //
  const [opened, setOpened] = useState(false);
  const smallScreen = useMatches({
    base: true,
    sm: false,
  });

  // ** local vars ** //
  const iconComponent = <CustomIconWrapper icon={icon} size="sm" />;

  // ** handlers ** //
  return (
    <Popover
      opened={opened}
      onChange={setOpened}
      trapFocus
      withinPortal={false}
      withArrow
      offset={16}
    >
      <Popover.Target>
        <CustomButton
          size="xs"
          variant="subtle"
          onClick={() => setOpened((o) => !o)}
          leftSection={smallScreen ? undefined : iconComponent}
          rightSection={
            <Badge
              size="xs"
              variant="default"
              style={{ visibility: count > 0 ? 'visible' : 'hidden' }}
            >
              {count}
            </Badge>
          }
        >
          {smallScreen ? iconComponent : label}
        </CustomButton>
      </Popover.Target>

      <Popover.Dropdown w={350} p={0} bd="none">
        {children}
      </Popover.Dropdown>
    </Popover>
  );
};
