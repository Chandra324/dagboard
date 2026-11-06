import config from '@microquant/workspace/eslint.config.mjs';
import { defineConfig } from 'eslint/config';

export default defineConfig(config, {
  // Studio's conventions, which the code moved from studio follows. An unused argument or variable
  // starts with _, and a caught error may go unused. `a && f()` and a default assigned before it's
  // overwritten are allowed, and ESLint 8's recommended rules, which studio uses, don't include
  // no-constant-binary-expression.
  rules: {
    '@typescript-eslint/no-unused-vars': [
      'error',
      { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrors: 'none' },
    ],
    '@typescript-eslint/no-unused-expressions': 'off',
    'no-constant-binary-expression': 'off',
    'no-useless-assignment': 'off',
    // The checks that studio's ESLint ran on this code: the edition supplies its tenant and its
    // staff pages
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
