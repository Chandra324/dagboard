import { t } from '@microquant/model/core/i18n/locale';
import Panel from '@microquant/ui-kit/core/common/resizable-panels/Panel.tsx';
import PanelResizeHandle from '@microquant/ui-kit/core/common/resizable-panels/PanelResizeHandle.tsx';

import { editorLanguage } from '../brick-language.ts';
import { between } from './stacked-panels.ts';
import SuggestionsSection, {
  type SuggestionPanelState,
} from './suggestions-section/SuggestionsSection.tsx';

/**
 * The assistant's code beside the brick's, from the prompt in its panel, to apply to the editor's,
 * and the handle between it and the run section.
 */
export function SuggestedCodePanel({
  stacked,
  panel,
  language,
  isFetching,
  onApply,
  onPrompt,
  onClose,
}: {
  /** Whether the page's panels stack, as on a phone */
  stacked: boolean;
  panel: NonNullable<SuggestionPanelState>;
  /** The brick's language, which the assistant writes in */
  language: string | undefined;
  isFetching: boolean;
  onApply: (code: string) => void;
  onPrompt: (prompt: string) => void;
  onClose: () => void;
}) {
  return (
    <>
      <Panel
        order={3}
        panelId="code-side-panel"
        defaultSize={35}
        withCard
        title={t('Suggested Code')}
        cardProps={{ withBorder: true }}
        panelActions={[
          {
            label: t('Close'),
            icon: 'tabler:x',
            onClick: onClose,
            btnType: 'action-icon',
            tooltip: t('Close'),
            type: 'object',
          },
        ]}
      >
        <SuggestionsSection
          suggestionPanelState={panel}
          language={editorLanguage(language)}
          isFetching={isFetching}
          onApplyCode={onApply}
          onPromptSubmit={onPrompt}
        />
      </Panel>

      <PanelResizeHandle
        label={t('Resize the suggested code and the inputs')}
        {...between(stacked, 'side-panel', 'run-section-panel')}
      />
    </>
  );
}
