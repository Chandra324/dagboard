import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { isEqual } from 'lodash-es';

/**
 * This hook is equivalent to useState except if the value used to initialize state has changed;
 * then the state will be updated to the new value.
 *
 * note: this is more efficient than useState(init) + useEffect(() => setState(init), [init]) because it does a deep compare which
 * prevents unnecessary renders.
 */
export default function useSynchronizedState<T>(
  value: T
): [T, Dispatch<SetStateAction<T>>] {
  const [state, setState] = useState<T>(value);

  useEffect(() => {
    if (!isEqual(value, state)) {
      setState(value);
    }
  }, [value]);

  return [state, setState];
}
