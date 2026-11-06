import { useEffect, useState } from 'react';

import { reportPanelHeight } from './panel-layout.ts';

/**
 * A report panel's height, in whole pages of `pageHeight` pixels, from its content's measured
 * height. It starts at one page, and keeps its last height while the content measures nothing,
 * such as while it's hidden.
 */
export function useReportPanelHeight(
  contentHeight: number,
  pageHeight: number
): number {
  const [height, setHeight] = useState(pageHeight);

  // follows the content's size, which is measured once it renders
  useEffect(() => {
    if (contentHeight) {
      setHeight(reportPanelHeight(contentHeight, pageHeight));
    }
  }, [contentHeight, pageHeight]);

  return height;
}
