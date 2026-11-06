import { describe, expect, it } from 'vitest';

import { filterMatches } from './FunctionSelectorCard.tsx';

describe("the Bricks card's filter", () => {
  const label = 'microquant/brickutils/txt.uppercase';

  it('finds a brick whatever the case of the text typed', () => {
    expect(filterMatches(label, 'uppercase')).toBe(true);
    expect(filterMatches(label, 'Uppercase')).toBe(true);
    expect(filterMatches(label, 'UPPER')).toBe(true);
  });

  it('ignores the spaces around the text, such as the one a phone adds after a word', () => {
    expect(filterMatches(label, 'uppercase ')).toBe(true);
    expect(filterMatches(label, '  txt.upper')).toBe(true);
    expect(filterMatches(label, '   ')).toBe(true);
  });

  it("leaves out a brick whose label hasn't the text", () => {
    expect(filterMatches(label, 'lowercase')).toBe(false);
  });
});
