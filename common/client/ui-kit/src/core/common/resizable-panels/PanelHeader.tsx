import type { ReactNode } from 'react';
import {
  ActionIcon,
  Group,
  Text,
  Tooltip,
  type ButtonProps,
} from '@mantine/core';

import CustomButton from '../../custom/CustomButton.tsx';
import CustomGradientIcon from '../../custom/CustomGradientIcon.tsx';
import { CustomGroup } from '../../custom/CustomGroup.tsx';
import CustomIconWrapper, {
  type CustomIconProps,
} from '../../custom/CustomIcon.tsx';

type PanelActionObject = {
  label?: string;
  icon: CustomIconProps['icon'];
  gradientIconConfig?: {
    from: string;
    to: string;
    deg: number;
  };
  onClick: () => void;
  btnType?: 'button' | 'action-icon';
  color?: string;
  variant?: ButtonProps['variant'];
  disabled?: boolean;
  loading?: boolean;
  tooltip?: string | ReactNode;
  rightSection?: ReactNode;
  type: 'object';
  'data-tour'?: string;
};

type PanelActionNode = {
  type: 'node';
  node: ReactNode;
};

export type PanelAction = PanelActionObject | PanelActionNode;

interface PanelHeaderProps {
  title?: string;
  panelActions?: PanelAction[];
}
export const PanelHeader = ({ title, panelActions }: PanelHeaderProps) => {
  // ** global state ** //

  // ** local state ** //

  // ** local vars ** //

  // ** handlers ** //
  return title || panelActions ? (
    <Group
      justify="space-between"
      style={{ borderBottom: '1px solid var(--mantine-color-default-border)' }}
    >
      <Text ml="xs" fz="sm">
        {title}
      </Text>

      {panelActions && (
        <CustomGroup gap="4px">
          {panelActions.map((props, i) => {
            switch (props.type) {
              case 'node':
                return props.node;
              case 'object': {
                const {
                  gradientIconConfig,
                  icon,
                  label,
                  tooltip,
                  btnType = 'button',
                  rightSection,
                  // eslint-disable-next-line @typescript-eslint/no-unused-vars
                  type,
                  ...rest
                } = props as PanelActionObject;

                const Button =
                  btnType === 'button' ? (
                    <CustomButton
                      key={i}
                      leftIcon={
                        gradientIconConfig === undefined ? (
                          <CustomIconWrapper icon={icon} />
                        ) : (
                          <CustomGradientIcon
                            icon={icon}
                            from={gradientIconConfig.from}
                            to={gradientIconConfig.to}
                            deg={gradientIconConfig.deg}
                          />
                        )
                      }
                      rightSection={rightSection}
                      {...rest}
                    >
                      {label}
                    </CustomButton>
                  ) : (
                    <ActionIcon key={i} {...rest} aria-label={label}>
                      {gradientIconConfig === undefined ? (
                        <CustomIconWrapper icon={icon} />
                      ) : (
                        <CustomGradientIcon
                          icon={icon}
                          from={gradientIconConfig.from}
                          to={gradientIconConfig.to}
                          deg={gradientIconConfig.deg}
                        />
                      )}
                    </ActionIcon>
                  );

                return (
                  <Tooltip
                    key={i}
                    label={tooltip}
                    zIndex={401}
                    disabled={!tooltip}
                  >
                    {Button}
                  </Tooltip>
                );
              }
            }
          })}
        </CustomGroup>
      )}
    </Group>
  ) : null;
};
