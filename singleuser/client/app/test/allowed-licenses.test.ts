// The licences the single-user edition may ship: vite/allowed-licenses.ts reads SPDX
// expressions against one list, and passes a package by its name and version only through its
// tables, which the licences plugin checks with (test/licenses.test.ts).
import { describe, expect, it } from 'vitest';
import { allowedLicense, entryFor, LICENSES, READ_BY_HAND, refusal } from '../vite/allowed-licenses.ts';

describe('allowedLicense', () => {
  it('allows the listed ids, in any case and with "or later"', () => {
    for (const id of LICENSES) expect(allowedLicense(id), id).toBe(true);
    expect(allowedLicense('mit')).toBe(true);
    expect(allowedLicense('Apache-2.0+')).toBe(true);
    expect(allowedLicense('GPL-3.0-only')).toBe(false);
    expect(allowedLicense('LicenseRef-Proprietary')).toBe(false);
  });

  it('passes an OR when one side is allowed, and an AND when every part is', () => {
    expect(allowedLicense('(MPL-2.0 OR Apache-2.0)')).toBe(true);
    expect(allowedLicense('MIT OR GPL-3.0-only')).toBe(true);
    expect(allowedLicense('(BSD-3-Clause AND Apache-2.0)')).toBe(true);
    expect(allowedLicense('MIT AND GPL-3.0-only')).toBe(false);
    // AND binds tighter than OR
    expect(allowedLicense('GPL-3.0-only OR MIT AND ISC')).toBe(true);
    expect(allowedLicense('(GPL-3.0-only OR MIT) AND LGPL-2.1-only')).toBe(false);
  });

  it('leaves an exception to the licence it follows', () => {
    expect(allowedLicense('Apache-2.0 WITH LLVM-exception')).toBe(true);
    expect(allowedLicense('GPL-2.0-only WITH Classpath-exception-2.0')).toBe(false);
  });

  it("reads nothing that isn't an SPDX expression", () => {
    for (const text of ['', 'BSD License', 'The MIT License (MIT)', 'Dual License', 'https://example.com/licence', 'MIT AND', '(MIT', 'MIT)', 'WITH MIT', 'MIT WITH']) {
      expect(allowedLicense(text), text).toBeUndefined();
    }
  });
});

describe('refusal', () => {
  const pandas = entryFor(READ_BY_HAND, 'pandas', '3.0.2');

  it('passes an allowed licence, and one that its entry reads by hand as allowed', () => {
    expect(refusal('MIT')).toBeUndefined();
    expect(pandas?.license).toBe('BSD-3-Clause');
    expect(refusal('BSD License', pandas)).toBeUndefined();
  });

  it("refuses a licence that isn't allowed or isn't SPDX, without an entry or with one that reads a licence that isn't allowed", () => {
    expect(refusal('GPL-3.0-only')).toBe("GPL-3.0-only, which isn't allowed");
    expect(refusal('BSD License')).toBe('"BSD License", which isn\'t SPDX, and no entry names its version');
    expect(refusal(undefined)).toBe('no licence declared, and no entry names its version');
    expect(refusal('Custom License', { name: 'x', version: '1', license: 'LicenseRef-Custom', why: 'a test' })).toBe(
      "LicenseRef-Custom, read by hand, which isn't allowed",
    );
  });

  it('reads every entry by hand as an allowed licence', () => {
    for (const entry of READ_BY_HAND) expect(allowedLicense(entry.license), entry.name).toBe(true);
  });
});
