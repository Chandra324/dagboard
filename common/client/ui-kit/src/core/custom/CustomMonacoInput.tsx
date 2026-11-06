import type { ReactNode } from 'react';
import { t } from '@microquant/model/core/i18n/locale';
import { Box, useComputedColorScheme, useMantineTheme } from '@mantine/core';
import { Editor, type BeforeMount } from '@monaco-editor/react';

export const CustomMonacoInput = ({
  language,
  label,
  value,
  onChange,
}: {
  language: string;
  label: string | ReactNode;
  value: string;
  onChange: (value: string | undefined) => void;
}) => {
  // ** global state ** //
  const theme = useMantineTheme();
  const colorScheme = useComputedColorScheme();

  // The brick editor's themes, defined before the editor mounts, so that its theme, which follows
  // the color scheme, is there from the first paint and on each switch
  const beforeMount: BeforeMount = (monaco) => {
    monaco.editor.defineTheme('mq-dark', {
      base: 'vs-dark',
      inherit: true,
      rules: [],
      colors: {
        'editor.background': theme.colors.dark[6],
      },
    });
    monaco.editor.defineTheme('mq-light', {
      base: 'vs',
      inherit: true,
      rules: [],
      colors: {
        'editor.background': '#ffffff',
      },
    });
  };

  return (
    <>
      <Box
        style={{
          // As every input's label, which passes AA in both schemes
          color: 'var(--mantine-color-dimmed)',
          fontSize: '0.875rem',
        }}
      >
        {label}
      </Box>
      <Editor
        height="300px"
        language={language}
        value={value}
        onChange={onChange}
        beforeMount={beforeMount}
        theme={colorScheme === 'dark' ? 'mq-dark' : 'mq-light'}
        loading={t('Loading')}
      />
    </>
  );
};
