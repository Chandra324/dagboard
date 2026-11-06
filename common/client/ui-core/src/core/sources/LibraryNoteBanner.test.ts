// How the note says the library's versions, calendar and semver, and when it says the app
// has a new major version.
import { describe, expect, it } from 'vitest';

import { libraryVersionText, newMajorVersion } from './LibraryNoteBanner.tsx';

describe("the library's versions in the note", () => {
  it('are a calendar one as its year and month, a semver one as itself after a v, and any other as it is', () => {
    expect(libraryVersionText('2026.3.1')).toBe('2026.03');
    expect(libraryVersionText('2026.10.2')).toBe('2026.10.2');
    expect(libraryVersionText('1.0.0')).toBe('v1.0.0');
    expect(libraryVersionText('12.3.4')).toBe('v12.3.4');
    expect(libraryVersionText('0.1.0')).toBe('0.1.0');
  });

  it("are a new major version across a semver major, with the calendar ones as major 1", () => {
    expect(newMajorVersion('1.4.0', '2.0.0')).toBe(true);
    expect(newMajorVersion('2026.10.1', '2.0.0')).toBe(true);
    expect(newMajorVersion('1.0.0', '1.9.3')).toBe(false);
    expect(newMajorVersion('2026.10.1', '1.0.0')).toBe(false);
    expect(newMajorVersion('2026.3.1', '2026.10.1')).toBe(false);
    expect(newMajorVersion('0.1.0', '2.0.0')).toBe(false);
  });
});
