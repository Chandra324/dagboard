import { generateDefault } from '../../../utils/default-data-util.ts';
import type {
  ScalarMap,
  ScalarMapValueType,
  ScalarMapValueTypes,
} from '../../../../dashboards/types/LatestWidgetConfig.ts';
import type {
  ParsedScalarMap,
  ParsedScalarMapEntry,
} from '../ScalarMapInput.types.ts';

export function cleanScalarMap(raw: ParsedScalarMap): ScalarMap {
  return raw.map(({ key, value }) => [key, value]);
}

export function parseAndValidateScalarMap(
  raw: ScalarMap,
  valueType: ScalarMapValueTypes = 'str'
): ParsedScalarMap {
  return raw.map((tuple) => {
    const out: ParsedScalarMapEntry = {
      key: '',
      value: generateDefault(valueType, 'scalar') as ScalarMapValueType,
    };

    // tuple should be [string, ScalarMapValueType]
    if (
      !Array.isArray(tuple) ||
      typeof tuple[0] !== 'string' ||
      tuple.length !== 2
    ) {
      out.keyError = 'Expected [key, value]';
      out.valueError = 'Expected [key, value]';
      return out;
    }

    const [key, value] = tuple;

    // 2) assign key
    out.key = key;

    // 3) convert + validate value
    const rawVal = value;
    switch (valueType) {
      case 'int': {
        const rawNumber =
          typeof rawVal === 'number' ? rawVal : parseFloat(String(rawVal));

        // 2) invalid number?
        if (Number.isNaN(rawNumber)) {
          out.valueError = `“${rawVal}” is not a valid integer.`;
        } else {
          // 3) parse to int
          const intVal = parseInt(String(rawNumber), 10);

          // 4) if value is a float warn that it was rounded
          if (!Number.isInteger(rawNumber)) {
            console.warn(
              `Expected int, received float (${rawNumber}); rounding to ${intVal}.`
            );
          }

          out.value = intVal;
        }
        break;
      }
      case 'float': {
        if (rawVal === null || rawVal === '') {
          out.value = NaN;
        } else {
          // try to coerce into a number
          const f =
            typeof rawVal === 'number' ? rawVal : parseFloat(String(rawVal));

          // if still NaN, report an error
          if (typeof f !== 'number') {
            out.valueError = `“${rawVal}” is not a valid float`;
          } else {
            out.value = f;
          }
        }
        break;
      }
      case 'bool': {
        if (rawVal === true || rawVal === false) {
          out.value = rawVal;
        } else {
          out.valueError = `“${rawVal}” is not a boolean`;
        }
        break;
      }
      case 'datetime': {
        if (rawVal === null) {
          out.value = null;
          break;
        }

        if (!(rawVal instanceof Date)) {
          out.valueError = `Expected Date or null, got ${typeof rawVal}`;
          break;
        }

        if (isNaN(rawVal.getTime())) {
          out.valueError = `Invalid Date object`;
        } else {
          out.value = rawVal;
        }
        break;
      }
      case 'bytes': {
        // Expect rawVal to be a base‑64 string
        if (typeof rawVal !== 'string') {
          out.valueError = `Expected base64 string, got ${typeof rawVal}`;
        } else {
          // RFC‑4648 base64 regex (allows optional padding)
          const b64Regex =
            /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;

          if (!b64Regex.test(rawVal)) {
            out.valueError = `“${rawVal}” is not valid base64`;
          }

          out.value = rawVal;
        }
        break;
      }
      default: // 'str'
        out.value = String(rawVal);
    }

    return out;
  });
}
