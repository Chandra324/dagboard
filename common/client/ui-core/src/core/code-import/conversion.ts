// What a conversion takes and how it runs, for its modal and for the
// assistant's panel, where the single-user app's prompt converts a file it holds: the
// files and the prompt the user picked, or a public GitHub repo's URL in place of the code, on a
// backend that reads repos, why a backend would refuse them, the line on what the AI
// vendor gets, the operations as the user reads them, and the conversion's request. On a backend
// that takes one (tableExtensions), a CSV file alone is the code, which converts as a workbook with
// one table, and beside code, it's that code's data.
import {
  CODE_IMPORT_LIMITS,
  type CodeImport,
  type CodeImportFile,
  type CodeImportLimits,
  type CodeImportOperation,
  type CodeImportResult,
  type CodeImportSource,
} from '@microquant/api-core';
import { AI_VENDOR_NAMES } from '@microquant/contracts/assistant';
import { repoUrlOf } from '@microquant/contracts/bundles';
import { displayText } from '@microquant/contracts/names';
import { formatList, numberFormat, t } from '@microquant/model/core/i18n/locale';
import { useQuery } from '@tanstack/react-query';

import { useBackend } from '../backend/BackendProvider.tsx';

/**
 * What the user picked: the code, or a workbook, or a CSV file alone, or else a repo's URL, as the
 * user gave it, the data files the code reads, and the prompt.
 */
export interface Picked {
  code: File | null;
  /** A public GitHub repo's URL, or a folder's, on a backend that reads repos (`convertRepo`); absent or empty for none. */
  repo?: string;
  data: File[];
  prompt: string;
}

export const NOTHING_PICKED: Picked = { code: null, data: [], prompt: '' };

/** What a conversion converts: the code the user picked, or else a repo's URL. */
export type Convertible = Picked &
  ({ code: File } | { code: null; repo: string });

/** What the user picked, when it has the code or a repo's URL to convert. */
export function convertibleOf(picked: Picked): Convertible | undefined {
  if (picked.code) return { ...picked, code: picked.code };
  const repo = picked.repo?.trim() ?? '';
  return repo === '' ? undefined : { ...picked, code: null, repo };
}

/** Why a conversion wouldn't take a repo's URL, if it wouldn't: one of GitHub's repos, or of its folders. */
function problemOfRepo(url: string): string | undefined {
  const named = repoUrlOf(url);
  if (!named) {
    return t(
      "{url} isn't a GitHub repo's URL, such as {repo}, or a folder's, {folder}.",
      {
        url: url.trim(),
        repo: 'https://github.com/<owner>/<repo>',
        folder: '…/tree/<branch>/<folder>',
      }
    );
  }
  const { host, path } = named.repo;
  return host === 'github.com'
    ? undefined
    : t('Only repos on GitHub convert, not {repo}.', { repo: `${host}/${path}` });
}

/** Whether text is the URL of a GitHub repo, or of a folder of one, which a conversion takes. */
export const isRepoUrl = (text: string) =>
  text.trim() !== '' && problemOfRepo(text) === undefined;

/** A repo's URL as the user reads it, such as `github.com/ada/sales/tree/main/report`. */
export function repoLabel(url: string): string {
  const named = repoUrlOf(url);
  if (!named) return url.trim();
  const { repo, tree } = named;
  return `${repo.host}/${repo.path}${tree === undefined ? '' : `/tree/${tree}`}`;
}

/** What the review says the conversion read of a repo: the folder, the repo, the ref and the commit. */
export function sourceLine({
  repo,
  ref,
  commit,
  folder,
}: CodeImportSource): string {
  const values = { repo, folder: folder ?? '', ref, commit: commit.slice(0, 7) };
  if (ref === commit) {
    return folder === undefined
      ? t('Converted from {repo} at commit {commit}.', values)
      : t('Converted from the folder {folder} of {repo} at commit {commit}.', values);
  }
  return folder === undefined
    ? t('Converted from {repo} at {ref}, commit {commit}.', values)
    : t('Converted from the folder {folder} of {repo} at {ref}, commit {commit}.', values);
}

/** The page of the repo's tree at the commit the conversion read. */
export const sourceUrl = ({ repo, commit, folder }: CodeImportSource) =>
  `https://${repo}/tree/${commit}${folder === undefined ? '' : `/${folder.split('/').map(encodeURIComponent).join('/')}`}`;

const MB = 1024 * 1024;

/**
 * `bytes` in megabytes of 1,024 KB, in the chosen formats: "2.5 MB", or with `exact` false, as a
 * limit says it, "20 MB".
 */
