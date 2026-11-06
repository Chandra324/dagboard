import { createContext, useContext } from 'react';

import { hotModuleReplacementWrapper } from '../../core/utils/hotModuleReplacementWrapper.ts';

/**
 * Whether the dagboard page only shows the dagboard, as DashboardPage's `viewOnly` says: no
 * right-click menu opens, so nothing on the page leads to editing it.
 */
export const ViewOnlyContext = hotModuleReplacementWrapper(
  '__VIEW_ONLY_CONTEXT__',
  createContext(false)
);

export const useViewOnly = () => useContext(ViewOnlyContext);
