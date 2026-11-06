import { LoadingOverlay, rem, type LoadingOverlayProps } from '@mantine/core';

import { cv } from '../../utils/constants.ts';
import { CommonLoader } from './CommonLoader.tsx';

export const CommonLoadingOverlay = ({ ...props }: LoadingOverlayProps) => {
  // ** global state ** //

  // ** local state ** //

  // ** local vars ** //

  // ** handlers ** //
  return (
    <LoadingOverlay
      loaderProps={{
        children: <CommonLoader size={rem(40)} color={cv.primary} />,
      }}
      {...props}
    />
  );
};
