// The workspace's Vitest config, with time for the tests that build the site and start its servers.
import config from '@microquant/workspace/vitest.config.mjs';
import { defineConfig, mergeConfig } from 'vitest/config';

export default mergeConfig(config, defineConfig({ test: { testTimeout: 30_000 } }));
