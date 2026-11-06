import type { NamedVariable } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import { describe, expect, it } from 'vitest';

import { encodeInputs, runsOnSave, type LastRun } from './last-run.ts';

const CODE = 'def handle(n: int) -> int:\n    return n * 2\n';
const EDITED = 'def handle(n: int) -> int:\n    return n * 3\n';

const input = (fixtureValue?: number) =>
  ({
    name: 'n',
    type: 'int',
    container: 'scalar',
    ...(fixtureValue !== undefined && { fixtureValue }),
  }) as NamedVariable;

// The last run, as the editor notes it once a run of `code` with `values` comes back
const ran = (code: string, values: NamedVariable[]): LastRun => ({
  code,
  valueMap: encodeInputs(values),
});

const saving = (
  lastRun: LastRun | null,
  { code = CODE, values = [input(2)], isNew = false, runDisabled = false } = {}
) => runsOnSave({ lastRun, code, values, isNew, runDisabled });

describe('runsOnSave', () => {
  it('runs code that was never run', () => {
    expect(saving(null)).toBe(true);
  });

  it('runs the code saved after an edit, and not again once that run came back', () => {
    const before = ran(CODE, [input(2)]);
    expect(saving(before, { code: EDITED })).toBe(true);

    const after = ran(EDITED, [input(2)]);
    expect(saving(after, { code: EDITED })).toBe(false);
  });

  it("doesn't run code that Run already ran with these inputs", () => {
    expect(saving(ran(CODE, [input(2)]))).toBe(false);
  });

  it('runs when the last run was a preview of other code', () => {
    expect(saving(ran(EDITED, [input(2)]))).toBe(true);
  });

  it('runs when the inputs changed since the last run', () => {
    expect(saving(ran(CODE, [input(2)]), { values: [input(5)] })).toBe(true);
    expect(saving(ran(CODE, [input(2)]), { values: [] })).toBe(true);
  });

  it('reads code alike whatever its line endings', () => {
    expect(
      saving(ran(CODE.replaceAll('\n', '\r\n'), [input(2)]), { code: CODE })
    ).toBe(false);
  });

  it("doesn't run a new brick, which is navigated to, nor while Run is disabled", () => {
    expect(saving(null, { isNew: true })).toBe(false);
    expect(saving(null, { runDisabled: true })).toBe(false);
  });
});
