import { defineConfig, globalIgnores } from 'eslint/config';
import config from '@microquant/workspace/eslint.config.mjs';

// .build/ holds the venvs that build the assets
export default defineConfig(globalIgnores(['.build/']), config);
