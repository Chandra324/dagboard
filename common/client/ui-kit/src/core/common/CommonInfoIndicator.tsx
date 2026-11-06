import type { ReactNode } from 'react';
import {
  Anchor,
  Flex,
  Group,
  HoverCard,
  Indicator,
  List,
  ScrollArea,
  Stack,
  Text,
} from '@mantine/core';
import type { SettingInfo } from '@microquant/model/dashboards/types/Setting';

import CustomIcon from '../custom/CustomIcon.tsx';
import { INFO_ICON } from '../utils/constants.ts';

export const CommonInfoIndicator = ({
  children,
  info,
}: {
  children: ReactNode;

  info?: SettingInfo;
}) => {
  const { description, citations, title, subtitle, icon } = info || {};

  return info ? (
    <Indicator
      size={0}
      inline
      position="middle-end"
      offset={-20}
      label={
        <HoverCard withArrow width={350} withinPortal openDelay={200}>
          <HoverCard.Target>
            <Flex align="center">
              <CustomIcon
                icon={INFO_ICON}
                size="sm"
                color="var(--mantine-primary-color-filled)"
              />
            </Flex>
          </HoverCard.Target>
          <HoverCard.Dropdown>
            <Stack>
              {(icon || title || subtitle) && (
                <Group>
                  {icon && (
                    <CustomIcon
                      icon={icon}
                      size="xl"
                      color="var(--mantine-primary-color-filled)"
                    />
                  )}
                  <Stack gap={5}>
                    {title && (
                      <Text fw={700} size="sm" sx={{ lineHeight: 1 }}>
                        {title}
                      </Text>
                    )}
                    {subtitle && (
                      <Text
                        size="xs"
                        c="var(--mantine-color-dimmed)"
                        sx={{ lineHeight: 1 }}
                      >
                        {subtitle}
                      </Text>
                    )}
                  </Stack>
                </Group>
              )}

              <ScrollArea.Autosize mah="250px">
                <Stack>
                  <Text size="sm" sx={{ whiteSpace: 'normal' }}>
                    {description}
                  </Text>

                  {citations && citations.length !== 0 && (
                    <List>
                      {citations.map((citation, index) => (
                        <List.Item
                          key={index}
                          icon={
                            citation.sourceIcon ? (
                              <CustomIcon
                                icon={citation.sourceIcon}
                                size="xs"
                              />
                            ) : undefined
                          }
                        >
                          <Anchor href={citation.sourceUrl} target="_blank">
                            {citation.sourceName}
                          </Anchor>
                        </List.Item>
                      ))}
                    </List>
                  )}
                </Stack>
              </ScrollArea.Autosize>
            </Stack>
          </HoverCard.Dropdown>
        </HoverCard>
      }
    >
      {children}
    </Indicator>
  ) : (
    <>{children}</>
  );
};
