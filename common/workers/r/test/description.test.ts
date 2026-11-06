// A DESCRIPTION read without R: the packages its Depends and Imports require, with their
// versions, and R's versions compared as package_version compares them.
import { describe, expect, it } from 'vitest';
import { compareRVersions, declaredRequirements, meetsRVersion, readDescription, rVersionText } from '../src/description.ts';

describe("a DESCRIPTION's requirements", () => {
  it('names each package of Depends and Imports once, with the version it first requires, and R', () => {
    const description = readDescription(
      'Package: demo\nVersion: 1.0\nDepends: R (>= 4.4), stats\nImports: survival (>= 3.0),\n  MASS (== 7.3-66), nlme, stats (>= 9)\n',
    );
    expect(declaredRequirements(description)).toEqual([
      { name: 'R', version: { operator: '>=', version: '4.4' } },
      { name: 'stats' },
      { name: 'survival', version: { operator: '>=', version: '3.0' } },
      { name: 'MASS', version: { operator: '==', version: '7.3-66' } },
      { name: 'nlme' },
    ]);
    expect(declaredRequirements({})).toEqual([]);
  });

  it("takes a version R wouldn't read as any version, and refuses a name R wouldn't take", () => {
    expect(declaredRequirements({ Imports: 'zoo (>= one), xts (~ 1.0), MASS()' })).toEqual([{ name: 'zoo' }, { name: 'xts' }, { name: 'MASS' }]);
    expect(() => declaredRequirements({ Imports: 'survival MASS' })).toThrow("survival MASS isn't an R package's name");
    expect(() => declaredRequirements({ Imports: '2bad (>= 1.0)' })).toThrow("2bad isn't an R package's name");
  });

  it("compares versions number by number, at . and -, where one that ends first is the older", () => {
    expect(compareRVersions('3.8-12', '3.8.2')).toBe(1);
    expect(compareRVersions('3.8-12', '3.8.12')).toBe(0);
    expect(compareRVersions('4.6', '4.6.0')).toBe(-1);
    expect(compareRVersions('0.23-1', '0.9')).toBe(1);
    expect(() => compareRVersions('1.0a', '1.0')).toThrow("1.0a isn't an R version");
  });

  it('says whether a version meets each comparison', () => {
    const meets = (version: string, requirement: string): boolean => {
      const [operator, required] = requirement.split(' ') as [never, string];
      return meetsRVersion(version, { operator, version: required });
    };
    expect([meets('3.8-12', '>= 3.0'), meets('3.8-12', '> 3.8-12'), meets('3.8-12', '<= 3.8-12'), meets('3.8-12', '< 3.9')]).toEqual([true, false, true, true]);
    expect([meets('7.3-66', '== 7.3-66'), meets('7.3-66', '!= 7.3-66'), meets('4.6.0', '>= 4.7')]).toEqual([true, false, false]);
    expect(rVersionText({ operator: '>=', version: '3.0' })).toBe('>= 3.0');
  });
});
