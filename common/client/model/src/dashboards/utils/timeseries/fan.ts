import { t } from '../../../core/i18n/locale.ts';
import { RenderingError } from '../../types/RenderingError.ts';
import type { TimeSeriesIdColMapping } from './settings.ts';
import type { ValueByFieldByTimestampBySymbol } from './symbols.ts';
import { inTimeOrder } from './table.ts';

/** A Fan Chart's series: a symbol's main line, with its points, or a band, with its ranges. */
type FanChartSeries = {
  name: string;
  data: (number | string)[][];
  type?: string;
  zIndex?: number;
  lineWidth?: number;
};

/**
 * A Fan Chart's series: for each symbol, its main line, of the fields the `main` setting matches,
 * and a band for each field the `up` setting matches, from its value to the value of its field
 * with `up` replaced by `down`. With one symbol, a band is named by its field's suffix, such as
 * "1σ"; with several, by the symbol too, such as "MSFT 1σ". The error names a setting that matches
 * no field, or an up field with no down field.
 */
export function valueByFieldByTimestampBySymbolToMultipleSeriesData(
  valueByFieldByTimestampBySymbol: ValueByFieldByTimestampBySymbol,
  idColMapping: TimeSeriesIdColMapping
): FanChartSeries[] {
  const mainRE = new RegExp(idColMapping.main as string);
  const upRE = new RegExp(idColMapping.up as string);
  const downRE = new RegExp(idColMapping.down as string);

  // Whether some field matched each setting
  let sawMain = false;
  let sawUp = false;
  let sawDown = false;

  const data: FanChartSeries[] = [];
  // Each symbol's bands are its own, after its main line
  const symbols = Object.keys(valueByFieldByTimestampBySymbol);
  const bands = new Map<string, FanChartSeries>();

  for (const [symbol, byTs] of Object.entries(valueByFieldByTimestampBySymbol)) {
    for (const [ts, fields] of inTimeOrder(byTs)) {
      for (const [field, val] of Object.entries(fields)) {
        if (mainRE.test(field)) {
          sawMain = true;
          let seriesObj = data.find((d) => d.name === symbol);
          if (!seriesObj) {
            seriesObj = { name: symbol, data: [], type: 'line', zIndex: 2, lineWidth: 4 };
            data.push(seriesObj);
          }
          seriesObj.data.push([ts, val]);
        } else if (upRE.test(field)) {
          sawUp = true;
          const downField = field.replace(idColMapping.up as string, idColMapping.down as string);
          if (!(downField in fields) || !downRE.test(downField)) {
            throw new RenderingError(
              t('Found the up field "{field}" but no matching down field "{down}".', {
                field,
                down: downField,
              })
            );
          }
          const downVal = fields[downField]!;
          sawDown = true;
          const sigmaName = field.replace(idColMapping.up as string, '') + 'σ';
          const bandKey = JSON.stringify([symbol, sigmaName]);
          let seriesObj = bands.get(bandKey);
          if (!seriesObj) {
            seriesObj = {
              name: symbols.length > 1 ? `${symbol} ${sigmaName}` : sigmaName,
              data: [],
            };
            bands.set(bandKey, seriesObj);
            data.push(seriesObj);
          }
          seriesObj.data.push([ts, val, downVal]);
        }
      }
    }
  }

  if (!sawMain) {
    throw new RenderingError(
      t('No fields matched the main series pattern "{pattern}".', {
        pattern: String(idColMapping.main),
      })
    );
  }
  if (!sawUp) {
    throw new RenderingError(
      t('No fields matched the upper bound pattern "{pattern}".', {
        pattern: String(idColMapping.up),
      })
    );
  }
  if (!sawDown) {
    throw new RenderingError(
      t('No fields matched the lower bound pattern "{pattern}".', {
        pattern: String(idColMapping.down),
      })
    );
  }

  return data;
}
