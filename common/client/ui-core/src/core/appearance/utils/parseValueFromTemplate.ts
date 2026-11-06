import { scaleShadow } from '@microquant/ui-kit/core/utils/common-theme-helpers-util.ts';
import {
  darkColorPalette,
  normalColorPalette,
} from '@microquant/widgets/shared/utils/colors-util.ts';

/** An array as is, or what a value with a `toArray`, such as a typed array's wrapper, gives, else the value. */
function asArray(value: unknown): unknown {
  if (Array.isArray(value)) return value;
  return (value as { toArray?: () => unknown }).toArray?.() || value;
}

// The functions a template can call. Nothing else is callable: a template reads only the
// values it is given, by name, and has no member access, so it can't reach a prototype or run code.
const FUNCTIONS: Record<string, (...args: never[]) => unknown> = Object.assign(
  Object.create(null),
  {
    join: (val: unknown, sep: string) =>
      Array.isArray(val) ? val.join(sep) : val,
    scaleShadow,
    darkColorPalette,
    normalColorPalette,
    first: (arr: unknown[]) => arr[0],
    last: (arr: unknown[]) => arr[arr.length - 1],
    mat: (a: unknown, b: unknown) => {
      const fa = asArray(a);
      const fb = asArray(b);
      if (!Array.isArray(fa) || !Array.isArray(fb) || fa.length !== fb.length) {
        console.warn('mat: invalid inputs');
        return;
      }
      return fa.map((x, i) => [x, fb[i]]);
    },
    rem: (val: number) => `${val}rem`,
    px: (val: number) => `${val}px`,
  }
);

type Token =
  | { kind: 'number'; value: number }
  | { kind: 'string'; value: string }
  | { kind: 'name'; value: string }
  | { kind: 'op'; value: string };

const NUMBER = /(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/y;
const NAME = /[A-Za-z_$][A-Za-z0-9_$]*/y;
const OPS = ['||', '+', '-', '*', '/', '%', '(', ')', '[', ']', ','];
const ESCAPES: Record<string, string> = {
  '"': '"',
  "'": "'",
  '\\': '\\',
  '/': '/',
  b: '\b',
  f: '\f',
  n: '\n',
  r: '\r',
  t: '\t',
};

function tokenize(expression: string): Token[] {
  const tokens: Token[] = [];
  let pos = 0;
  const fail = (what: string): never => {
    throw new Error(`Template "${expression}": ${what} at ${pos}`);
  };
  while (pos < expression.length) {
    const char = expression.charAt(pos);
    if (/\s/.test(char)) {
      pos++;
      continue;
    }
    NUMBER.lastIndex = pos;
    NAME.lastIndex = pos;
    const number = NUMBER.exec(expression);
    const name = !number && NAME.exec(expression);
    const op = OPS.find((candidate) => expression.startsWith(candidate, pos));
    if (number) {
      tokens.push({ kind: 'number', value: Number(number[0]) });
      pos += number[0].length;
    } else if (name) {
      tokens.push({ kind: 'name', value: name[0] });
      pos += name[0].length;
    } else if (char === "'" || char === '"') {
      let value = '';
      pos++;
      while (expression.charAt(pos) !== char) {
        if (pos >= expression.length) fail('unterminated string');
        if (expression.charAt(pos) === '\\') {
          const escaped = expression.charAt(pos + 1);
          if (
            escaped === 'u' &&
            /^[0-9a-fA-F]{4}$/.test(expression.slice(pos + 2, pos + 6))
          ) {
            value += String.fromCharCode(
              parseInt(expression.slice(pos + 2, pos + 6), 16)
            );
            pos += 6;
          } else if (Object.hasOwn(ESCAPES, escaped)) {
            value += ESCAPES[escaped];
            pos += 2;
          } else {
            fail('unknown escape');
          }
        } else {
          value += expression.charAt(pos++);
        }
      }
      pos++;
      tokens.push({ kind: 'string', value });
    } else if (op) {
      tokens.push({ kind: 'op', value: op });
      pos += op.length;
    } else {
      fail(`unexpected "${char}"`);
    }
  }
  return tokens;
}

/**
 * Evaluates a template's expression with the given values. The expressions are expr-eval's subset that
 * the appearance files use, with its meanings: numbers, quoted strings, the values by name, arrays,
 * calls to FUNCTIONS, unary - and +, * / %, + and - on numbers, and || joining two strings or two arrays.
 */
function evaluate(
  expression: string,
  values: Record<string, unknown>
): unknown {
  const tokens = tokenize(expression);
  let index = 0;

  const fail = (what: string): never => {
    throw new Error(`Template "${expression}": ${what}`);
  };
  const peekOp = (...ops: string[]) => {
    const token = tokens[index];
    return token?.kind === 'op' && ops.includes(token.value)
      ? token.value
      : undefined;
  };
  const expect = (op: string) => {
    if (!peekOp(op)) fail(`expected "${op}"`);
    index++;
  };
  const list = (close: string) => {
    const items: unknown[] = [];
    if (!peekOp(close)) {
      items.push(sum());
      while (peekOp(',')) {
        index++;
        items.push(sum());
      }
    }
    expect(close);
    return items;
  };

  const primary = (): unknown => {
    const token = tokens[index++];
    if (!token) return fail('unexpected end');
    if (token.kind === 'number' || token.kind === 'string') return token.value;
    if (token.kind === 'name') {
      if (peekOp('(')) {
        index++;
        if (!Object.hasOwn(FUNCTIONS, token.value))
          fail(`unknown function ${token.value}`);
        const args = list(')');
        return (FUNCTIONS[token.value] as (...args: unknown[]) => unknown)(
          ...args
        );
      }
      if (!Object.hasOwn(values, token.value))
        fail(`unknown value ${token.value}`);
      return values[token.value];
    }
    if (token.value === '(') {
      const value = sum();
      expect(')');
      return value;
    }
    if (token.value === '[') return list(']');
    return fail(`unexpected "${token.value}"`);
  };
  const unary = (): unknown => {
    const op = peekOp('-', '+');
    if (!op) return primary();
    index++;
    const value = Number(unary());
    return op === '-' ? -value : value;
  };
  const product = (): unknown => {
    let value = unary();
    for (let op = peekOp('*', '/', '%'); op; op = peekOp('*', '/', '%')) {
      index++;
      const right = Number(unary());
      const left = Number(value);
      value =
        op === '*' ? left * right : op === '/' ? left / right : left % right;
    }
    return value;
  };
  const sum = (): unknown => {
    let value = product();
    for (let op = peekOp('+', '-', '||'); op; op = peekOp('+', '-', '||')) {
      index++;
      const right = product();
      if (op === '||') {
        value =
          Array.isArray(value) && Array.isArray(right)
            ? value.concat(right)
            : String(value) + String(right);
      } else {
        value =
          op === '+'
            ? Number(value) + Number(right)
            : Number(value) - Number(right);
      }
    }
    return value;
  };

  const value = sum();
  if (index < tokens.length) fail('unexpected input after the expression');
  return value;
}

export function parseValueFromTemplate(
  templateExpression: string,
  valueMap: Record<string, unknown>
) {
  if (templateExpression === '$val') {
    return valueMap.$val;
  }

  return evaluate(templateExpression, valueMap);
}
