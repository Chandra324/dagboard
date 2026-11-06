// The app's messages in ICU's message syntax: `{name}` placeholders, and `plural`,
// `selectordinal` and `select` arguments with `#` for the count. Plurals come from the browser's
// Intl.PluralRules, so no plural data ships, and number and date values are formatted in the
// chosen formats. A quote starts literal text before `{`, `}` or `#`, and two quotes are one. It's
// kept small, since it's on the app's first load: the catalog check (check-catalogs.ts) says what's
// wrong with a message, where this only refuses it.

/** The values a message's placeholders take, by name. */
export type MessageValues = Readonly<Record<string, string | number | Date>>;

/** A message's parts: its text, `#` as 0, and its arguments. */
export type Part = string | 0 | Argument;

/** A placeholder, or a choice of parts by the argument's value. */
interface Argument {
  readonly name: string;
  readonly type?: string;
  readonly options?: Readonly<Record<string, Part[]>>;
  readonly offset: number;
}

/** `text`, which isn't written as a message, as one: its braces quoted, so they show as they are. */
export function literalMessage(text: string): string {
  return text.replace(/[{}]+/g, "'$&'");
}

/** `message`'s parts, or a SyntaxError where it isn't valid. */
export function parseMessage(message: string): Part[] {
  let at = 0;
  const fail = (): never => {
    throw new SyntaxError(`Not a valid message at ${at}: ${message}`);
  };
  // The next word after any space: "" before a comma or a brace
  const word = (): string => {
    const [skipped, found] = /^\s*([^\s,{}]*)/.exec(message.slice(at))!;
    at += skipped.length;
    return found!;
  };
  const next = (char: string) => {
    if (word() !== '' || message[at++] !== char) fail();
  };
  const parts = (plural: boolean): Part[] => {
    const out: Part[] = [];
    let text = '';
    const add = (part: Part) => {
      if (text !== '') out.push(text);
      text = '';
      out.push(part);
    };
    while (at < message.length && message[at] !== '}') {
      const char = message[at++]!;
      if (char === "'" && message[at] === "'") {
        text += "'";
        at++;
      } else if (char === "'" && /[{}#]/.test(message[at] ?? '')) {
        for (; at < message.length && (message[at] !== "'" || message[++at] === "'"); at++) text += message[at];
      } else if (char === '{') {
        const name = word() || fail();
        let type: string | undefined;
        let options: Record<string, Part[]> | undefined;
        let offset = 0;
        if (word() === '' && message[at] === ',') {
          at++;
          type = word();
          if (/^(plural|selectordinal|select)$/.test(type)) {
            next(',');
            options = {};
            let key = word();
            if (key.startsWith('offset:')) [offset, key] = [Number(key.slice(7)), word()];
            for (; key !== ''; key = word()) {
              next('{');
              options[key] = parts(type !== 'select');
              next('}');
            }
            if (!('other' in options) || !Number.isInteger(offset)) fail();
          }
        }
        next('}');
        add({ name, type, options, offset });
      } else if (char === '#' && plural) {
        add(0);
      } else {
        text += char;
      }
    }
    if (text !== '') out.push(text);
    return out;
  };
  const out = parts(false);
  return at < message.length ? fail() : out;
}

const parsed = new Map<string, Part[]>();

/**
 * `message` with `values` in its placeholders, its plurals in `language`'s rules and its numbers
 * and dates in `numbers` and `dates`. `literal` changes its own text, as the pseudo-locale does. A
 * placeholder without a value shows as written.
 */
export function formatMessage(
  message: string,
  values: MessageValues,
  language: string,
  numbers: Intl.NumberFormat,
  dates: Intl.DateTimeFormat,
  literal: (text: string) => string = (text) => text
): string {
  let parts = parsed.get(message);
  if (parts === undefined) parsed.set(message, (parts = parseMessage(message)));
  const format = (parts: Part[], count = 0): string =>
    parts
      .map((part) => {
        if (typeof part === 'string') return literal(part);
        if (part === 0) return numbers.format(count);
        const { name, type, options, offset } = part;
        const value = values[name];
        if (value === undefined) return `{${name}}`;
        if (options === undefined) return typeof value === 'string' ? value : value instanceof Date ? dates.format(value) : numbers.format(value);
        if (type === 'select') return format(options[String(value)] ?? options.other!);
        const rules = new Intl.PluralRules(language, { type: type === 'plural' ? 'cardinal' : 'ordinal' });
        return format(options[`=${Number(value)}`] ?? options[rules.select(Number(value) - offset)] ?? options.other!, Number(value) - offset);
      })
      .join('');
  return format(parts);
}
