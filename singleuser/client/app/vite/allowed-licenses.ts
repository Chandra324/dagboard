// The licences the single-user edition may ship: those of the app's npm packages, of
// the icon sets it draws (vite/icon-subset.ts) and of the Pyodide assets' packages, which the
// licences plugin checks (vite/licenses.ts). They allow a closed or an open-source app alike.
// MPL-2.0 covers Pyodide and certifi, which ship unmodified with their source linked, PSF-2.0 is
// CPython's, and Zlib covers numpy's libdivide. A package whose licence isn't one of them,
// or can't be read as SPDX, passes only by its name and version, through BY_NAME or READ_BY_HAND,
// with why. webR and R, which R bricks run on, and R's recommended packages are under the
// GPL, and ship only as runtimes, through RUNTIMES, by name and version.

/** The licences, as SPDX ids. */
export const LICENSES = ['MIT', 'ISC', '0BSD', 'BSD-2-Clause', 'BSD-3-Clause', 'Apache-2.0', 'CC0-1.0', 'CC-BY-4.0', 'PSF-2.0', 'MPL-2.0', 'Zlib'];

// An SPDX licence id or LicenseRef-, with + for "or later"
const ID = /^[A-Za-z0-9][A-Za-z0-9.-]*\+?$/;
const OPERATORS = new Set(['AND', 'OR', 'WITH']);

/**
 * Whether an SPDX expression lets the edition ship the package: an id in LICENSES, an OR when one
 * side is allowed, and an AND when every part is. An exception (WITH) adds permissions, so the
 * licence it follows decides. Undefined when `expression` isn't an SPDX expression, such as a
 * licence's name or a URL.
 */
export function allowedLicense(expression: string): boolean | undefined {
  const tokens = expression.trim().match(/[()]|[^\s()]+/g) ?? [];
  let at = 0;
  const operator = (name: string) => tokens[at]?.toUpperCase() === name && (at += 1) > 0;
  const id = () => {
    const token = tokens[at];
    return token !== undefined && ID.test(token) && !OPERATORS.has(token.toUpperCase()) ? tokens[at++] : undefined;
  };
  // An id, with its exception, or an expression in parentheses
  const simple = (): boolean | undefined => {
    if (tokens[at] === '(') {
      at += 1;
      const inner = or();
      return tokens[at++] === ')' ? inner : undefined;
    }
    const license = id();
    if (license === undefined || (operator('WITH') && id() === undefined)) return undefined;
    const name = license.replace(/\+$/, '').toLowerCase();
    return LICENSES.some((allowed) => allowed.toLowerCase() === name);
  };
  const list = (next: () => boolean | undefined, name: string, join: (a: boolean, b: boolean) => boolean) => (): boolean | undefined => {
    let value = next();
    while (value !== undefined && operator(name)) {
      const right = next();
      value = right === undefined ? undefined : join(value, right);
    }
    return value;
  };
  const and = list(simple, 'AND', (a, b) => a && b);
  const or: () => boolean | undefined = list(and, 'OR', (a, b) => a || b);
  const value = tokens.length === 0 ? undefined : or();
  return at === tokens.length ? value : undefined;
}

/** A package that passes by its name and version, with its licence and why it may ship. */
interface PackageLicense {
  name: string;
  version: string;
  /** The licence, as SPDX where it can be. */
  license: string;
  why: string;
}

/** The npm packages that ship whatever licence they declare, here as they declare it. */
export const BY_NAME: PackageLicense[] = [
  ...['@fontsource-variable/geist', '@fontsource-variable/geist-mono'].map((name) => ({
    name,
    version: '5.3.0',
    license: 'OFL-1.1',
    why: "Geist, the approved visuals' font: the SIL Open Font License 1.1 lets a closed or an open-source app alike ship it, as long as the font isn't sold by itself",
  })),
  {
    name: 'rgbcolor',
    version: '1.0.1',
    license: 'MIT OR SEE LICENSE IN FEEL-FREE.md',
    why: "canvg's colour parser, which jsPDF loads for SVG images in the report's image PDF: it's under MIT, or FEEL-FREE.md's \"feel free to use the code\", so its MIT side allows it",
  },
];

/** Why a runtime under the GPL may ship, unmodified, as webR's and R's do. */
const GPL_RUNTIME =
  'It ships unmodified, as its release builds it, in separate files that the app loads only when an R brick runs, in a worker of their own that ' +
  "the app's code talks to only by messages, so it's an aggregate with the app, not a part of it; licenses.txt has its licence texts and links its source";

/** Why an R package under the GPL may ship, as webR's package repository builds it. */
const R_PACKAGE =
  "It ships unmodified, as webR's package repository builds it, in one archive of its own that the app loads only when a brick first loads that " +
  'package, or the R bridge first gives a brick a value of it, into the same worker R runs in, so the aggregate is R and its packages, not the app';

/**
 * The runtimes the app ships as lazy assets beside its code, under licences that LICENSES
 * doesn't hold, by name and version, as the webR host's assets name them (webr.json): webR, the R
 * it runs, R's recommended packages, which a brick's first library() mounts, and the R
 * bridge's own.
 */
