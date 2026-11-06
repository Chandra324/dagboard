import { t } from '@microquant/model/core/i18n/locale';
import { FN_SETTING_REFRESH_NAME } from '@microquant/model/core/utils/constants';
import type { NamedVariable } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import { refreshIntervalError } from '@microquant/model/dashboards/utils/refresh-interval';
import { variableError } from '@microquant/model/dashboards/utils/variable-error';

/** A Logic Brick's settings, their labels in the app's language as the editor shows them */
export function functionSettingsConfig(): NamedVariable[] {
  return [
    {
      type: 'int',
      container: 'scalar',
      name: FN_SETTING_REFRESH_NAME,
      label: t('Refresh interval (seconds), 0 for no refresh'),
    },
  ];
}

/**
 * What's wrong with a Logic Brick's setting: its refresh interval is at most 24 days, which
 * setInterval can wait and its int32 refresh_milliseconds holds.
 */
export function functionSettingError(
  setting: NamedVariable,
  value: unknown
): string | undefined {
  return (
    (setting.name === FN_SETTING_REFRESH_NAME
      ? refreshIntervalError(value)
      : undefined) ?? variableError(setting, value)
  );
}
