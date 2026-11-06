// The pseudo-locale, en-XA: English text with its letters accented, which `t` also makes
// about 35% longer and puts in brackets. Text that shows unaccented wasn't wrapped in `t`, and
// text cut off or overflowing won't fit a longer language. Dev and test builds load it, and only
// when it's chosen.

const ACCENTED: Readonly<Record<string, string>> = Object.fromEntries(
  [...'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((letter, i) => [
    letter,
    [...'áƀçđéƒĝĥíĵķĺɱñóƥʠŕšţúṽŵẋýžÁƁÇĐÉƑĜĤÍĴĶĹṀÑÓƤɊŔŠŢÚṼŴẊÝŽ'][i]!,
  ])
);

/** `text` with its letters accented. */
export function pseudoLocalize(text: string): string {
  return text.replace(/[a-z]/gi, (letter) => ACCENTED[letter] ?? letter);
}
