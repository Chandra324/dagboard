// A file's change as git shows it: unified diffs, their hunks and ranges as git writes
// them, and, for many random pairs of texts, a diff that turns one into the other.

import { describe, expect, it } from 'vitest';
import { unifiedDiff } from '../../src/bundles/diff.ts';

const text = (...lines: string[]) => lines.map((line) => `${line}\n`).join('');

// The text a diff's hunks make of `before`
function apply(before: string, diff: string): string {
  const old = before === '' ? [] : before.replace(/\n$/, '').split('\n');
  const out: string[] = [];
  let at = 0;
  for (const hunk of diff.split(/^(?=@@ )/m).slice(1)) {
    const [header, ...lines] = hunk.replace(/\n$/, '').split('\n');
    const start = Number(/^@@ -(\d+)/.exec(header!)![1]);
    const first = /^@@ -\d+,0 /.test(header!) ? start : start - 1;
    out.push(...old.slice(at, first));
    at = first;
    for (const line of lines) {
      if (line.startsWith('+')) {
        out.push(line.slice(1));
      } else {
        expect(old[at]).toBe(line.slice(1));
        if (line.startsWith(' ')) {
          out.push(old[at]!);
        }
        at++;
      }
    }
  }
  out.push(...old.slice(at));
  return out.length === 0 ? '' : text(...out);
}

describe('a unified diff', () => {
  it('shows a changed line with 3 lines of context, as git does', () => {
    const before = text('def handle(x):', '    """Doubles x."""', '    y = x', '    z = y', '    return 2 * z', '', '', 'def other():', '    pass');
    const after = before.replace('2 * z', '3 * z');
    expect(unifiedDiff('ada/double.py', before, after)).toBe([
      '--- a/ada/double.py',
      '+++ b/ada/double.py',
      '@@ -2,7 +2,7 @@',
      '     """Doubles x."""',
      '     y = x',
      '     z = y',
      '-    return 2 * z',
      '+    return 3 * z',
      ' ',
      ' ',
      ' def other():',
      '',
    ].join('\n'));
  });

  it('has a hunk per run of changes, joining runs whose context meets, and no count for one line', () => {
    const lines = Array.from({ length: 20 }, (_, i) => `line ${i + 1}`);
    const after = [...lines];
    after[0] = 'first';
    after[19] = 'last';
    const diff = unifiedDiff('f.txt', text(...lines), text(...after));
    expect(diff.match(/^@@ .*$/gm)).toEqual(['@@ -1,4 +1,4 @@', '@@ -17,4 +17,4 @@']);
    after[6] = 'seventh';
    expect(unifiedDiff('f.txt', text(...lines), text(...after)).match(/^@@ .*$/gm)).toEqual(['@@ -1,10 +1,10 @@', '@@ -17,4 +17,4 @@']);
    expect(unifiedDiff('f.txt', text('a'), text('b'))).toBe('--- a/f.txt\n+++ b/f.txt\n@@ -1 +1 @@\n-a\n+b\n');
  });

  it('adds or removes a whole file from /dev/null, and is empty when nothing changed', () => {
    expect(unifiedDiff('new.py', undefined, text('x = 1', 'y = 2'))).toBe('--- /dev/null\n+++ b/new.py\n@@ -0,0 +1,2 @@\n+x = 1\n+y = 2\n');
    expect(unifiedDiff('old.py', text('x = 1'), undefined)).toBe('--- a/old.py\n+++ /dev/null\n@@ -1 +0,0 @@\n-x = 1\n');
    expect(unifiedDiff('same.py', text('x'), text('x'))).toBe('');
  });

  it('inserts between lines it keeps, with the line before an empty range', () => {
    expect(unifiedDiff('f', text('a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'), text('a', 'b', 'c', 'd', 'X', 'e', 'f', 'g', 'h'))).toBe(
      '--- a/f\n+++ b/f\n@@ -2,6 +2,7 @@\n b\n c\n d\n+X\n e\n f\n g\n',
    );
    expect(unifiedDiff('f', text('a', 'b', 'c', 'd'), text('a', 'b', 'c', 'd', 'e'))).toBe('--- a/f\n+++ b/f\n@@ -2,3 +2,4 @@\n b\n c\n d\n+e\n');
  });

  it('turns any text into any other, with no more edits than it needs', () => {
    let seed = 7;
    const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const lines = (n: number) => Array.from({ length: n }, () => 'abcd'[Math.floor(random() * 4)]!);
    for (let i = 0; i < 300; i++) {
      const before = lines(Math.floor(random() * 12));
      const after = lines(Math.floor(random() * 12));
      const diff = unifiedDiff('f', text(...before), text(...after));
      expect(apply(text(...before), diff)).toBe(text(...after));
      // The edits are the lines neither keeps: as many as an LCS leaves
      const lcs = Array.from({ length: before.length + 1 }, () => new Array<number>(after.length + 1).fill(0));
      for (let x = before.length - 1; x >= 0; x--) {
        for (let y = after.length - 1; y >= 0; y--) {
          lcs[x]![y] = before[x] === after[y] ? lcs[x + 1]![y + 1]! + 1 : Math.max(lcs[x + 1]![y]!, lcs[x]![y + 1]!);
        }
      }
      const edits = diff.split('\n').filter((line) => /^[-+](?![-+]{2} )/.test(line)).length;
      expect(edits).toBe(before.length + after.length - 2 * lcs[0]![0]!);
    }
  });

  it('replaces the whole middle of files too different to search', () => {
    const before = Array.from({ length: 3000 }, (_, i) => `a${i}`);
    const after = Array.from({ length: 3000 }, (_, i) => `b${i}`);
    const diff = unifiedDiff('big', text(...before), text(...after));
    expect(apply(text(...before), diff)).toBe(text(...after));
    expect(diff.split('\n')[2]).toBe('@@ -1,3000 +1,3000 @@');
  });
});
