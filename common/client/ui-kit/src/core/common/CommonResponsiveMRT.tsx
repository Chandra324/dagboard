import type { ReactNode } from 'react';
import { Box } from '@mantine/core';

export const CommonResponsiveMRT = ({ children }: { children: ReactNode }) => {
  return (
    <Box
      sx={(_, u) => ({
        [u.smallerThan('xs')]: {
          '& td': {
            paddingLeft: '0.25rem!important',
            paddingRight: '0.25rem!important',
          },
          '& th': {
            paddingLeft: '0.25rem!important',
            paddingRight: '0.25rem!important',
          },
          '& .mantine-Card-cardSection': {
            paddingLeft: '0.25rem',
            paddingRight: '0.25rem',
          },
          '& th .iconify': {
            display: 'none',
          },
        },
        '& .mantine-Alert-wrapper': {
          display: 'flex',
          alignItems: 'center',
        },
      })}
    >
      {children}
    </Box>
  );
};
