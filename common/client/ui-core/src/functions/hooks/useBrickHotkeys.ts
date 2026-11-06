import { useEffect, useMemo, useRef } from 'react';
import { getHotkeyHandler, type HotkeyItem } from '@mantine/hooks';
import { onAnyLayout } from '@microquant/ui-kit/core/utils/layout-keys.ts';

// The brick editor's keys, which only the shortcuts dialog shows
const HOTKEYS = {
  save: { key: 'mod + S' },
  run: { key: 'mod + R' },
} as const;

type BrickKey = keyof typeof HOTKEYS;

/**
 * The brick page's Save and Run keys, which do what `actions` does now. Each edit has the code
 * checked, and Save and Run wait for the check, Run for the reading of its inputs too, while
 * `waits` says so. A key pressed meanwhile, as right after typing, acts once they're done, as
 * they then allow, rather than being lost.
 */
export function useBrickHotkeys(
  actions: Record<BrickKey, () => void>,
  waits: (key: BrickKey) => boolean
) {
  // What the keys do now, which a key pressed while they wait reads as it acts
  const keyActions = useRef(actions);
  keyActions.current = actions;

  const waitingKey = useRef<BrickKey | null>(null);
  const keyWaitsRef = useRef(waits);
  keyWaitsRef.current = waits;
  useEffect(() => {
    const key = waitingKey.current;
    if (key === null || waits(key)) return;
    waitingKey.current = null;
    keyActions.current[key]();
  });

  const hotkeys: HotkeyItem[] = useMemo(() => {
    const press = (key: BrickKey) => {
      if (keyWaitsRef.current(key)) {
        waitingKey.current = key;
        return;
      }
      keyActions.current[key]();
    };
    // On any layout, as a Russian or Greek one, whose keys type no Latin letter
    return [
      ...onAnyLayout(HOTKEYS.save.key, () => press('save'), { preventDefault: true }),
      ...onAnyLayout(HOTKEYS.run.key, () => press('run'), { preventDefault: true }),
    ];
  }, []);

  useEffect(() => {
    const hotKeyHandler = getHotkeyHandler(hotkeys);

    document.body.addEventListener('keydown', hotKeyHandler);

    return () => document.body.removeEventListener('keydown', hotKeyHandler);
  }, [hotkeys]);
}
