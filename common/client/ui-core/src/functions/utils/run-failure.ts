import { t } from '@microquant/model/core/i18n/locale';
import { statusOfRejection } from '@microquant/api-core';

/**
 * The Console's line for a run that the runtime failed rather than the brick's code: with the
 * runtime's reason when it gives one, such as an output it can't send or a worker that stopped.
 * 
 */
export async function runFailedMessage(
  rejection: unknown,
  ms: number
): Promise<string> {
  const status = await statusOfRejection(rejection);
  const reason =
    status?.message || (rejection instanceof Error ? rejection.message : '');
  return reason
    ? t('Code execution failed ({ms}ms): {reason}', { ms, reason })
    : t('Code execution failed ({ms}ms).', { ms });
}

/**
 * The line of the brick's code that a failed run's error names, from its `error_on_line` detail,
 * which the Console's stack trace goes to on a click. The bridges answer 0 when no line of the
 * brick's code ran, as for a missing input: that, and anything that isn't a line number, is none.
 */
export function errorLine(detail: string | undefined): number | undefined {
  if (detail === undefined || !/^\d+$/.test(detail.trim())) return undefined;
  const line = Number(detail);
  return line > 0 ? line : undefined;
}
