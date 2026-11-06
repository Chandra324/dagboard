// A widget's label in the node editor, which names it on the dagboard and in other bricks' links.
import { t } from '@microquant/model/core/i18n/locale';
import { Group } from '@mantine/core';
import CustomTextInput from '@microquant/ui-kit/core/custom/CustomTextInput.tsx';

import { InfoTip } from '../InfoTip.tsx';

export function LabelField({
  label,
  onChange,
}: {
  label: string;
  onChange: (label: string) => void;
}) {
  return (
    <Group justify="center" gap="xs">
      <CustomTextInput
        placeholder={t('Label')}
        data-tour="node-editor-label"
        value={label}
        onChange={(e) => {
          onChange(e.currentTarget.value);
        }}
      />
      <InfoTip
        label={t('More about the label')}
        text={t('The label names it on the dagboard, in the graph and in the lists of links of other bricks.')}
        testId="node-editor-label-info"
      />
    </Group>
  );
}
