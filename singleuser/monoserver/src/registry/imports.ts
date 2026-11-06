// What a git library's brick may import: its own library and the runtime's packages,
// the app's libraries among them, which ship with the runtime, and no other brick library, so no
// brick library depends on another, at a version of its own. The modules a brick imports are read
// from its Python code's text, without running it: its `import` and `from ... import` statements,
// at any depth, but none in a string or a comment. A relative import is its own library's.

import { Code, RpcError } from '@microquant/contracts/rpc';

/** What a brick's imports are checked against: its own library, and the other brick libraries it may not import. */
export interface BrickImports {
  /** Its own library's name, its package. */
  library: string;
  /** The other brick libraries' names, their packages. */
  refused: readonly string[];
}

const NAME = String.raw`[A-Za-z_][A-Za-z0-9_]*(?:\s*\.\s*[A-Za-z_][A-Za-z0-9_]*)*`;
const IMPORT = new RegExp(String.raw`^import\s+(.+)$`, 's');
const FROM = new RegExp(String.raw`^from\s+(\.*)\s*(${NAME})?\s+import\b`, 's');
const DOTTED = new RegExp(String.raw`^(${NAME})`);

/** The modules Python code imports absolutely, by their dotted names, in the order it imports them. */
export function importedModules(code: string): string[] {
  const modules: string[] = [];
  for (const statement of statements(code)) {
    const from = FROM.exec(statement);
    if (from !== null) {
      if (from[1] === '' && from[2] !== undefined) {
        modules.push(from[2].replace(/\s+/g, ''));
      }
      continue;
    }
    const plain = IMPORT.exec(statement);
    for (const part of plain === null ? [] : plain[1]!.split(',')) {
      const name = DOTTED.exec(part.trim())?.[1];
      if (name !== undefined) {
        modules.push(name.replace(/\s+/g, ''));
      }
    }
  }
  return modules;
}

/**
 * Throws FAILED_PRECONDITION when `code`, a git library's brick's, imports another brick library,
 * naming the brick, the module and the library.
 * @param name the brick, as the refusal names it
 */
export function checkImports(name: string, code: string, { library, refused }: BrickImports): void {
  const others = new Set(refused.filter((other) => other !== library));
  const module = importedModules(code).find((imported) => others.has(imported.split('.')[0]!));
  if (module !== undefined) {
    throw new RpcError(
      Code.FAILED_PRECONDITION,
      `${name} imports ${module}, of the brick library ${module.split('.')[0]}: a git library's brick imports only its own library, ${library}, and the runtime's packages`,
    );
  }
}

// The code's simple statements, each on one line, with its strings and comments left out: a line
// a bracket or a backslash continues joins the next, and a semicolon or a block's colon ends one
function statements(code: string): string[] {
  const lines: string[] = [];
  let line = '';
  let depth = 0;
  for (let at = 0; at < code.length; at += 1) {
    const char = code[at]!;
    if (char === '#') {
      while (at + 1 < code.length && code[at + 1] !== '\n') {
        at += 1;
      }
    } else if (char === '"' || char === "'") {
      const quote = code.startsWith(char.repeat(3), at) ? char.repeat(3) : char;
      at += quote.length;
      while (at < code.length && !code.startsWith(quote, at) && !(quote.length === 1 && code[at] === '\n')) {
        at += code[at] === '\\' ? 2 : 1;
      }
      // An unclosed string ends at its line's end, which ends the statement too
      at += code[at] === '\n' ? -1 : quote.length - 1;
      line += "''";
    } else if (char === '\\' && code[at + 1] === '\n') {
      at += 1;
      line += ' ';
    } else if (char === '\n' && depth === 0) {
      lines.push(line);
      line = '';
    } else {
      depth = Math.max(0, depth + ('([{'.includes(char) ? 1 : ')]}'.includes(char) ? -1 : 0));
      line += char === '\n' ? ' ' : char;
    }
  }
  lines.push(line);
  // A compound statement's body may follow its colon on the same line, as in `try: import x`
  return lines.flatMap((text) => text.split(';')).flatMap((text) => text.split(/:(?=\s*(?:import|from)\s)/)).map((text) => text.trim());
}
