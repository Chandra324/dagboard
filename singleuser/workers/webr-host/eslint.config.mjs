import { defineConfig, globalIgnores } from 'eslint/config';
import config from '@microquant/workspace/eslint.config.mjs';

// dist/ holds the assets, webR's own files among them
export default defineConfig(globalIgnores(['dist/', '.build/']), config);
