// A brick's code beside another's, line by line, as Replace brick…'s View changes shows them:
// each line of either, marked `-` where only the old brick has it, `+` where only the new
// one does, and with two spaces where both do.

/** Code longer than this, in lines, isn't compared, as the comparison grows with both lengths' product. */
export const MAX_DIFF_LINES = 2000;

/**
 * The lines of `before` and `after`, each prefixed by `- `, `+ ` or two spaces, along their longest
 * common subsequence of lines. Undefined where either has more than MAX_DIFF_LINES lines.
 */
export function lineDiff(before: string, after: string): string | undefined {
  const a = before.split(/\r?\n/);
  const b = after.split(/\r?\n/);
  if (a.length > MAX_DIFF_LINES || b.length > MAX_DIFF_LINES) return undefined;
  // common[i][j]: the length of the longest common subsequence of a[i..] and b[j..]
  const common = Array.from({ length: a.length + 1 }, () =>
    new Array<number>(b.length + 1).fill(0)
  );
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      common[i]![j] =
        a[i] === b[j]
          ? common[i + 1]![j + 1]! + 1
          : Math.max(common[i + 1]![j]!, common[i]![j + 1]!);
    }
  }
  const lines: string[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i] === b[j]) {
      lines.push(`  ${a[i]}`);
      i++;
      j++;
    } else if (
      i < a.length &&
      (j === b.length || common[i + 1]![j]! >= common[i]![j + 1]!)
    ) {
      lines.push(`- ${a[i]}`);
      i++;
    } else {
      lines.push(`+ ${b[j]}`);
      j++;
    }
  }
  return lines.join('\n');
}
