import { t, tText } from '../../../core/i18n/locale.ts';
import { RenderingError } from '../../types/RenderingError.ts';

/**
 * How a Stock or Fan Chart reads a timeseries' ids: `groupRegExp` splits an id into its symbol
 * and field, with the named groups `symbol` and `field`, and each other setting names a field,
 * such as `open` or `main`.
 */
export type TimeSeriesIdColMapping = {
  groupRegExp: string;
  additionalLines?: string[];
} & Record<string, string | string[]>;

/** An id's symbol before its last dot and its field after it, such as "AAPL" and "close". */
export const DEFAULT_TIMESERIES_ID_COL_REGEXP = '^(?<symbol>.*)\\.(?<field>.*)$';

/**
 * A chart's setting compiled as a regular expression, or a `RenderingError` that names the setting,
 * so the card says why it can't draw, for a dagboard saved with one that isn't valid.
 * @param source the setting's value
 * @param setting the setting's name, such as "Id Regex"
 */
export function settingRegExp(source: string, setting: string): RegExp {
  try {
    return new RegExp(source);
  } catch (error) {
    throw new RenderingError(
      t("The {setting} setting isn't a valid regular expression: {reason}", {
        setting: tText(setting),
        reason: (error as Error).message,
      })
    );
  }
}

/**
 * An id's symbol and field, as the groups `symbol` and `field` of its match of `groupRegExp`, or a
 * `RenderingError` when it has no such match.
 * @param setting the name of the setting `groupRegExp` comes from, for its error
 */
export function symbolAndField(
  id: string,
  groupRegExp: string,
  setting = 'ID Column Regexp'
): { symbol: string; field: string } {
  const { symbol, field } = id.match(settingRegExp(groupRegExp, setting))?.groups ?? {};
  if (symbol === undefined || field === undefined) {
    throw new RenderingError(
      t('The series id "{id}" is not in the expected format: {pattern}', {
        id,
        pattern: groupRegExp,
      })
    );
  }
  return { symbol, field };
}
