import { describe, expect, test } from 'vitest';

import { tidyTags } from './tags.ts';

describe('tidyTags', () => {
  test('trims each tag, so that a tag typed with spaces is the same tag', () => {
    expect(tidyTags(['finance ', 'finance', ' finance'])).toEqual(['finance']);
  });

  test('drops the blank tags', () => {
    expect(tidyTags(['', '  ', 'sample'])).toEqual(['sample']);
  });

  test('keeps the order first seen, and the letter case', () => {
    expect(tidyTags([' Finance', 'sample', 'finance'])).toEqual(['Finance', 'sample', 'finance']);
  });
});
