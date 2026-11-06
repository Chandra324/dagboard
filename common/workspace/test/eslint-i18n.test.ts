// The lint rule for the app's languages (eslint-i18n.mjs): in an extracted area, JSX text and
// the user-facing props must go through t(); outside one, nothing is reported.
import { fileURLToPath } from 'node:url';
import { RuleTester } from 'eslint';
import tseslint from 'typescript-eslint';
import { afterAll, describe, it } from 'vitest';
import i18n from '../eslint-i18n.mjs';

RuleTester.describe = describe;
RuleTester.it = it;
(RuleTester as unknown as { afterAll: typeof afterAll }).afterAll = afterAll;

const ROOT = fileURLToPath(new URL('../../..', import.meta.url));
const AREA = `${ROOT}common/client/ui-core/src/core/user-settings/Section.tsx`;
const OTHER = `${ROOT}common/client/ui-core/src/dashboards/Board.tsx`;
const options = [{ areas: ['common/client/ui-core/src/core/user-settings'] }];

new RuleTester({
  languageOptions: { parser: tseslint.parser, parserOptions: { ecmaFeatures: { jsx: true } } },
}).run('i18n/no-literal-text', i18n.rules['no-literal-text'], {
  valid: [
    { filename: AREA, options, code: "const a = <b title={t('Close')}>{t('Save {name}', { name })}</b>;" },
    // Punctuation, numbers, values and props the user doesn't read
    { filename: AREA, options, code: "const a = <b className=\"row\" data-testid=\"save\">{name} · 42 — {count}</b>;" },
    // Outside the extracted areas
    { filename: OTHER, options, code: 'const a = <b title="Close">Save</b>;' },
  ],
  invalid: [
    {
      filename: AREA,
      options,
      code: "const a = <b title=\"Close\" aria-label={'Shut'} placeholder={`Name`}>Save {'it'}</b>;",
      errors: ['Close', 'Shut', 'Name', 'Save', 'it'].map((text) => ({ messageId: 'text', data: { text } })),
    },
    { filename: AREA, options, code: 'const a = <>Hello</>;', errors: [{ messageId: 'text' }] },
  ],
});
