import type { SubdagboardSelectorJson } from '@microquant/contracts/shared/dagboard';

/**
 * The dagboard's subdagboard selectors with the positions the form picked: each selector keeps its
 * place, a node the form doesn't list keeps its selector as it was, since the page finds a
 * subdagboard from a node's results whatever its brick declares, and a node left at None that had
 * no selector gets none, so a Save that changes nothing leaves them as they were.
 */
export function withPositions(
  selectors: SubdagboardSelectorJson[],
  picked: SubdagboardSelectorJson[]
): SubdagboardSelectorJson[] {
  const positions = new Map(
    picked.map(({ id, subdagboardPosition }) => [id, subdagboardPosition])
  );
  const kept = selectors.map((selector) =>
    positions.has(selector.id)
      ? { ...selector, subdagboardPosition: positions.get(selector.id) }
      : selector
  );
  const added = picked.filter(
    ({ id, subdagboardPosition }) =>
      subdagboardPosition !== 'SUBDAGBOARD_NONE' &&
      !selectors.some((selector) => selector.id === id)
  );
  return [...kept, ...added];
}
