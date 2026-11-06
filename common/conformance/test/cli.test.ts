import { dirname, join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { type Command, COMMAND, main, TARGETS, UsageError } from '../src/cli.ts';
import { BridgeCorePyodideTarget } from '../src/encoder/bridge-core-pyodide-target.ts';
import { BridgeCoreTarget } from '../src/encoder/bridge-core-target.ts';
import { loadEncoderVectors } from '../src/encoder/vectors.ts';
import { DEFAULT_FIXTURES } from '../src/fixtures.ts';
import { functionService } from './fake-function-service.ts';
import { FakeTarget, fail, fixturesDir, ok, VectorReplay } from './fake-target.ts';

const dir = fixturesDir({
  '1.req.a.S.M.json': {}, '1.resp.json': { x: 1 },
  '2.req.a.S.M.json': {}, '2.resp.json': { x: 1 },
  'enterprise-only.json': { 2: 'enterprise' },
});

function command(reply = ok({ x: 1 })) {
  const log: string[] = [];
  const made: object[] = [];
  const target = new FakeTarget(() => reply);
  const exec = (...argv: string[]) => main(argv, { targets: { fake: (options) => (made.push(options), target) } },
    (line) => void log.push(line), dirname(dir));
  return { exec, log, made, target };
}

describe('main', () => {
  it('runs the fixtures and exits 0 when they pass', async () => {
    const { exec, log } = command();
    expect(await exec('--target', 'fake', '--fixtures', dir)).toBe(0);
    expect(log.at(-1)).toBe('All 2 tests were Ok!');
  });

  it('exits 1 when a fixture fails', async () => {
    const { exec, log } = command(fail(13));
    expect(await exec('--target', 'fake', '--fixtures', dir)).toBe(1);
    expect(log.at(-1)).toBe('There were 2/2 errors, in tests 1 2');
  });

  it('takes fixture numbers, a relative folder and --skip-enterprise-only', async () => {
    const { exec, target } = command();
    expect(await exec('--target', 'fake', '--fixtures', dir.split('/').at(-1)!, '--skip-enterprise-only', '1', '2')).toBe(0);
    expect(target.calls).toHaveLength(1);
  });

  it('passes --smoke to the run', async () => {
    const { exec, target } = command();
    const smokeDir = fixturesDir({ '1.req.a.S.Get.json': {}, '2.req.a.S.Put.json': {}, 'smoke.json': { 1: 'a read' } });
    expect(await exec('--target', 'fake', '--fixtures', smokeDir, '--smoke')).toBe(0);
    expect(target.calls.map((c) => c.method)).toEqual(['a.S/Get']);
  });

  it('exits 2 for bad arguments', async () => {
    const { exec, log } = command();
    expect(await exec('--target', 'nope')).toBe(2);
    expect(log).toEqual(['Unknown target nope: use fake']);
    expect(await exec('--bogus')).toBe(2);
    expect(await exec('--target', 'fake', '--address', 'gw:1')).toBe(2);
  });

  it('runs the engine vectors, with vector names and --runs', async () => {
    const log: string[] = [];
    const target = new VectorReplay();
    const exec = (...argv: string[]) => main(argv, { targets: { fake: () => target } }, (line) => void log.push(line));
    expect(await exec('--target', 'fake', '--vectors', 'engine', '--runs', '2', 'compute-chain', 'cycles-none')).toBe(0);
    expect(target.setups.map((s) => s.name)).toEqual(['compute-chain', 'cycles-none']);
    expect(target.calls).toHaveLength(4);
    expect(log.at(-1)).toBe('All 2 vectors were Ok!');
  });

  it('exits 2 for bad vector arguments', async () => {
    const { exec, log } = command();
    expect(await exec('--target', 'fake', '--vectors', 'nope')).toBe(2);
    expect(await exec('--target', 'fake', '--vectors', 'engine', '--runs', '0')).toBe(2);
    expect(await exec('--target', 'fake', '--record')).toBe(2);
    expect(await exec('--target', 'fake', '--vectors', 'encoder', '--runs', '2')).toBe(2);
    expect(await exec('--target', 'fake', '--vectors', 'engine', '--known', 'k.json')).toBe(2);
    expect(await exec('--target', 'fake', '--vectors-dir', 'v')).toBe(2);
    expect(await exec('--target', 'fake', '--smoke', '1')).toBe(2);
    expect(await exec('--target', 'fake', '--smoke', '--vectors', 'engine')).toBe(2);
    expect(log).toEqual([
      'Unknown vectors nope: use engine or encoder',
      '--runs must be a whole number from 1, not 0',
      '--runs and --record need --vectors engine',
      '--runs and --record need --vectors engine',
      '--known needs --vectors encoder',
      '--vectors-dir needs --vectors',
      '--smoke runs the fixtures in smoke.json: leave out --vectors and fixture numbers',
      '--smoke runs the fixtures in smoke.json: leave out --vectors and fixture numbers',
    ]);
  });

  it('exits 1 when the folder is missing', async () => {
    const { exec, log } = command();
    expect(await exec('--target', 'fake', '--fixtures', '/no/such/fixtures')).toBe(1);
    expect(log).toEqual(['Missing directory: /no/such/fixtures']);
  });

  it('has the bridge-core targets, the first the default, and the shared fixtures', async () => {
    const log: string[] = [];
    const root = join(DEFAULT_FIXTURES, '..', '..', '..');
    expect(await main(['--help'], COMMAND, (line) => void log.push(line), root)).toBe(0);
    expect(log[0]).toContain('--target <name>          bridge-core or bridge-core-pyodide (default: bridge-core)');
    expect(log[0]).toContain(`--fixtures <dir>         the fixtures folder (default: ${relative(root, DEFAULT_FIXTURES)})`);
    expect(Object.keys(COMMAND.targets)).toEqual(Object.keys(TARGETS));
    expect(TARGETS['bridge-core']({ log: () => {} })).toBeInstanceOf(BridgeCoreTarget);
    expect(TARGETS['bridge-core-pyodide']({ log: () => {} })).toBeInstanceOf(BridgeCorePyodideTarget);
  });
});

describe("a command's own targets and options", () => {
  type Options = { address?: string; token?: string };
  const target = new FakeTarget(() => ok({ x: 1 }));
  const made: (Options & { log: unknown })[] = [];
  const read: string[] = [];
  const mine: Command<Options> = {
    targets: { mine: (options) => (made.push(options), target), fake: () => target },
    options: { address: { type: 'string' }, token: { type: 'string' } },
    help: '  --address <a>            where it is',
    read: (values, { smoke, cwd }) => {
      read.push(`${smoke} ${cwd}`);
      if (values.address === 'bad') throw new UsageError('--address is bad');
      if (values.token === 'fails') throw new Error("the token didn't come");
      return { address: values.address as string | undefined, token: values.token as string | undefined };
    },
    fixtures: dir,
  };
  const exec = (log: string[], ...argv: string[]) => main(argv, mine, (line) => void log.push(line), '/where');

  it('makes the first target, by default, with what read() makes of the options, in the command\'s folder', async () => {
    made.length = 0;
    const log: string[] = [];
    expect(await exec(log, '--address', 'gw:1', '--token', 't')).toBe(0);
    expect(made).toMatchObject([{ address: 'gw:1', token: 't' }]);
    expect(log[0]).toBe(`Running all tests in: ${dir}`);
    expect(read.at(-1)).toBe('false /where');
  });

  it('exits 2 when read() refuses an option, and 1 when it fails, before making the target', async () => {
    made.length = 0;
    const log: string[] = [];
    expect(await exec(log, '--address', 'bad')).toBe(2);
    expect(await exec(log, '--token', 'fails', '--smoke')).toBe(1);
    expect(log).toEqual(['--address is bad', "the token didn't come"]);
    expect(read.at(-1)).toBe('true /where');
    expect(made).toEqual([]);
  });

  it('lists the targets and the options in the help', async () => {
    const log: string[] = [];
    expect(await exec(log, '--help')).toBe(0);
    expect(log[0]).toContain('--target <name>          mine or fake (default: mine)');
    expect(log[0]).toContain('  --smoke                  run only the fixtures in <dir>/smoke.json\n  --address <a>            where it is\n');
  });
});

describe('main with the encoder vectors', () => {
  it('runs the encoder vectors with --vectors encoder, with the known failures of the target\'s bridge', async () => {
    const vectors = loadEncoderVectors();
    const log: string[] = [];
    const exec = (...argv: string[]) => main(argv, { targets: { fake: () => functionService(vectors) } }, (line) => void log.push(line), dirname(dir));
    expect(await exec('--target', 'fake', '--vectors', 'encoder', '--known', '/no/such/known.json', 'scalars')).toBe(0);
    expect(log).toContain('Known failures: /no/such/known.json (none)');
    expect(log.at(-1)).toMatch(/^All \d+ checks were Ok!$/);
    log.length = 0;
    // faasd-worker's own known failures by default, which may be none
    expect(await exec('--target', 'fake', '--vectors', 'encoder', 'scalars/int')).toBe(0);
    expect(log[1]).toMatch(/Known failures: .*vectors\/encoder\/known\/faasd-worker\.json( \(none\))?$/);
    log.length = 0;
    // a known failure that passes against the canned answers fails no run
    // The issue goes in the expectation from quotes, which the public repo's export doesn't rewrite (oss-export)
    const issue = '#323';
    const known = join(fixturesDir({ 'faasd-worker.json': { 'timestamps/timestamp-nanos': { decode: issue } } }), 'faasd-worker.json');
    expect(await exec('--target', 'fake', '--vectors', 'encoder', '--known', known, 'timestamps/timestamp-nanos')).toBe(0);
    expect(log).toContain(`It passes, but it's listed as a known failure, ${issue}: remove it from faasd-worker.json`);
  });

  it('closes the target once the run is over', async () => {
    const closed: string[] = [];
    const target = Object.assign(functionService(loadEncoderVectors()), { close: () => void closed.push('vectors') });
    expect(await main(['--target', 'fake', '--vectors', 'encoder', 'scalars/int'], { targets: { fake: () => target } }, () => {})).toBe(0);
    const failing = Object.assign(new FakeTarget(() => fail(14, 'unavailable')), { close: async () => void closed.push('failed') });
    expect(await main(['--target', 'fake', '--vectors', 'encoder', 'nope'], { targets: { fake: () => failing } }, () => {})).toBe(1);
    expect(closed).toEqual(['vectors', 'failed']);
  });

  it('exits 1 when an encoder vector fails, and takes --vectors-dir', async () => {
    const { exec, log } = command(fail(14, 'unavailable'));
    expect(await exec('--target', 'fake', '--vectors', 'encoder', 'scalars/int')).toBe(1);
    expect(log.at(-1)).toBe('There were 2/2 errors, in scalars/int decode, scalars/int encode');
    expect(await exec('--target', 'fake', '--vectors', 'encoder', 'nope')).toBe(1);
    expect(log.at(-1)).toBe('No vectors match nope');
    const vectorsDir = fixturesDir({ 'mine.json': [{ name: 'int', about: 'an int', dataType: { scalar: 'INT' }, native: { kind: 'int', value: 1 } }] });
    const lines: string[] = [];
    const service = functionService(loadEncoderVectors(vectorsDir));
    expect(await main(['--target', 'fake', '--vectors', 'encoder', '--vectors-dir', vectorsDir], { targets: { fake: () => service } }, (line) => void lines.push(line))).toBe(0);
    expect(lines).toContain(`Running all encoder vectors in: ${vectorsDir}`);
    expect(lines).toContain(`Known failures: ${vectorsDir}/known/faasd-worker.json (none)`);
  });
});
