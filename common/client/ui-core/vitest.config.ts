import config from '@microquant/workspace/vitest.config.mjs';
import { defineConfig, mergeConfig } from 'vitest/config';

export default mergeConfig(
  config,
  defineConfig({
    // No test loads an icon from Iconify's API, and every test's rendered text names no _private
    // or _root
    test: { setupFiles: ['./src/test-setup.ts'] },
  }),
);
