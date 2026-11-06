// Shared ESLint config for the workspace packages. A package's eslint.config.mjs re-exports
// it, or spreads it and adds its own entries. Import boundaries aren't checked here but across the
// whole workspace, by dependency-cruiser (dependency-cruiser.mjs).
import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import i18n from './eslint-i18n.mjs';

export default defineConfig(
  // Playwright's test-results/ holds what tests wrote, such as a repo with a widget's script
  globalIgnores(['**/dist/', '**/coverage/', '**/test-results/']),
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    // Config files and tooling scripts run in Node. Browser code is TypeScript, which checks
    // globals itself.
    files: ['**/*.{js,mjs,cjs}'],
    languageOptions: { globals: globals.node },
  },
  {
    // With verbatimModuleSyntax (tsconfig.base.json), `import { type A } from 'x'` still loads x,
    // and a bundler keeps it: a type-only import is `import type { A } from 'x'`
    rules: { '@typescript-eslint/no-import-type-side-effects': 'error' },
  },
  {
    // The app's text, wrapped in t() in the areas already extracted (eslint-i18n.mjs)
    files: ['**/*.{jsx,tsx}'],
    plugins: { i18n },
    rules: { 'i18n/no-literal-text': 'error' },
  },
  { linterOptions: { reportUnusedDisableDirectives: 'error' } },
);
