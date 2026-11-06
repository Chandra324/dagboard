import { memo, type ReactNode } from 'react';

import { getIsMobile } from '../../../../core/utils/getIsMobile.ts';
import SubdagboardDesktopLayout from './desktop/SubdagboardDesktopLayout.tsx';
import SubdagboardMobileLayout from './mobile/SubdagboardMobileLayout.tsx';

interface SubdagboardLayoutWrapperProps {
  children: ReactNode;
}

/**
 * SubdagboardLayout is responsible for conditionally nesting the root dashboard
 * within one or more sub-dashboards (top/left/right/bottom).
 * If we're in preview mode, it wraps the children in these sub-dashboards.
 * Otherwise (in layout mode), it passes the children through unwrapped.
 */
const SubdagboardLayout = ({ children }: SubdagboardLayoutWrapperProps) => {
  // ** global state ** //
  const isMobile = getIsMobile();

  // ** local vars ** //

  if (isMobile) {
    return <SubdagboardMobileLayout>{children}</SubdagboardMobileLayout>;
  } else {
    return <SubdagboardDesktopLayout>{children}</SubdagboardDesktopLayout>;
  }
};

export default memo(SubdagboardLayout);
