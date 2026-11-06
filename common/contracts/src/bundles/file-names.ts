// The repo layout's file names: a dagboard's, from its title, and the names that can't name a dagboard.

/**
 * A file name for a dagboard's title, which people read in the repo: printable ASCII is kept, apart
 * from `%` and what Windows refuses in a name (`/ \ : * ? " < > |`), and every other UTF-8 byte is
 * percent-encoded, as are a leading `.`, a trailing `.` or space, and the first letter of a name
 * Windows keeps for devices, such as `con`. Non-ASCII is encoded, so names never differ in Unicode
 * normalization between macOS and the rest. Different titles give different names. A widget's
 * folder is named by its type the same way (widget-packages.ts).
 */
export function titleFileName(title: string): string {
  let name = '';
  for (const byte of new TextEncoder().encode(title)) {
    const c = String.fromCharCode(byte);
    name += byte >= 0x20 && byte < 0x7f && !/[%/\\:*?"<>|]/.test(c) ? c : percent(byte);
  }
  name = name.replace(/^\./, percent(0x2e)).replace(/[. ]$/, (c) => percent(c.charCodeAt(0)));
  return /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(name) ? percent(name.charCodeAt(0)) + name.slice(1) : name;
}

const percent = (byte: number): string => `%${byte.toString(16).toUpperCase().padStart(2, '0')}`;

/**
 * Why a name can't name a dagboard: its file is named after it, in a git
 * repository, a folder or a bucket, so the name is one that's safe as a file name on Windows,
 * macOS and Linux, and as a path in git, and that the app's pages and refs read back as it is.
 * - `spaces`: it has spaces at its ends, which the app's Save dialog trims;
 * - `short`: it has fewer than 2 letters;
 * - `underscore`: it starts with `_`, as the app's own ids do, such as the new dagboard's `_new`;
 * - `character`: it has a character a file name can't have on Windows, `/ \ : * ? " < > |` or a
 *   control character, or half of a UTF-16 pair, which isn't text;
 * - `period`: it starts or ends with `.`;
 * - `device`: it's a name Windows keeps for devices, such as CON or NUL, with or without an extension;
 * - `long`: its files' names, titleFileName's with `.results.json`, the longer of its two files' ends,
 *   are over the 255 bytes that file systems and the account's storage take. Each letter
 *   outside ASCII is percent-encoded, 6 to 12 bytes, so it's about 26 Chinese or Japanese
 *   characters, or 40 Cyrillic letters.
 */
export type DagboardNameProblem = 'spaces' | 'short' | 'underscore' | 'character' | 'period' | 'device' | 'long';

/** The most bytes a file's name has, on ext4, APFS and in the account's storage. */
const MAX_FILE_NAME_BYTES = 255;
/** The longest end a dagboard's files' names have: that of its results (repo-layout's RESULTS_EXTENSION). */
const LONGEST_DAGBOARD_FILE_END = '.results.json';

const UNSAFE_CHARACTERS = /[/\\:*?"<>|\p{Cc}]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u;
const WINDOWS_DEVICE = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/iu;

/**
 * What keeps `name` from naming a dagboard, or undefined when it can: in any language, with
 * apostrophes and accented letters, as the samples "Regression with R's glm" and a user's "Café"
 * have. The app's Save dialog, the AI's save_dagboard and the account's MCP save and rename all
 * check a new name with it; a dagboard already saved under another name still opens.
 */
export function dagboardNameProblem(name: string): DagboardNameProblem | undefined {
  if (name !== name.trim()) return 'spaces';
  if ([...name].length < 2) return 'short';
  if (name.startsWith('_')) return 'underscore';
  if (UNSAFE_CHARACTERS.test(name)) return 'character';
  if (name.startsWith('.') || name.endsWith('.')) return 'period';
  if (WINDOWS_DEVICE.test(name)) return 'device';
  // titleFileName's names are ASCII: a character is a byte
  if (titleFileName(name).length + LONGEST_DAGBOARD_FILE_END.length > MAX_FILE_NAME_BYTES) return 'long';
  return undefined;
}

const NAME_RULES: Record<DagboardNameProblem, string> = {
  spaces: "names don't start or end with a space",
  short: 'names have at least 2 letters',
  underscore: "names don't start with an underscore",
  character: 'names can\'t contain any of / \\ : * ? " < > | or control characters',
  period: "names don't start or end with a period",
  device: 'names can\'t be one Windows keeps for devices, such as CON or NUL',
  long: `the name is too long: its files' names would be over ${MAX_FILE_NAME_BYTES} bytes, and each letter outside ASCII takes 6 to 12 of them, so pick a shorter name`,
};

/** Why `name` can't name a dagboard, in English for the AI, such as `"_new" can't name a dagboard: names don't start with an underscore`, or undefined when it can. */
export function dagboardNameMessage(name: string): string | undefined {
  const problem = dagboardNameProblem(name);
  return problem === undefined ? undefined : `${JSON.stringify(name)} can't name a dagboard: ${NAME_RULES[problem]}`;
}
