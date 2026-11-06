// @vitest-environment jsdom
// The Dagboards page's list state, stored under dashboard-filter: the favorites picked under a key
// no tag can have, from a state stored before it too.
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';

import { FAVORITE_TAG } from '../utils/DBMD-list-processing-utils.ts';
import {
  useDBMDListProcessingStore,
  type DBMDProcessingStoreState,
} from './useDBMDListProcessingStore.ts';

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

let state: DBMDProcessingStoreState | undefined;
let update: ((val: Partial<DBMDProcessingStoreState>) => void) | undefined;

function Reader() {
  [state, update] = useDBMDListProcessingStore();
  return null;
}

let unmount: (() => void) | undefined;

/** Renders the store over `stored`, as dashboard-filter holds it. */
async function render(stored?: object) {
  if (stored !== undefined) {
    localStorage.setItem('dashboard-filter', JSON.stringify(stored));
  }
  const root = createRoot(document.createElement('div'));
  await act(async () => root.render(<Reader />));
  unmount = () => act(() => root.unmount());
}

const storedNow = () =>
  JSON.parse(localStorage.getItem('dashboard-filter') ?? 'null');

afterEach(() => {
  unmount?.();
  unmount = undefined;
  state = undefined;
  localStorage.clear();
});

// A state stored before the favorites had their own key
const OLD = {
  selectedTags: ['favorite', 'fx'],
  tagMatch: 'any',
  sortBy: ['favorite', 'name'],
  sortDir: 'asc',
  groupBy: ['bucket'],
};

describe('the favorites picked', () => {
  it('are the favorites where a state stored before their key has favorite', async () => {
    await render(OLD);

    expect(state!.selectedTags).toEqual([FAVORITE_TAG, 'fx']);
  });

  it('stay the favorites once the state is stored again, which a tag favorite picked then is not', async () => {
    await render(OLD);

    act(() => update!({ sortDir: 'desc' }));
    expect(storedNow().selectedTags).toEqual([FAVORITE_TAG, 'fx']);
    act(() => update!({ selectedTags: [FAVORITE_TAG, 'favorite'] }));

    expect(state!.selectedTags).toEqual([FAVORITE_TAG, 'favorite']);
    expect(storedNow().selectedTags).toEqual([FAVORITE_TAG, 'favorite']);
  });

  it("keep a dagboard's own tag favorite picked as that tag", async () => {
    await render();

    act(() => update!({ selectedTags: ['favorite'] }));

    expect(state!.selectedTags).toEqual(['favorite']);
    expect(storedNow().selectedTags).toEqual(['favorite']);
  });
});