const megabytes = (bytes: number, exact = true) =>
  numberFormat({
    style: 'unit',
    unit: 'megabyte',
    minimumFractionDigits: exact ? 1 : 0,
    maximumFractionDigits: 1,
  }).format(bytes / MB);

/** `bytes` in kilobytes of 1,024 bytes, at least 1, in the chosen formats: "12 kB". */
const kilobytes = (bytes: number) =>
  numberFormat({ style: 'unit', unit: 'kilobyte', maximumFractionDigits: 0 }).format(
    Math.max(1, Math.round(bytes / 1024))
  );

const endsIn = (name: string, extensions: readonly string[] = []) =>
  extensions.some((extension) => name.toLowerCase().endsWith(extension));

export const isWorkbook = (name: string) =>
  endsIn(name, CODE_IMPORT_LIMITS.workbookExtensions);

/** Whether the code file named is a CSV file, which converts alone, as a workbook with one table. */
export const isTable = (name: string) =>
  endsIn(name, CODE_IMPORT_LIMITS.tableExtensions);

/**
 * Whether the code file named holds its data, as a workbook does, or is its data, as a CSV file
 * is: its conversion takes no data files, and the AI vendor gets only the first rows.
 */
export const isSheet = (name: string) => isWorkbook(name) || isTable(name);

/** What the code file named is, as the conversion's steps select it: the workbook, the CSV file or the code. */
export const codeNoun = (name: string) =>
  isWorkbook(name) ? 'workbook' : isTable(name) ? 'table' : 'code';

/** The name endings of the code a backend's limits take: its code's, and a CSV file's alone where it takes one. */
export const codeExtensionsOf = ({
  extensions,
  tableExtensions = [],
}: CodeImportLimits) => [...extensions, ...tableExtensions];

/** A type of code a conversion takes, as the pick names it, in the user's language. */
interface CodeType {
  extensions: readonly string[];
  /** "The assistant turns …" */
  readonly intro: string;
  /** "No … yet" */
  readonly noun: string;
  /** "Choose …" */
  readonly pick: string;
  /** "A conversion takes …" */
  readonly named: string;
}

const CODE_TYPES: CodeType[] = [
  {
    extensions: ['.ipynb'],
    get intro() {
      return t('a Jupyter notebook');
    },
    get noun() {
      return t('notebook');
    },
    get pick() {
      return t('a notebook');
    },
    get named() {
      return t('a notebook (.ipynb)');
    },
  },
  {
    extensions: ['.py'],
    get intro() {
      return t('a Python module');
    },
    get noun() {
      return t('module');
    },
    get pick() {
      return t('a module');
    },
    get named() {
      return t('a Python module (.py)');
    },
  },
  {
    extensions: ['.zip'],
    get intro() {
      return t('a project as a zip of its notebooks, modules and data');
    },
    get noun() {
      return t('project');
    },
    get pick() {
      return t('a zip');
    },
    get named() {
      return t("a project's zip (.zip)");
    },
  },
  {
    extensions: CODE_IMPORT_LIMITS.workbookExtensions,
    get intro() {
      return t('an Excel workbook');
    },
    get noun() {
      return t('workbook');
    },
    get pick() {
      return t('a workbook');
    },
    get named() {
      return t('an Excel workbook (.xlsx, .xlsm)');
    },
  },
  {
    extensions: CODE_IMPORT_LIMITS.tableExtensions,
    get intro() {
      return t('a CSV file');
    },
    get noun() {
      return t('CSV file');
    },
    get pick() {
      return t('a CSV file');
    },
    get named() {
      return t('a CSV file alone (.csv)');
    },
  },
];

/** The types of code a backend's limits take: ai-assistant's take notebooks and modules only. */
export const codeTypesOf = (limits: CodeImportLimits) => {
  const extensions = codeExtensionsOf(limits);
  return CODE_TYPES.filter((type) =>
    type.extensions.some((extension) => extensions.includes(extension))
  );
};

/** "a, b, or c", in the user's language. */
export const either = (items: string[]): string =>
  formatList(items, 'disjunction');

/**
 * Why the picked files, or the repo's URL, can't be converted, if they can't. A workbook's data
 * files aren't sent, nor a CSV file's.
 */
