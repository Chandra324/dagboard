import { useRef, type RefObject } from 'react';

/**
 * A ref that holds `value` as of the latest render. The graph view's listeners and handlers read
 * their props through one, so they can be set once and stay the same, and still see the latest.
 */
export function useLatest<T>(value: T): RefObject<T> {
  const latest = useRef(value);
  latest.current = value;
  return latest;
}
