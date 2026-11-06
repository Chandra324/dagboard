import type {
  ContainerType,
  ConvertToType,
  ScalarType,
} from '../../dashboards/types/LatestWidgetConfig.ts';

export function generateDefault<T extends ScalarType, C extends ContainerType>(
  type: T,
  container: C
): ConvertToType<T, C> {
  switch (container) {
    case 'scalar':
      switch (type) {
        case 'html':
        case 'markdown':
        case 'str':
        case 'color':
        case 'css':
        case 'segmentedControl':
        case 'autocomplete':
          return '' as ConvertToType<T, C>;
        case 'json':
          return '{}' as ConvertToType<T, C>;
        case 'bytes': {
          return {
            typeRef: '',
            value: '',
          } as ConvertToType<T, C>;
        }
        case 'select':
        case 'groupedSelect':
        case 'nonInput':
        case 'datetime':
        case 'date':
          return null as ConvertToType<T, C>;
        case 'bool':
        case 'checkbox':
          return false as ConvertToType<T, C>;
        case 'int':
          return 0 as ConvertToType<T, C>;
        case 'float':
          return NaN as ConvertToType<T, C>;
        case 'floatSlider':
        case 'intSlider':
          return undefined as unknown as ConvertToType<T, C>;
        case 'checkboxGroup':
        case 'unknown': {
          console.error('Unknown data type', { type, container });
        }
      }
      break;
    case 'array':
      return [] as unknown as ConvertToType<T, C>;
    case 'series': {
      return [
        { name: 'timestamp', type: 'date', isIndex: true, values: [] },
        { name: 'id', type: 'str', isIndex: true, values: [] },
        { name: '', type, isIndex: false, values: [] },
      ] as unknown as ConvertToType<T, C>;
    }
    case 'dataframe':
      return [
        {
          name: 'id',
          type: 'str',
          isIndex: true,
          values: [],
        },
        { name: 'value', type: 'float', isIndex: false, values: [] },
      ] as unknown as ConvertToType<T, C>;
    case 'multimap':
    case 'scalarmap':
      return [
        ['', generateDefault(type, 'scalar')],
      ] as unknown as ConvertToType<T, C>;
  }

  return null as ConvertToType<T, C>;
}

/**
 * It's often the case we want to default series to time-series, so we use this function.
 * otherwise we use the generateDefault function.
 */
export function generateMQSpecificDefaults<
  T extends ScalarType,
  C extends ContainerType,
>(type: T, container: C): ConvertToType<T, C> {
  if (container === 'series') {
    return [
      { name: 'timestamp', type: 'date', isIndex: true, values: [] },
      { name: 'id', type: 'str', isIndex: true, values: [] },
      { name: '', type: 'float', isIndex: false, values: [] },
    ] as unknown as ConvertToType<T, C>;
  }

  return generateDefault(type, container);
}