export function problemOf(
  { code, repo = '', data: picked }: Picked,
  limits: CodeImportLimits
): string | undefined {
  const { maxDataFiles, maxFileBytes, maxRequestBytes } = limits;
  if (!code && repo.trim() !== '') {
    const problem = problemOfRepo(repo);
    if (problem) return problem;
  }
  if (code && !endsIn(code.name, codeExtensionsOf(limits))) {
    return t("{name} can't be converted. Choose {types}.", {
      name: code.name,
      types: either(codeTypesOf(limits).map(({ named }) => named)),
    });
  }
  const data = code && isSheet(code.name) ? [] : picked;
  if (data.length > maxDataFiles) {
    return t(
      '{count} data files is too many. Remove some, to keep {max} at most.',
      { count: data.length, max: maxDataFiles }
    );
  }
  const files = code ? [code, ...data] : data;
  const large = files.find(({ size }) => size > maxFileBytes);
  if (large) {
    return t('{name} is {size}, over the {max} limit for a file.', {
      name: large.name,
      size: megabytes(large.size),
      max: megabytes(maxFileBytes, false),
    });
  }
  const names = new Set<string>();
  for (const { name } of files) {
    if (names.has(name)) {
      return t('Two files are named {name}. Remove one.', { name });
    }
    names.add(name);
  }
  const total = files.reduce((sum, { size }) => sum + size, 0);
  if (maxRequestBytes !== undefined && total > maxRequestBytes) {
    return t(
      'The files are {size} in all, over the {max} limit. Remove some.',
      { size: megabytes(total), max: megabytes(maxRequestBytes, false) }
    );
  }
  return undefined;
}

const takes = (name: string, limits: CodeImportLimits) =>
  endsIn(name, limits.extensions);

/**
 * The files given at once, such as the prompt's, as a conversion's pick: the first that the
 * backend takes as code is the code, and the others its data files. With none, the first CSV file
 * is the code, on a backend that takes one alone.
 */
export function pickedOf(
  files: File[],
  prompt: string,
  limits: CodeImportLimits
): Picked {
  const code =
    files.find(({ name }) => takes(name, limits)) ??
    files.find(({ name }) => endsIn(name, limits.tableExtensions)) ??
    null;
  return { code, data: files.filter((file) => file !== code), prompt };
}

/**
 * Why files given at once can't be converted, if they can't: what problemOf says, and what a
 * conversion needs that its pick asks for, the code beside the data, and a workbook or a CSV file
 * alone. With a repo's URL, the files are the data the repo's code reads.
 */
export function problemOfFiles(
  files: File[],
  limits: CodeImportLimits,
  repo = ''
): string | undefined {
  if (repo.trim() !== '') {
    const code = files.find(({ name }) => takes(name, limits));
    if (code) {
      return t(
        'A conversion takes a repo or a file of code: remove {name} or {repo}.',
        { name: code.name, repo: repoLabel(repo) }
      );
    }
    return problemOf({ code: null, repo, data: files, prompt: '' }, limits);
  }
  const { code, data } = pickedOf(files, '', limits);
  const readers = either(
    codeTypesOf(limits)
      .filter(({ extensions }) => !extensions.some(isSheet))
      .map(({ noun }) => noun)
  );
  if (!code) {
    if (data.length === 0) return undefined;
    return t('{name} is a data file: add the {readers} that reads it.', {
      name: data[0]!.name,
      readers,
    });
  }
  const other = data.find(({ name }) => takes(name, limits));
  if (other) {
    return t(
      'A conversion takes one file of code at a time: remove {other} or {name}.',
      { other: other.name, name: code.name }
    );
  }
  if (isWorkbook(code.name) && data.length > 0) {
    return t(
      'A workbook holds its data, so it takes no data files: remove {name}.',
      { name: data[0]!.name }
    );
  }
  if (isTable(code.name) && data.length > 0) {
    const table = data.find(({ name }) => isTable(name));
    return table
      ? t(
          'A conversion takes one CSV file at a time, or the code that reads them: remove {name}, or add the {readers} that reads them.',
          { name: table.name, readers }
        )
      : t(
          'A CSV file converts alone, or with the code that reads it: remove {name}, or add the {readers} that reads them.',
          { name: data[0]!.name, readers }
        );
  }
  return problemOf({ code, data, prompt: '' }, limits);
}

/** The vendor the user's key goes to, by its name, or undefined on a backend without the user's key. */
export function useVendorName(): string | undefined {
  const { assistantKey } = useBackend();
  // The edition's key form keeps the status under this key too
  const { data: status } = useQuery({
    queryKey: ['assistant-key'],
    queryFn: () => assistantKey!.status(),
    enabled: assistantKey !== undefined,
    staleTime: Infinity,
  });
  if (!assistantKey) return undefined;
  return status ? AI_VENDOR_NAMES[status.vendor] : t('The AI vendor');
}

/**
 * What the AI vendor gets of a conversion of the code file named, if any, by `vendor`'s name, or
 * the org's when undefined.
 */
