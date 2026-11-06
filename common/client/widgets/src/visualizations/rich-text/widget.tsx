import type { RichTextVizWidgetProps } from './config.ts';
import { CustomRichTextEditor } from '../../shared/custom/CustomRichTextEditor.tsx';

export default function RichTextWidget({
  inputs: { '': value },
}: RichTextVizWidgetProps) {
  return (
    <CustomRichTextEditor
      value={value!}
      readOnly
      border="none"
      backgroundColor="transparent"
    />
  );
}
