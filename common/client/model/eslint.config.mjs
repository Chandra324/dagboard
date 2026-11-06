import config from '@microquant/workspace/eslint.config.mjs';
import { defineConfig } from 'eslint/config';

export default defineConfig(config, {
  // Studio's convention, which the code moved from studio follows: an unused argument starts with _
  rules: { '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }] },
});
