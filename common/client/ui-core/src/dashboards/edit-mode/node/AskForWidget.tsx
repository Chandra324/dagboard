// The Input and Viz Brick pickers' "Ask the assistant" row: the user says what the brick
// should take or show, and the assistant makes it as the workspace's own widget, with the picker's
// kind in the question, and its panel shows it made. The dagboard is open in edit mode, with changes
// it may not have saved, so the assistant makes only the widget, which the picker then lists for
// the user to add. Only in an edition with an assistant of its own and a backend that installs
// widget packages, which the widgets it makes are.
import { t } from '@microquant/model/core/i18n/locale';
import { useState } from 'react';
import { Button, Group, Paper } from '@mantine/core';
import { modals } from '@mantine/modals';
import CustomIcon from '@microquant/ui-kit/core/custom/CustomIcon.tsx';
import CustomTextInput from '@microquant/ui-kit/core/custom/CustomTextInput.tsx';
import { ASSISTANT_ICON } from '@microquant/ui-kit/core/utils/constants.ts';

import {
  useAskAssistant,
  useHasAssistant,
} from '../../../core/ai-assistant/hooks/useAskAssistant.ts';
import { useBackend } from '../../../core/backend/BackendProvider.tsx';
import { isSubmitEnter } from '../../../core/utils/keyboard.ts';

/** The kind of widget a picker lists. */
export type PickerKind = 'input' | 'visualization';

const BRICKS: Record<PickerKind, string> = {
  input: 'Input Brick',
  visualization: 'Viz Brick',
};

const PLACEHOLDERS: Record<PickerKind, () => string> = {
  input: () => t('A slider from 0 to 100, in steps of 5'),
  visualization: () => t('A candlestick chart of the prices'),
};

/**
 * The question a picker asks: a new widget of its kind for the dagboard open beside the panel, which
 * the question names (withPage), made with create_widget, and nothing else, since the user adds it
 * from the picker.
 */
export function widgetQuestion(kind: PickerKind, what: string): string {
  const brick = BRICKS[kind];
  return [
    `Make a new ${brick} for this dagboard with create_widget: ${what.trim()}`,
    '',
    `Make only the ${brick}, and don't change the dagboard: I'll add it from the ${brick} picker.`,
  ].join('\n');
}

/**
 * The question Make asks for a new widget of `kind`, from any page: the widget alone, made
 * with create_widget, which the user then adds to a dagboard from its picker.
 */
export function newWidgetQuestion(kind: PickerKind, what: string): string {
  const brick = BRICKS[kind];
  return [
    `Make a new ${brick} with create_widget: ${what.trim()}`,
    '',
    `Make only the ${brick}: I'll add it to a dagboard from the ${brick} picker.`,
  ].join('\n');
}

/** Whether the edition's assistant makes widgets: its own assistant, and a backend that installs widget packages. */
export function useAssistantMakesWidgets(): boolean {
  const hasAssistant = useHasAssistant();
  const { widgets } = useBackend();
  return hasAssistant && widgets !== undefined;
}

/** "Ask the assistant" for a new widget of the picker's kind, where the edition can make one. */
export function AskForWidget({ kind }: { kind: PickerKind }) {
  // ** global state ** //
  const makesWidgets = useAssistantMakesWidgets();
  const ask = useAskAssistant();

  // ** local state ** //
  const [what, setWhat] = useState('');

  if (!makesWidgets) return null;

  const submit = () => {
    if (what.trim() === '') return;
    // The panel shows the answer, beside the dagboard
    modals.closeAll();
    ask(widgetQuestion(kind, what));
  };

  return (
    <Paper withBorder p="xs" mx="xl" mb="xs" data-testid="ask-for-widget">
      <Group gap="xs" align="flex-end" wrap="nowrap">
        <CustomTextInput
          label={t('Ask the assistant for a new {brick}', { brick: BRICKS[kind] })}
          placeholder={PLACEHOLDERS[kind]()}
          value={what}
          onChange={(e) => setWhat(e.target.value)}
          onKeyDown={(e) => {
            if (isSubmitEnter(e)) submit();
          }}
          style={{ flex: 1 }}
          data-testid="ask-for-widget-input"
        />
        <Button
          variant="default"
          leftSection={<CustomIcon icon={ASSISTANT_ICON} size="sm" />}
          disabled={what.trim() === ''}
          onClick={submit}
          data-testid="ask-for-widget-submit"
        >
          {t('Ask')}
        </Button>
      </Group>
    </Paper>
  );
}
