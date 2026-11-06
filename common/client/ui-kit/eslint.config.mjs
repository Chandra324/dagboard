import config from '@microquant/workspace/eslint.config.mjs';
import { defineConfig } from 'eslint/config';

export default defineConfig(config, {
  // Studio's conventions, which the code moved from studio follows: an unused argument starts
  // with _, and `a && f()` or a default assigned before it's overwritten are allowed
  rules: {
    '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    '@typescript-eslint/no-unused-expressions': 'off',
    'no-useless-assignment': 'off',
  },
});
