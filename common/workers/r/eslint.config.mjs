import { defineConfig, globalIgnores } from 'eslint/config';
import config from '@microquant/workspace/eslint.config.mjs';

// .webr/ holds webR's package, which npm run fetch puts there
export default defineConfig(globalIgnores(['.webr/', '.webr.tmp/']), config);
