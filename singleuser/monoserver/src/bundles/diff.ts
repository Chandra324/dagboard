// A file's change as git shows it: a unified diff of its lines, with 3 lines of context,
// from the shortest edit script between them (Myers, "An O(ND) difference algorithm", 1986), for
// the review of an update. Past MAX_EDITS, the diff replaces the whole middle of the file, which
// is still a correct diff, only a longer one.

// The most edits the search looks for: it takes about MAX_EDITS² steps and memory
const MAX_EDITS = 1000;

type Op = { kind: ' ' | '-' | '+'; line: string };

/**
 * The unified diff from `before` to `after`, the versions of the file at `path`, undefined where
 * it isn't there: the `---` and `+++` lines, and a hunk per run of changes, or nothing when their
 * lines are the same.
 */
export function unifiedDiff(path: string, before: string | undefined, after: string | undefined, context = 3): string {
  const ops = editScript(lines(before), lines(after));
  const hunks: [number, number][] = [];
  ops.forEach(({ kind }, i) => {
    if (kind === ' ') {
      return;
    }
    const from = Math.max(0, i - context);
    const to = Math.min(ops.length, i + context + 1);
    const last = hunks[hunks.length - 1];
    if (last !== undefined && from <= last[1]) {
      last[1] = to;
    } else {
      hunks.push([from, to]);
    }
  });
  if (hunks.length === 0) {
    return '';
  }
  // How many lines of each version come before each op
  const atBefore = [0];
  const atAfter = [0];
  for (const { kind } of ops) {
    atBefore.push(atBefore[atBefore.length - 1]! + (kind === '+' ? 0 : 1));
    atAfter.push(atAfter[atAfter.length - 1]! + (kind === '-' ? 0 : 1));
  }
  const out = [`--- ${before === undefined ? '/dev/null' : `a/${path}`}`, `+++ ${after === undefined ? '/dev/null' : `b/${path}`}`];
  for (const [from, to] of hunks) {
    out.push(`@@ -${range(atBefore[from]!, atBefore[to]! - atBefore[from]!)} +${range(atAfter[from]!, atAfter[to]! - atAfter[from]!)} @@`);
    out.push(...ops.slice(from, to).map(({ kind, line }) => `${kind}${line}`));
  }
  return `${out.join('\n')}\n`;
}

// A hunk's lines of one version, as git writes them: the first line and the count, or the line
// before for none, and no count for one
const range = (before: number, count: number): string => (count === 1 ? `${before + 1}` : `${count === 0 ? before : before + 1},${count}`);

// A text's lines, without the last one's newline
function lines(text: string | undefined): string[] {
  if (text === undefined || text === '') {
    return [];
  }
  const all = text.split('\n');
  if (all[all.length - 1] === '') {
    all.pop();
  }
  return all;
}

// The ops that turn a into b, with the lines they share at either end kept apart from the search
function editScript(a: string[], b: string[]): Op[] {
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) {
    start++;
  }
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--;
    endB--;
  }
  return [
    ...a.slice(0, start).map((line): Op => ({ kind: ' ', line })),
    ...middle(a.slice(start, endA), b.slice(start, endB)),
    ...a.slice(endA).map((line): Op => ({ kind: ' ', line })),
  ];
}

// The shortest edit script from a to b, which share neither their first nor their last line
function middle(a: string[], b: string[]): Op[] {
  const n = a.length;
  const m = b.length;
  const replaced = (): Op[] => [...a.map((line): Op => ({ kind: '-', line })), ...b.map((line): Op => ({ kind: '+', line }))];
  if (n === 0 || m === 0) {
    return replaced();
  }
  // v[k] is the furthest x on diagonal k = x - y; trace[d] keeps v, for k from -d-1 to d+1, as step d found it
  const max = Math.min(n + m, MAX_EDITS);
  const v = new Int32Array(2 * max + 3);
  const at = (k: number) => k + max + 1;
  const trace: Int32Array[] = [];
  for (let d = 0; d <= max; d++) {
    trace.push(v.slice(at(-d - 1), at(d + 1) + 1));
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && v[at(k - 1)]! < v[at(k + 1)]!) ? v[at(k + 1)]! : v[at(k - 1)]! + 1;
      let y = x - k;
      while (x < n && y < m && a[x] === b[y]) {
        x++;
        y++;
      }
      v[at(k)] = x;
      if (x >= n && y >= m) {
        return backtrack(trace, a, b);
      }
    }
  }
  return replaced();
}

// The ops of the path the search found, from its end back to its start
function backtrack(trace: Int32Array[], a: string[], b: string[]): Op[] {
  const ops: Op[] = [];
  let x = a.length;
  let y = b.length;
  for (let d = trace.length - 1; d >= 0; d--) {
    const v = trace[d]!;
    const get = (k: number) => v[k + d + 1]!;
    const k = x - y;
    const previous = k === -d || (k !== d && get(k - 1) < get(k + 1)) ? k + 1 : k - 1;
    const previousX = get(previous);
    const previousY = previousX - previous;
    while (x > previousX && y > previousY) {
      ops.push({ kind: ' ', line: a[--x]! });
      y--;
    }
    if (d > 0) {
      ops.push(x === previousX ? { kind: '+', line: b[--y]! } : { kind: '-', line: a[--x]! });
    }
  }
  return ops.reverse();
}
