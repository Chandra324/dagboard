import { t } from '@microquant/model/core/i18n/locale';
import type { OutputPanel } from '@microquant/model/dashboards/types/DashboardWrapper';

import { UncontrolledCommonForm } from '../../core/common/CommonForm/UncontrolledCommonForm.tsx';

interface OutputPanelSettingsModalProps {
  outputPanel: OutputPanel;
  onSave: (title: string, collapsible: boolean) => void;
}

export function OutputPanelEditSettingsForm({
  outputPanel,
  onSave,
}: OutputPanelSettingsModalProps) {
  // ** local vars ** //
  const title = outputPanel?.title || '';
  const collapsible = outputPanel?.collapsible || false;

  return (
    <UncontrolledCommonForm
      onSubmit={({ title, collapsible }) => {
        // A panel may have no title (it then shows none), but not a blank one
        onSave?.((title ?? '').trim(), !!collapsible);
      }}
      initialValues={{
        title,
        collapsible,
      }}
      fields={
        [
          {
            type: 'str',
            container: 'scalar',
            name: 'title',
            label: t('Title'),
          },
          {
            type: 'bool',
            container: 'scalar',
            name: 'collapsible',
            label: t('Collapsible'),
          },
        ] as const
      }
    />
  );
}