export const RUNTIMES: PackageLicense[] = [
  {
    name: 'webR',
    version: '0.6.0',
    license: 'GPL-3.0-only AND MIT',
    why: `webR's binaries are under the GPL 3, and its JavaScript under MIT. ${GPL_RUNTIME}`,
  },
  {
    name: 'R',
    version: '4.6.0',
    license: 'GPL-2.0-only OR GPL-3.0-only',
    why: `R and its base packages, compiled by webR, are under the GPL 2 or 3. ${GPL_RUNTIME}`,
  },
  {
    name: 'MASS',
    version: '7.3-66',
    license: 'GPL-2.0-only OR GPL-3.0-only',
    why: `Its DESCRIPTION says GPL-2 | GPL-3. ${R_PACKAGE}`,
  },
  {
    name: 'Matrix',
    version: '1.7-6',
    license: 'GPL-2.0-or-later',
    why:
      'Its DESCRIPTION says GPL (>= 2) | file LICENCE, and that LICENCE puts its own source under the GPL 3 and the SuiteSparse libraries it ' +
      `carries under the BSD 3-Clause, the LGPL 2.1 or later, the GPL 2 or later and the Apache 2.0; licenses.txt shows it in full. ${R_PACKAGE}`,
  },
  {
    name: 'lattice',
    version: '0.23-1',
    license: 'GPL-2.0-or-later',
    why: `Its DESCRIPTION says GPL (>= 2). ${R_PACKAGE}`,
  },
  {
    name: 'nlme',
    version: '3.1-171',
    license: 'GPL-2.0-or-later',
    why: `Its DESCRIPTION says GPL (>= 2). ${R_PACKAGE}`,
  },
  {
    name: 'survival',
    version: '3.8-12',
    license: 'LGPL-2.0-or-later',
    why: `Its DESCRIPTION says LGPL (>= 2), and licenses.txt shows the LGPL 2.1 that R's sources ship. ${R_PACKAGE}`,
  },
  // The R bridge's own packages, for int64s outside R's integers and times with nanoseconds
  ...([
    ['bit', '4.6.0', 'GPL-2 | GPL-3'],
    ['bit64', '4.8.6', 'GPL-2 | GPL-3'],
    ['Rcpp', '1.1.2', 'GPL (>= 2)'],
    ['RcppCCTZ', '0.2.14', 'GPL (>= 2)'],
    ['zoo', '1.9-1', 'GPL-2 | GPL-3'],
    ['nanotime', '0.3.15', 'GPL (>= 2)'],
  ] as const).map(([name, version, declared]) => ({
    name,
    version,
    license: declared === 'GPL (>= 2)' ? 'GPL-2.0-or-later' : 'GPL-2.0-only OR GPL-3.0-only',
    why: `Its DESCRIPTION says ${declared}. ${R_PACKAGE}`,
  })),
];

// A wheel whose METADATA names only the BSD classifier, with the BSD 3-Clause text in its licence file
const bsd = (name: string, version: string, file: string): PackageLicense => ({
  name,
  version,
  license: 'BSD-3-Clause',
  why: `Its METADATA says BSD License, and its ${file} is the BSD 3-Clause text`,
});

/** The wheels whose licence isn't SPDX in their METADATA, read by hand. */
export const READ_BY_HAND: PackageLicense[] = [
  bsd('pandas', '3.0.2', 'LICENSE'),
  bsd('scipy', '1.18.0', 'LICENSE.txt'),
  bsd('statsmodels', '0.14.6', 'LICENSE.txt'),
  {
    name: 'patsy',
    version: '1.0.2',
    license: 'BSD-2-Clause AND PSF-2.0',
    why: "Its METADATA says 2-clause BSD, and its LICENSE.txt puts patsy.compat, derived from Python's standard library, under the PSF License Version 2 and the rest under the BSD 2-Clause text",
  },
  {
    name: 'pyarrow',
    version: '22.0.0',
    license: 'Apache-2.0',
    why: 'Its METADATA says Apache Software License, with the Apache classifier, and Apache Arrow is under the Apache License 2.0; the wheel ships no licence file',
  },
  {
    name: 'pyodide-unix-timezones',
    version: '1.0.0',
    license: 'MIT',
    why: "Its METADATA has the MIT classifier, and pyarrow needs it for its time zones; the wheel ships no licence file",
  },
  {
    name: 'python-dateutil',
    version: '2.9.0.post0',
    license: 'Apache-2.0 AND BSD-3-Clause',
    why: 'Its METADATA says Dual License, and its LICENSE puts the contributions since 2017-12-01 under Apache-2.0 and the rest under the BSD 3-Clause text',
  },
  {
    name: 'ta',
    version: '0.11.0',
    license: 'MIT',
    why: 'Its METADATA says The MIT License (MIT), with the MIT classifier; the wheel ships no licence file',
  },
];

/**
 * Why a package's licence doesn't let the edition ship it, or undefined when it does: `declared`
 * is what the package says, and `byHand` its READ_BY_HAND entry, if any. When what it declares
 * isn't allowed, or isn't SPDX, the entry decides, by the licence it reads.
 */
export function refusal(declared: string | undefined, byHand?: PackageLicense): string | undefined {
  const allowed = declared === undefined ? undefined : allowedLicense(declared);
  if (allowed === true) return undefined;
  if (byHand !== undefined) {
    return allowedLicense(byHand.license) === true ? undefined : `${byHand.license}, read by hand, which isn't allowed`;
  }
  if (allowed === false) return `${declared}, which isn't allowed`;
  return `${declared === undefined ? 'no licence declared' : `"${declared}", which isn't SPDX`}, and no entry names its version`;
}

/** The entry for a package's name and version, if any. */
export const entryFor = (entries: PackageLicense[], name: string, version: string): PackageLicense | undefined =>
  entries.find((entry) => entry.name === name && entry.version === version);
