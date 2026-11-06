import { useMemo } from 'react';

import { useDagboardContext } from '../../../providers/DagboardProvider/DagboardProvider.tsx';
import {
  reportLocale,
  reportPage,
  type ReportPage,
} from '../utils/report-page.ts';

/** The page the dagboard's report is laid out on and prints on. */
export function useReportPage(): ReportPage {
  const settings = useDagboardContext((s) => s.dashboard.settings);
  return useMemo(() => reportPage(settings, reportLocale()), [settings]);
}
