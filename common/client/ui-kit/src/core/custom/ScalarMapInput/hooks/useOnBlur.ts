import { useEffect, useRef } from 'react';
import { useFocusWithin } from '@mantine/hooks';

export function useOnBlur(callback: () => void, watch: unknown[] = []) {
  const { ref, focused } = useFocusWithin();
  const hasBeenFocused = useRef(false);

  useEffect(() => {
    if (focused && !hasBeenFocused.current) {
      // user just focused in
      hasBeenFocused.current = true;
    } else if (!focused && hasBeenFocused.current) {
      // user just blurred out after having focused
      hasBeenFocused.current = false;
      callback();
    }
  }, [focused, callback, ...watch]);

  return ref;
}
