import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FIXTURES, enterpriseOnly, isRead, loadFixture, parseRequestName, requestFiles, substituteSources,
} from '../src/fixtures.ts';
import { fixturesDir } from './fake-target.ts';

describe('requestFiles', () => {
  it('finds the shared requests in numeric order', () => {
    const files = requestFiles(DEFAULT_FIXTURES);
    expect(files[0]).toBe('27.req.mq.object_store.SimpleObjectStore.PutObject.json');
    const numbers = files.map((f) => Number(f.split('.')[0]));
    expect(numbers).toEqual([...numbers].sort((a, b) => a - b));
    expect(files.every((f) => f.includes('.req.') && f.endsWith('.json'))).toBe(true);
  });

  it('sorts by number, not by text', () => {
    const dir = fixturesDir({ '100.req.a.B.json': {}, '9.req.a.B.json': {}, '10.req.a.B.json': {}, '10.resp.json': {}, '9.req.x.py': '' });
    expect(requestFiles(dir)).toEqual(['9.req.a.B.json', '10.req.a.B.json', '100.req.a.B.json']);
  });
});

describe('parseRequestName', () => {
  it('reads the number and method', () => {
    expect(parseRequestName('41.req.mq.faasd.FunctionService.SaveTmpFunction.json'))
      .toEqual({ n: '41', method: 'mq.faasd.FunctionService/SaveTmpFunction' });
  });
});

describe('substituteSources', () => {
  it('replaces function_code.code with the file, without its trailing newlines', () => {
    const dir = fixturesDir({ '1.req.f.py': 'def f():\n    return 1\n\n\n' });
    expect(substituteSources({ function_code: { code: { source: '1.req.f.py' }, function_id: 'f' } }, '1', dir))
      .toEqual({ function_code: { code: 'def f():\n    return 1', function_id: 'f' } });
  });

  it('falls back to code, then leaves the request alone', () => {
    const dir = fixturesDir({ '1.req.f.py': 'x = 1\n', '1.req.empty.py': '\n\n' });
    expect(substituteSources({ code: { source: '1.req.f.py' } }, '1', dir)).toEqual({ code: 'x = 1' });
    expect(substituteSources({ function_code: { code: { source: '1.req.empty.py' } }, code: { source: '1.req.f.py' } }, '1', dir))
      .toEqual({ function_code: { code: { source: '1.req.empty.py' } }, code: 'x = 1' });
    for (const source of ['2.req.f.py', '1.req.missing.py', '1.req.f.txt', '1.req.py']) {
      expect(substituteSources({ code: { source } }, '1', dir)).toEqual({ code: { source } });
    }
  });

});

describe('loadFixture', () => {
  it('reads the companion files', () => {
    const dir = fixturesDir({
      '7.req.a.S.M.json': { x: 1 }, '7.resp.json': { y: 2 }, '7.filter.jq': '.', '7.user': ' user@example.com\n',
      '8.req.a.S.M.json': {}, '8.err.json': { code: 5 },
    });
    expect(loadFixture(dir, '7.req.a.S.M.json')).toEqual({
      n: '7', method: 'a.S/M', file: '7.req.a.S.M.json', request: { x: 1 }, response: { y: 2 },
      filter: join(dir, '7.filter.jq'), user: { email: 'user@example.com' },
    });
    expect(loadFixture(dir, '8.req.a.S.M.json')).toEqual({ n: '8', method: 'a.S/M', file: '8.req.a.S.M.json', request: {}, error: { code: 5 } });
  });

  it('substitutes the mq-init sources', () => {
    const request = loadFixture(DEFAULT_FIXTURES, '41.req.mq.faasd.FunctionService.SaveTmpFunction.json').request as {
      function_code: { code: unknown };
    };
    expect(request.function_code.code).toBe(readFileSync(join(DEFAULT_FIXTURES, '41.req.echo.py'), 'utf8').replace(/\n+$/, ''));
  });
});

describe('isRead', () => {
  it('takes Get, List and Find calls, and Compute', () => {
    for (const method of ['a.S/GetFunction', 'a.S/ListObjects', 'a.S/FindCycles', 'a.S/Compute', 'mq.dag.DagService/Compute']) {
      expect(isRead(method)).toBe(true);
    }
    for (const method of ['a.S/PutObject', 'a.S/SaveTmpFunction', 'a.S/DeleteObject', 'a.S/ValidateSyntax', 'a.S/Getaway', 'a.S/ComputeAsync']) {
      expect(isRead(method)).toBe(false);
    }
  });
});

describe('enterpriseOnly', () => {
  it('lists the fixtures in <dir>/enterprise-only.json, with their reasons', () => {
    expect(enterpriseOnly(fixturesDir({ '1.req.a.S.M.json': {}, 'enterprise-only.json': { 1: 'orgs' } }))).toEqual({ 1: 'orgs' });
  });

  it('lists none without the file, as in the shared fixtures, which are only fixtures', () => {
    expect(enterpriseOnly(fixturesDir({ '1.req.a.S.M.json': {} }))).toEqual({});
    expect(enterpriseOnly(DEFAULT_FIXTURES)).toEqual({});
    expect(readdirSync(DEFAULT_FIXTURES).filter((file) => !/^\d+\./.test(file))).toEqual([]);
  });
});
