// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it } from 'vitest';

import { useStableBoxes } from './stable-boxes.ts';

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

type Box = { id: string; data: { state: string } };

it("keeps each box that didn't change, so that only the changed node's box renders again", () => {
  let shown: Box[] = [];
  function Graph({ boxes }: { boxes: Box[] }) {
    shown = useStableBoxes(boxes);
    return null;
  }
  const root = createRoot(document.createElement('div'));
  const build = (states: string[]) =>
    states.map((state, i) => ({ id: String(i), data: { state } }));
  act(() => root.render(<Graph boxes={build(['done', 'running', 'queued'])} />));
  const first = shown;
  // Built anew, as a graph does on each brick's results, with node 1 done
  act(() => root.render(<Graph boxes={build(['done', 'done', 'queued'])} />));
  expect(shown[0]).toBe(first[0]);
  expect(shown[1]).not.toBe(first[1]);
  expect(shown[1]!.data.state).toBe('done');
  expect(shown[2]).toBe(first[2]);
  // A node that's gone, and one that's new
  act(() => root.render(<Graph boxes={build(['done'])} />));
  expect(shown).toEqual([first[0]]);
  expect(shown[0]).toBe(first[0]);
  act(() => root.unmount());
});
