import { Box, Divider } from '@mantine/core';
import CustomIconWrapper from '@microquant/ui-kit/core/custom/CustomIcon.tsx';
import { cv } from '@microquant/ui-kit/core/utils/constants.ts';

export const DashboardResizeHandle = ({
  orientation = 'vertical',
  isLeft,
}: {
  orientation?: 'horizontal' | 'vertical';
  isLeft?: boolean;
}) => {
  const isVertical = orientation === 'vertical';

  return (
    <Box
      style={{
        display: 'flex',
        position: 'relative',
        width: isVertical ? 'var(--mantine-spacing-md)' : '100%',
        height: isVertical ? '100%' : 'var(--mantine-spacing-md)',
        flexDirection: isVertical ? 'row' : 'column',
        justifyContent: 'center',
        left: isLeft ? '-5px' : undefined,
      }}
    >
      <Divider
        orientation={orientation}
        h={isVertical ? '100%' : undefined}
        size="sm"
        sx={{
          borderColor: cv.border,
        }}
      />
      <CustomIconWrapper
        icon={
          isVertical ? 'fa6-solid:grip-lines-vertical' : 'fa6-solid:grip-lines'
        }
        style={{
          visibility: 'visible',
          position: 'absolute',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
        }}
        className="resize-handle-icon"
        color={cv.border}
        sx={(_, u) => ({
          [u.dark]: {
            backgroundColor: 'var(--mantine-color-body)',
          },
          [u.light]: {
            backgroundColor: 'var(--mantine-color-default)',
          },
        })}
      />
    </Box>
  );
};
