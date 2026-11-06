import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { NARROW } from './drawer-store.ts';

/** Whether a `(max-width: …em)` or `(min-width: …em)` query holds in a window `px` wide, at 16 px an em */
function holds(query: string, px: number): boolean {
  const [, side, ems] = /^\((max|min)-width: ([\d.]+)em\)$/.exec(query)!;
  return side == 'max' ? px <= Number(ems) * 16 : px >= Number(ems) * 16;
}

// Mantine's AppShell docks its navbar from its `sm` breakpoint, 48em, the shell's breakpoint
const DOCKED = '(min-width: 48em)';

describe("the drawers' phone screen", () => {
  it('ends where the AppShell docks, so no width is both, as a 768 px tablet upright', () => {
    expect(holds(NARROW, 767)).toBe(true);
    expect(holds(DOCKED, 767)).toBe(false);
    expect(holds(NARROW, 768)).toBe(false);
    expect(holds(DOCKED, 768)).toBe(true);
  });

  it("is the sheet's, in its CSS", () => {
    const css = readFileSync(
      fileURLToPath(new URL('./side-drawer.module.css', import.meta.url)),
      'utf8'
    );
    expect(css).toContain(`@media ${NARROW} {`);
  });
});
