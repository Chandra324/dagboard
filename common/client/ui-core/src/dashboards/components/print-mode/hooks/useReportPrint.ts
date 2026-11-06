import { create } from 'zustand';

interface ReportPrintState {
  /** Whether the report prints once it's ready */
  requested: boolean;
}

const useReportPrintStore = create<ReportPrintState>(() => ({
  requested: false,
}));

/** Whether the report is asked to print once it's ready. */
export const useReportPrintRequested = () =>
  useReportPrintStore((s) => s.requested);

/** Whether a print asked for is still to be made. */
export const isReportPrintRequested = () =>
  useReportPrintStore.getState().requested;

/** Asks the report to print once it shows its results, as the Share dialog's PDF does. */
export function requestReportPrint() {
  useReportPrintStore.setState({ requested: true });
}

/** Drops a print the report hasn't made yet, as opening or leaving the report otherwise does. */
export function cancelReportPrint() {
  useReportPrintStore.setState({ requested: false });
}
