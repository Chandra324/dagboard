// The unit tests, which need no Pyodide. The tests under Pyodide, in test/pyodide/, run with
// npm run test:pyodide (vitest.pyodide.config.ts). .build/ holds the venvs that build the assets.
import { configDefaults, defineConfig, mergeConfig } from 'vitest/config';
import shared from '@microquant/workspace/vitest.config.mjs';

export default mergeConfig(shared, defineConfig({ test: { exclude: [...configDefaults.exclude, 'test/pyodide/**', '.build/**'] } }));
