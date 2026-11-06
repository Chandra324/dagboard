import type { ComponentProps } from 'react';
import { Box } from '@mantine/core';
import { CommonLoadingOverlay } from '@microquant/ui-kit/core/common/common-loaders/CommonLoadingOverlay.tsx';
import { CustomMonacoInput } from '@microquant/ui-kit/core/custom/CustomMonacoInput.tsx';

import { MonacoLoadFailed } from '../../../functions/components/editor/MonacoLoadFailed.tsx';
import { useMonacoLoader } from '../../../functions/components/editor/useMonacoLoader.ts';

/** The node's CSS editor: ui-kit's Monaco input, once Monaco's loader is configured. */
export function CssEditor(props: ComponentProps<typeof CustomMonacoInput>) {
  const monacoLoad = useMonacoLoader();

  return monacoLoad === 'ready' ? (
    <CustomMonacoInput {...props} />
  ) : (
    <Box pos="relative" h={300}>
      {monacoLoad === 'failed' ? <MonacoLoadFailed /> : <CommonLoadingOverlay visible />}
    </Box>
  );
}
