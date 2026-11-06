import config from '@microquant/workspace/eslint.config.mjs';
import { defineConfig } from 'eslint/config';

export default defineConfig(config, {
  // As in ui-core: the edition supplies its tenant and its staff pages
  rules: {
    'no-restricted-syntax': [
      'error',
      {
        selector:
          ':matches(Literal[value=/@microquant\\.io/], TemplateElement[value.raw=/@microquant\\.io/])',
        message:
          "Shared code doesn't check for microQuant's own users. The edition's staff pages come through useShellSlots().",
      },
      {
        selector: 'Literal[value=/^_(root|private)$/]',
        message: 'Shared code reads the root org and the private bucket from useScope().',
      },
    ],
  },
});
