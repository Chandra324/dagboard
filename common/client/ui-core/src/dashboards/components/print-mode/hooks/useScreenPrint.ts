import type {
  ReportModeOrientation,
  ReportModePaperSize,
} from '@microquant/model/dashboards/types/DashboardWrapper';
import { create } from 'zustand';

/** A PDF of the dagboard as the screen shows it: the paper and orientation picked for it. */
export interface ScreenPrintRequest {
  paper: ReportModePaperSize;
  orientation: ReportModeOrientation;
}

interface ScreenPrintState {
  /** The PDF asked for, until its print dialog closes */
  request: ScreenPrintRequest | null;
}

const useScreenPrintStore = create<ScreenPrintState>(() => ({
  request: null,
}));

/** The PDF of the screen's layout asked for, if any. */
export const useScreenPrintRequest = () =>
  useScreenPrintStore((s) => s.request);

/** Asks for a PDF of the dagboard as the screen shows it, as the Share dialog's PDF tab does. */
export function requestScreenPrint(request: ScreenPrintRequest) {
  useScreenPrintStore.setState({ request });
}

/** Ends the PDF asked for, once its print dialog closes, or drops it before it opens. */
export function endScreenPrint() {
  useScreenPrintStore.setState({ request: null });
}
