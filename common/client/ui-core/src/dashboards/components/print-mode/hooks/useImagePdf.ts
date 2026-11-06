import { useState } from 'react';
import { t } from '@microquant/model/core/i18n/locale';
import { notifyError } from '@microquant/ui-kit/core/utils/notification-utils.tsx';

import { useDagboardContext } from '../../../providers/DagboardProvider/DagboardProvider.tsx';
import { dagboardTitle } from '../utils/report-footer.ts';
import { useReportPage } from './useReportPage.ts';

/**
 * The fallback PDF of the report, for a browser whose print dialog the user can't use: the page
 * drawn as images. `generate` saves it, and `isGenerating` is true until it's saved or has failed.
 */
export function useImagePdf(): {
  isGenerating: boolean;
  generate: () => Promise<void>;
} {
  const page = useReportPage();
  const dagboardName = useDagboardContext((s) =>
    dagboardTitle(s.dashboard.id)
  );
  const header = useDagboardContext(
    (state) => state.dashboard.settings.report.header
  );
  const footer = useDagboardContext(
    (state) => state.dashboard.settings.report.footer
  );
  const [isGenerating, setIsGenerating] = useState(false);

  const generate = async () => {
    setIsGenerating(true);
    try {
      const element = document.getElementById('dashboard-root');
      if (!element) return;

      const { saveImagePdf } = await import('../utils/image-pdf.ts');
      await saveImagePdf(element, { page, header, footer, dagboardName });
    } catch {
      notifyError(t("Couldn't create the PDF"), t('Try again.'));
    } finally {
      setIsGenerating(false);
    }
  };

  return { isGenerating, generate };
}
