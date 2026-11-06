import config from '@microquant/workspace/eslint.config.mjs';
import reactHooks from 'eslint-plugin-react-hooks';
import { defineConfig } from 'eslint/config';

export default defineConfig(config, {
  // React's hooks rules, as studio has them: a hook runs only at a component's or a hook's top
  // level, which is an error, and an effect's or a callback's dependencies list what it reads, which
  // is a warning
  files: ['**/*.{ts,tsx}'],
  plugins: { 'react-hooks': reactHooks },
  rules: {
    'react-hooks/rules-of-hooks': 'error',
    'react-hooks/exhaustive-deps': 'warn',
  },
});
