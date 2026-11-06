import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

const css = readFileSync(new URL('./globals.css', import.meta.url), 'utf8');
// The print block: from its @media to the first brace that closes a line's first column
const print = css.slice(
  css.indexOf('@media print {'),
  css.indexOf('\n}', css.indexOf('@media print {'))
);

describe("the app's print style", () => {
  test('shows whatever overflows, but keeps text cut to its lines cut', () => {
    expect(print).toContain('overflow: visible !important;');
    const clamp = print.slice(print.indexOf('[data-line-clamp] {'));
    expect(clamp.slice(0, clamp.indexOf('}'))).toContain(
      'overflow: hidden !important;'
    );
  });
});
