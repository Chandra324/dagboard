// The two bricks' code that View changes compares, line by line, read only once it's shown.
import { useQuery } from '@tanstack/react-query';

import { useBackend } from '../../../../../core/backend/BackendProvider.tsx';
import { useScope } from '../../../../../core/tenant/TenantProvider.tsx';
import { functionInfoQueryOptions } from '../../../../../functions/hooks/useFunctionInfo.ts';
import { lineDiff } from '../line-diff.ts';
import { sharedByOf } from '../replace-options.ts';

/** What View changes shows. */
export type CodeDiff =
  | { kind: 'loading' }
  | { kind: 'diff'; diff: string }
  /** Both bricks have code, but too much of it to compare. */
  | { kind: 'too-long' }
  /** `brick` is one another org, `org`, shares with the user, which comes with no code. */
  | { kind: 'shared'; org: string; brick: string }
  /** One of the bricks' code can't be read. */
  | { kind: 'unavailable' };

/** The diff from the brick `from`'s code to `to`'s, once `shown`. */
export function useCodeDiff(from: string, to: string, shown: boolean): CodeDiff {
  const scope = useScope();
  const { functionCatalog, sharedBricks } = useBackend();
  // A brick another org shares with the user comes with no code
  const shared =
    sharedBricks === undefined
      ? undefined
      : [from, to].find((id) => sharedByOf(id, scope) !== undefined);
  const before = useQuery({
    ...functionInfoQueryOptions(functionCatalog, from),
    enabled: shown,
  });
  const after = useQuery({
    ...functionInfoQueryOptions(functionCatalog, to),
    enabled: shown,
  });
  if (before.isLoading || after.isLoading) return { kind: 'loading' };
  if (before.data?.code && after.data?.code) {
    const diff = lineDiff(before.data.code, after.data.code);
    return diff === undefined ? { kind: 'too-long' } : { kind: 'diff', diff };
  }
  if (shared !== undefined) {
    return { kind: 'shared', org: sharedByOf(shared, scope)!, brick: shared };
  }
  return { kind: 'unavailable' };
}
