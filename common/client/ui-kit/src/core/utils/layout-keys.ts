import type { HotkeyItem, HotkeyItemOptions } from '@mantine/hooks';

/** Whether a key types a Latin letter, which a shortcut's letter is matched against as it is. */
const typesLatinLetter = (key: string): boolean => /^[a-z]$/i.test(key);

/**
 * The letter a shortcut reads from a key, as the browser's own shortcuts do: the Latin letter it
 * types, else, on a layout whose letters aren't Latin, such as Russian, Greek or Hebrew, the letter
 * of its place on a US keyboard. So Ctrl + S is S on the Russian layout, where that key types ы,
 * and a key on AZERTY or Dvorak keeps the letter it types.
 */
export function shortcutLetter(event: { key: string; code: string }): string | undefined {
  if (typesLatinLetter(event.key)) return event.key.toLowerCase();
  const place = /^Key([A-Z])$/.exec(event.code);
  return place ? place[1]!.toLowerCase() : undefined;
}

/**
 * A letter's hotkey for Mantine's useHotkeys or getHotkeyHandler, on any layout: Mantine matches a
 * key by what it types, so the same hotkey is matched by the key's place too, for a key that
 * types no Latin letter, as `shortcutLetter` reads it. On a Latin layout the second never acts,
 * nor keeps the browser from the key it matches by place, such as Dvorak's O on S's place.
 */
export function onAnyLayout(
  hotkey: string,
  handler: (event: KeyboardEvent) => void,
  options: HotkeyItemOptions = {}
): HotkeyItem[] {
  const { preventDefault = true } = options;
  return [
    [hotkey, handler, options],
    [
      hotkey,
      (event: KeyboardEvent) => {
        if (typesLatinLetter(event.key)) return;
        if (preventDefault) event.preventDefault();
        handler(event);
      },
      { ...options, preventDefault: false, usePhysicalKeys: true },
    ],
  ];
}
