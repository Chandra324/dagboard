import { useNavigate, useSearch } from '@tanstack/react-router';
import { create } from 'zustand';

import { searchChange } from '../../../../core/utils/search-change.ts';
import type { Size } from '../../../gridstack/gridsize-util.ts';
import useDashboardLayout from '../../../hooks/useDashboardLayout.ts';
import { cancelReportPrint } from './useReportPrint.ts';

interface ReportModeHistoryState {
  previousDashboardLayout: Size | null;
  /** The forcedTheme the dagboard had before the report, which leaving it gives back */
  previousForcedTheme: string | undefined;
}

interface ReportModeHistoryActions {
  setPreviousDashboardLayout: (layout: Size) => void;
  setPreviousForcedTheme: (forcedTheme: string | undefined) => void;
}

const useReportModeHistoryStore = create<
  ReportModeHistoryState & ReportModeHistoryActions
>((set) => ({
  previousDashboardLayout: null,
  previousForcedTheme: undefined,
  setPreviousDashboardLayout: (previousDashboardLayout) =>
    set(() => ({ previousDashboardLayout })),
  setPreviousForcedTheme: (previousForcedTheme) =>
    set(() => ({ previousForcedTheme })),
}));

const useReportModeControls = () => {
  // ** global state ** //
  // With no destination, navigate() stays on the current dagboard and changes its search
  const navigate = useNavigate();

  const { layout, forcedTheme } = useSearch({ strict: false });

  const [localStorageLayout] = useDashboardLayout();

  const previousDashboardLayout = useReportModeHistoryStore(
    (state) => state.previousDashboardLayout
  );
  const setPreviousDashboardLayout = useReportModeHistoryStore(
    (state) => state.setPreviousDashboardLayout
  );
  const previousForcedTheme = useReportModeHistoryStore(
    (state) => state.previousForcedTheme
  );
  const setPreviousForcedTheme = useReportModeHistoryStore(
    (state) => state.setPreviousForcedTheme
  );

  // ** local state ** //

  // ** local vars ** //
  const layoutOnExit =
    previousDashboardLayout === 'report'
      ? localStorageLayout || 'xl'
      : previousDashboardLayout || localStorageLayout || 'xl';

  // ** handlers ** //
  // Opening or leaving the report drops a print asked for earlier that it didn't make.
  // Both keep the search's other params, and leaving gives back the theme a link forced.
  const enterReportMode = () => {
    cancelReportPrint();
    setPreviousDashboardLayout(layout!);
    if (layout !== 'report') setPreviousForcedTheme(forcedTheme);
    navigate(searchChange({ layout: 'report', forcedTheme: 'light' }));
  };
  const exitReportMode = () => {
    cancelReportPrint();
    if (layout === 'report') {
      navigate(searchChange({ layout: layoutOnExit, forcedTheme: previousForcedTheme }));
    }
  };

  return { enterReportMode, exitReportMode };
};
export default useReportModeControls;

// hook to generate PDF with backend service, commented out incase it is needed in the future

// export interface PDF {
//   pdfUrl: string | null;
//   isLoading: boolean;
//   orientationWhenGenerated: ReportModeOrientation;
//   paperSizeWhenGenerated: ReportModePaperSize;
// }
// interface GeneratePDFOptions {
//   currentOrientation: ReportModeOrientation;
//   currentPaperSize: ReportModePaperSize;
//   onSuccess?: (pdfObjUrl: string) => void;
// }

// export const useGeneratePDFs = () => {
//   const pdf = usePDFStore((state) => state.pdf);
//   const setPdf = usePDFStore((state) => state.setPdf);

//   const generatePDF = useCallback(
//     ({
//       currentOrientation,
//       currentPaperSize,
//       onSuccess,
//     }: GeneratePDFOptions) => {
//       const initialPdf: PDF = {
//         pdfUrl: null,
//         isLoading: true,
//         orientationWhenGenerated: currentOrientation,
//         paperSizeWhenGenerated: currentPaperSize,
//       };

//       setPdf(initialPdf);

//       const buildTabUrl = () => {
//         const tabUrl = new URL(window.location.href);

//         tabUrl.searchParams.set('layout', 'report');
//         return tabUrl.toString();
//       };

//       new Promise<Blob>((resolve, reject) => {
//         const observable = CLIENT_GATEWAY.downloadDashboardPdf(buildTabUrl());
//         const b64Chunks: number[] = [];
//         observable.subscribe({
//           next: (pdfChunk) => {
//             // base64Str += pdfChunk.data;
//             const byteCharacters = atob(pdfChunk.data!);

//             // // Create a typed array of bytes
//             for (let i = 0; i < byteCharacters.length; i++) {
//               b64Chunks.push(byteCharacters.charCodeAt(i));
//             }
//           },
//           error: (err) => {
//             reject(err);
//           },
//           complete: () => {
//             // Create a Blob from the byte array
//             const blob = new Blob([new Uint8Array(b64Chunks)], {
//               type: 'application/pdf',
//             });
//             resolve(blob);
//           },
//         });
//       })
//         .then((blob) => {
//           const pdfObjUrl = URL.createObjectURL(blob);

//           setPdf({
//             ...pdf!,
//             pdfUrl: pdfObjUrl,
//             isLoading: false,
//           });

//           onSuccess?.(pdfObjUrl);
//         })
//         .catch((err) => {
//           console.error(err);
//           setPdf({
//             ...pdf!,
//             isLoading: false,
//           });
//         });
//     },
//     [pdf, setPdf]
//   );

//   return { pdf, generatePDF };
// };