export function vendorLine(
  vendor: string | undefined,
  code: string | undefined
) {
  if (vendor === undefined) {
    return t(
      "Your organization's AI provider gets your code, the data files the assistant reads, your prompt and the Logic Bricks' results."
    );
  }
  if (code !== undefined && isWorkbook(code)) {
    return t(
      "{vendor} gets the workbook's formulas and layout, its inputs, the first 10 rows of each table, your prompt and the first 10 rows of the Logic Bricks' results, with your key. The rest of its data stays in this browser.",
      { vendor }
    );
  }
  if (code !== undefined && isTable(code)) {
    return t(
      "{vendor} gets the CSV file's columns and first 10 rows, your prompt and the first 10 rows of the Logic Bricks' results, with your key. The rest of its data stays in this browser.",
      { vendor }
    );
  }
  return t(
    "{vendor} gets your code, the data files the assistant reads, your prompt and the Logic Bricks' results, with your key.",
    { vendor }
  );
}

// What each operation did, as the list shows it, in the user's language
const VERBS: Record<string, () => string> = {
  analyze_code: () => t('analysed'),
  read_code: () => t('read'),
  analyze_project: () => t('read the overview of'),
  analyze_sheet: () => t('analysed'),
  read_sheet: () => t('read the cells of'),
  create_function: () => t('wrote the Logic Brick'),
  get_function: () => t('read the Logic Brick'),
  call_function: () => t('ran the Logic Brick'),
  probe_url: () => t('tried a URL'),
  validate_function_syntax: () => t('checked the syntax of'),
  list_functions: () => t('listed the Logic Bricks'),
  list_runtime_environments: () => t('listed the runtimes'),
  widget_catalog: () => t('read the Input and Viz Bricks'),
  list_dagboards: () => t('listed the dagboards'),
  get_dagboard: () => t('read the dagboard'),
  validate_dagboard: () => t('checked the dagboard'),
  save_dagboard: () => t('saved the dagboard'),
  compute_dag: () => t('computed the dagboard'),
  import_bundle: () => t('handed over the dagboard'),
};

const DAGBOARD_TYPE = 'mq.dagboard.Dagboard/';

// The operations whose target is a brick's id
const BRICK_OPERATIONS = new Set([
  'create_function',
  'get_function',
  'call_function',
  'validate_function_syntax',
]);

/** What an operation did, such as "wrote the Logic Brick load_sales". */
export function describe({ operation, target }: CodeImportOperation): string {
  if (operation === 'ask_specialist') {
    return t('handed the file to the {specialist} specialist', {
      specialist: target,
    });
  }
  const verb = VERBS[operation]?.() ?? operation;
  // A dagboard's resource id, by its name, and a brick's as people read it
  const named = target.startsWith(DAGBOARD_TYPE)
    ? target.slice(target.lastIndexOf('/') + 1)
    : BRICK_OPERATIONS.has(operation)
      ? displayText(target)
      : target;
  return named === ''
    ? verb
    : t('{did} {target}', { did: verb, target: named });
}

const fileOf = async (file: File): Promise<CodeImportFile> => ({
  name: file.name,
  data: new Uint8Array(await file.arrayBuffer()),
});

/** Converts what the user picked, its code or its repo, in `org` on a backend with orgs. */
export async function convertPicked(
  codeImport: CodeImport,
  picked: Convertible,
  org: string | undefined,
  onOperation: (operation: CodeImportOperation) => void,
  signal: AbortSignal
): Promise<CodeImportResult> {
  if (picked.code === null) {
    if (!codeImport.convertRepo) {
      throw new Error(t('This app converts files of code, not repos.'));
    }
    const repoRequest = {
      repo: picked.repo,
      data: await Promise.all(picked.data.map(fileOf)),
      prompt: picked.prompt.trim(),
      ...(org !== undefined && { org }),
    };
    return codeImport.convertRepo(repoRequest, onOperation, signal);
  }
  const { code, data, prompt } = picked;
  const request = {
    code: await fileOf(code),
    // A workbook holds its data, and a CSV file is its data
    data: isSheet(code.name) ? [] : await Promise.all(data.map(fileOf)),
    prompt: prompt.trim(),
    // The org the assistant works in, on a backend with orgs
    ...(org !== undefined && { org }),
  };
  return codeImport.convert(request, onOperation, signal);
}

/** What a conversion converts, as its steps name it: the code's file, or the repo. */
export const convertedName = (picked: Convertible) =>
  picked.code === null ? repoLabel(picked.repo) : picked.code.name;

/** A file's name and size, in the chosen formats: "big.csv (2.5 MB)". */
export const fileLabel = ({ name, size }: File) =>
  `${name} (${size < MB ? kilobytes(size) : megabytes(size)})`;
