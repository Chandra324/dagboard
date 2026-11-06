import config from '@microquant/workspace/vitest.config.mjs';
import { defineConfig, mergeConfig } from 'vitest/config';

export default mergeConfig(
  config,
  defineConfig({
    // No test loads an icon from Iconify's API
    test: { setupFiles: ['./src/test-setup.ts'] },
  }),
);
