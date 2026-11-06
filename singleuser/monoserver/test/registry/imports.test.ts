// The imports of a git library's brick: the modules its code imports, read from its
// text, and the refusal of one that imports another brick library.

import { Code, RpcError } from '@microquant/contracts/rpc';
import { describe, expect, it } from 'vitest';
import { checkImports, importedModules } from '../../src/registry/imports.ts';

describe('importedModules', () => {
  it('reads plain and from imports, at any depth, with their dotted names', () => {
    const code = [
      'import math, os.path as p', 'from rates.fx import rate', 'import  pandas . io', '',
      'def handle(x):', '    import numpy as np', '    from scipy import (', '        stats,', '        optimize,', '    )',
      '    try: import yfinance', '    except ImportError: pass', '    import json; import csv', '    from email \\', '        import message',
      '    return x',
    ].join('\n');
    expect(importedModules(code)).toEqual(['math', 'os.path', 'rates.fx', 'pandas.io', 'numpy', 'scipy', 'yfinance', 'json', 'csv', 'email']);
  });

  it('leaves out relative imports, and what strings and comments say', () => {
    const code = [
      'from . import table', 'from ..fx import rate', '# import secret', 'TEXT = "import hidden"', "OTHER = 'from hidden import x'",
      '"""', 'import docs', 'from docs import page', '"""', "NAME = f'{1}' # import commented", 'import kept', '',
    ].join('\n');
    expect(importedModules(code)).toEqual(['kept']);
  });

  it("ends a string that isn't closed at its line's end", () => {
    expect(importedModules("x = 'open\nimport after\n")).toEqual(['after']);
  });
});

describe('checkImports', () => {
  const imports = { library: 'rates', refused: ['models', 'rates', 'workspace'] };

  it("refuses another brick library's module, naming the brick, the module and the library", () => {
    let thrown: unknown;
    try {
      checkImports('github.com/acme/rates/fx.convert', 'from models.ols import fit\n', imports);
    } catch (err) {
      thrown = err;
    }
    expect(thrown).toBeInstanceOf(RpcError);
    expect(thrown).toMatchObject({
      code: Code.FAILED_PRECONDITION,
      message: "github.com/acme/rates/fx.convert imports models.ols, of the brick library models: a git library's brick imports only its own library, rates, and the runtime's packages",
    });
  });

  it("allows its own library, the runtime's packages, and a module whose name only starts like a library's", () => {
    expect(() => checkImports('b', 'import rates.fx\nimport pandas\nimport modelsx\nfrom examples import math\n', imports)).not.toThrow();
  });
});
