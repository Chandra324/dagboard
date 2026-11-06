import { t } from '@microquant/model/core/i18n/locale';
import { Text, Tooltip } from '@mantine/core';
import { displayRef } from '@microquant/contracts/names';

import { brickPlace } from '../utils/brick-signature.ts';
import { functionRef, type FunctionInfo } from '../utils/fn-utils.ts';

/**
 * Where a function comes from, beside it in the Logic Brick picker, in both editions: "Your bricks" for the user's own, as Search's list names them, and otherwise the namespace it shows under, as
 * "microquant · brickutils" for a built-in or "acme · shared" for an org's, with no underscore names.
 * A source's brick, in the single-user edition, shows its source's name, its namespace.
 * Its tooltip says what that is, as the bricks list's places do.
 */
export function FunctionInfoTooltipText({ fnInfo }: { fnInfo: FunctionInfo }) {
  const { origin } = displayRef(functionRef(fnInfo));
  const label =
    fnInfo.type === 'source'
      ? fnInfo.bucket
      : fnInfo.type === 'private' || origin === undefined
        ? t('Your bricks')
        : origin;
  return (
    <Tooltip label={brickPlace(fnInfo).about}>
      <Text c="dimmed" size="xs">
        {label}
      </Text>
    </Tooltip>
  );
}
