// The catalog check, which `npm run lint` runs from the repo root as `check:i18n`: every
// message the app's code passes to `t` is valid ICU, and every catalog in catalogs/ has each of
// them, with the same placeholders, valid ICU, and no message the code no longer has. A language is
// listed only once its catalog passes. It runs in Node with its types stripped.
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { appearanceTexts, type AppearanceSettingText } from './appearance-texts.ts';
import { literalMessage, parseMessage, type Part } from './message.ts';

/**
 * The names of `message`'s placeholders, sorted, with those inside its options, or a SyntaxError
 * where it isn't valid or has an argument type other than `plural`, `selectordinal` or `select`.
 */
export function messageArguments(message: string): string[] {
  const names = new Set<string>();
  const visit = (parts: Part[]) => {
    for (const part of parts) {
      if (typeof part !== 'object') continue;
      if (part.type !== undefined && part.options === undefined) throw new SyntaxError(`{${part.name}, ${part.type}}: a value's type is its own, with no type in the message`);
      names.add(part.name);
      Object.values(part.options ?? {}).forEach(visit);
    }
  };
  visit(parseMessage(message));
  return [...names].sort();
}

/** Where the app's code is, from the repo's root. */
export const SOURCES = ['common/client', 'singleuser/client'];

/** The literal messages that `source` passes to `t`, or an error for one that isn't literal. */
export function sourceMessages(source: string): { messages: string[]; errors: string[] } {
  const messages: string[] = [];
  const errors: string[] = [];
  for (const [, quote, body] of source.matchAll(/(?<![\w.$])(?:t|tNodes)\(\s*(['"`])((?:\\.|(?!\1)[^\\])*)\1/gs)) {
    if (quote === '`' && body!.includes('${')) errors.push(`\`${body}\`: a message is literal text; its values go in its placeholders`);
    else messages.push(body!.replace(/\\(.)/gs, (_, char: string) => ({ n: '\n', t: '\t' })[char] ?? char));
  }
  return { messages, errors };
}

/** Where the built-in widgets' configs are, from the repo's root. */
const WIDGET_CONFIGS = 'common/client/widgets/src';

/**
 * The messages of a built-in widget's `config.ts` that the settings panel shows translated:
 * in its `settings`, each setting's name or label, its info's description and its options' labels.
 * The config keeps them in English, as the data the assistant and saved dagboards read.
 */
export function configMessages(source: string): string[] {
  // Without its line comments, such as an option left out
  source = source.replace(/^\s*\/\/.*$/gm, '');
  const start = /\bsettings:\s*\[/.exec(source);
  if (start === null) return [];
  // The settings' array, to its closing bracket, outside strings
  let depth = 0;
  let end = start.index + start[0].length - 1;
  for (let at = end, quote = ''; at < source.length; at++) {
    const char = source[at]!;
    if (quote !== '') {
      if (char === '\\') at++;
      else if (char === quote) quote = '';
    } else if (char === "'" || char === '"' || char === '`') quote = char;
    else if (char === '[') depth++;
    else if (char === ']' && --depth === 0) {
      end = at;
      break;
    }
  }
  const settings = source.slice(start.index, end);
  // A template with values isn't the text shown, so it stays English
  return [...settings.matchAll(/(?<![\w$])(?:name|label|description):\s*(['"`])((?:\\.|(?!\1)[^\\])*)\1/gs)]
    .filter(([, quote, body]) => !(quote === '`' && body!.includes('${')))
    .map(([, , body]) => literalMessage(body!.replace(/\\(.)/gs, (_, char: string) => ({ n: '\n', t: '\t' })[char] ?? char)));
}

/** The edition's appearance settings, from the repo's root, whose editor shows their text translated. */
const APPEARANCE_SETTINGS = 'singleuser/client/app/src/appearance.json';

/** The messages of the appearance settings `json`: each one's text that the editor translates (appearance-texts.ts). */
export function appearanceMessages(json: unknown): string[] {
  if (!Array.isArray(json)) return [];
  return json
    .filter((setting): setting is AppearanceSettingText => typeof setting === 'object' && setting !== null)
    .flatMap((setting) => appearanceTexts(setting))
    .map(literalMessage);
}

/** What's wrong with the catalogs, for the code's `messages`: nothing where they pass. */
export function catalogProblems(messages: ReadonlySet<string>, catalogs: Readonly<Record<string, unknown>>): string[] {
  const problems: string[] = [];
  const args = (message: string, where: string): string[] | undefined => {
    try {
      return messageArguments(message);
    } catch (error) {
      problems.push(`${where}: ${(error as Error).message}`);
      return undefined;
    }
  };
  const expected = new Map([...messages].map((message) => [message, args(message, 'code')]));
  for (const [language, catalog] of Object.entries(catalogs)) {
    if (typeof catalog !== 'object' || catalog === null || Array.isArray(catalog) || Object.values(catalog).some((text) => typeof text !== 'string')) {
      problems.push(`${language}: a catalog is an object of strings`);
      continue;
    }
    const entries = catalog as Record<string, string>;
    for (const [message, names] of expected) {
      const text = entries[message];
      if (text === undefined) problems.push(`${language}: no translation of "${message}"`);
      else {
        const found = args(text, `${language}`);
        if (names !== undefined && found !== undefined && found.join() !== names.join())
          problems.push(`${language}: "${text}" has {${found.join('}, {')}}, but "${message}" has {${names.join('}, {')}}`);
      }
    }
    for (const message of Object.keys(entries)) {
      if (!messages.has(message)) problems.push(`${language}: "${message}" isn't in the code`);
    }
  }
  return problems;
}

/** The `.ts` and `.tsx` files under `folder`, without tests, builds and dependencies. */
function sourceFiles(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) return ['node_modules', 'dist', 'e2e', 'test'].includes(entry.name) ? [] : sourceFiles(path);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

function main(): void {
  const root = join(fileURLToPath(import.meta.url), '../../../../../../..');
  const here = fileURLToPath(new URL('.', import.meta.url));
  const messages = new Set<string>();
  const problems: string[] = [];
  for (const file of SOURCES.flatMap((folder) => sourceFiles(join(root, folder)))) {
    if (file.startsWith(here)) continue;
    const source = readFileSync(file, 'utf8');
    const found = sourceMessages(source);
    found.messages.forEach((message) => messages.add(message));
    if (file.startsWith(join(root, WIDGET_CONFIGS)) && file.endsWith('/config.ts')) configMessages(source).forEach((message) => messages.add(message));
    problems.push(...found.errors.map((error) => `${relative(root, file)}: ${error}`));
  }
  appearanceMessages(JSON.parse(readFileSync(join(root, APPEARANCE_SETTINGS), 'utf8'))).forEach((message) => messages.add(message));
  const folder = join(here, 'catalogs');
  const files = readdirSync(here).includes('catalogs') ? readdirSync(folder).filter((file) => file.endsWith('.json')) : [];
  const catalogs = Object.fromEntries(files.map((file) => [file.slice(0, -5), JSON.parse(readFileSync(join(folder, file), 'utf8')) as unknown]));
  problems.push(...catalogProblems(messages, catalogs));
  for (const problem of problems) console.error(problem);
  console.log(`check:i18n: ${messages.size} messages, ${files.length} catalogs, ${problems.length} problems`);
  if (problems.length > 0) process.exitCode = 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
