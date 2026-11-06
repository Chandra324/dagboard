import config from '@microquant/workspace/vitest.config.mjs';
import { defineConfig, mergeConfig } from 'vitest/config';

export default mergeConfig(
  config,
  defineConfig({
    // Builds the example package once, in Node, for test/example.test.ts, which runs it on jsdom
    test: { globalSetup: ['./test/build-example.ts'] },
  }),
);
