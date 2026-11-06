import type {
  ScalarMap,
  ScalarMapValueType,
} from '@microquant/model/dashboards/types/LatestWidgetConfig';

export function scalarMapToMap(scalarMap: ScalarMap) {
  return scalarMap.reduce((m: Record<string, ScalarMapValueType>, [k, v]) => {
    m[k] = v;
    return m;
  }, {});
}
