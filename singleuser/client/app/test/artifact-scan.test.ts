// The artifact scan: over a fixture repo's enterprise names and files, it finds each kind of term,
// inside zips and wheels too, and skips the .br files, the shared names and the user libraries'
// READMEs; it hides ARTIFACT_SCAN_TERMS' terms; and the plugin fails a build that writes one. The
// shared names are what the monoserver's router serves and a runtime worker speaks. The real
// release is test/pyodide/release.test.ts's.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { WORKER_METHODS } from '@microquant/contracts/runtime-worker';
import { createRouter } from '@microquant/monoserver/router';
import { strToU8, zipSync } from 'fflate';
import { build, createLogger } from 'vite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  artifactScan, enterpriseProtoNames, hasEnterpriseNames, scanFolder, scanTerms, scanText, SHARED_NAMES, termsRead, variableCount, variableTerms, type Hit,
} from '../vite/artifact-scan.ts';

let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'artifact-scan-'));
  // An enterprise package, and the types and services of an enterprise file in the shared package mq.shared
  write('common/contracts/enterprise-names.txt', '# The enterprise names\nmq.billing\nmq.shared.AdminService\nmq.shared.AdminThing\n');
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

function write(path: string, contents: string | Uint8Array) {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), contents);
}

const terms = (variable = '') => scanTerms({ root, variable });
const found = (text: string, variable?: string) => scanText('app.js', text, terms(variable)).map(({ kind, term }) => `${kind}: ${term}`);

describe('the terms', () => {
  it("are the enterprise files' packages, and their types and services in a shared package", () => {
    expect(enterpriseProtoNames(root)).toEqual(['mq.billing', 'mq.shared.AdminService', 'mq.shared.AdminThing']);
  });

  it('are none where the repo has no list of enterprise names', () => {
    const bare = mkdtempSync(join(tmpdir(), 'artifact-scan-bare-'));
    try {
      expect(enterpriseProtoNames(bare)).toEqual([]);
      expect(scanTerms({ root: bare, variable: '' }).map(({ kind }) => kind)).not.toContain('a name from an enterprise proto file');
      expect(scanText('a.js', 'mq.billing and plain text', scanTerms({ root: bare, variable: '' }))).toEqual([]);
    } finally {
      rmSync(bare, { recursive: true, force: true });
    }
  });

  it.skipIf(!hasEnterpriseNames())('hold the real list, where the repo has it', () => {
    // A guard on the guard, on the real list: the enterprise packages, and faasd_cluster's services
    expect(enterpriseProtoNames()).toEqual(expect.arrayContaining([
      'mq.cluster_interface', 'mq.ats', 'mq.query', 'mq.authorizations', 'mq.object_store', 'mq.ai_chat',
      'mq.faasd.FunctionService', 'mq.faasd.WorkerService', 'mq.settings.OrgSettings',
    ]));
  });

  it('find the names, with what follows them, but not the shared ones or longer names', () => {
    expect(found('"mq.billing" "mq.billing.Invoice" type.googleapis.com/mq.billing.BillingService/Charge')).toEqual([
      'a name from an enterprise proto file: mq.billing',
      'a name from an enterprise proto file: mq.billing.Invoice',
      'a name from an enterprise proto file: mq.billing.BillingService/Charge',
    ]);
    expect(found('`${"mq.shared.AdminService"}/Get` mq.shared.AdminThing.Nested')).toEqual([
      'a name from an enterprise proto file: mq.shared.AdminService',
      'a name from an enterprise proto file: mq.shared.AdminThing.Nested',
    ]);
    expect(found('mq.shared.Thing mq.billings xmq.billing a.mq.billing mq.shared.AdminThings')).toEqual([]);
  });

  it("find the multi-user edition's buckets, domain and sign-in, and the enterprise paths", () => {
    expect(found('"_Authorizations" "_AdminLogs" "_AuthorizationsX" ops@microquant.io OPS@MICROQUANT.IO microquant.io')).toEqual([
      'a multi-user bucket: _Authorizations',
      'a multi-user bucket: _AdminLogs',
      "the multi-user edition's domain: @microquant.io",
      "the multi-user edition's domain: @MICROQUANT.IO",
    ]);
    expect(found('X-Goog-IAP-JWT-Assertion x-goog-authenticated-user-email /_gcp_iap/session_refresher ?gcp-iap-mode=GCIP_SIGNOUT https://identitytoolkit.googleapis.com/v1')).toEqual([
      "IAP's or GCIP's sign-in: X-Goog-IAP-JWT-Assertion",
      "IAP's or GCIP's sign-in: x-goog-authenticated-user-email",
      "IAP's or GCIP's sign-in: _gcp_iap",
      "IAP's or GCIP's sign-in: gcp-iap-mode",
      "IAP's or GCIP's sign-in: GCIP_SIGNOUT",
      "IAP's or GCIP's sign-in: identitytoolkit.googleapis.com",
    ]);
    expect(found('"../../multiuser/studio/src/main.tsx" singleuser/app')).toEqual(['an enterprise path: multiuser/']);
  });

  it("find ARTIFACT_SCAN_TERMS' whole words, whatever their case, and hide them", () => {
    expect(variableTerms(' Acme Corp, ,\nhost.internal.example \n proj-123 ')).toEqual(['Acme Corp', 'host.internal.example', 'proj-123']);
    const variable = 'Acme Corp,host.internal.example\nproj-123';
    expect(variableCount(terms(variable))).toBe(3);
    expect(variableCount(terms())).toBe(0);
    expect(termsRead(3)).toBe('The artifact scan read 3 terms from ARTIFACT_SCAN_TERMS.');
    const hits = scanText('app.js', 'for ACME CORP, at https://api.host.internal.example/x; Acme Corporation, proj-1234', terms(variable));
    expect(hits).toEqual([
      { file: 'app.js', kind: 'ARTIFACT_SCAN_TERMS', term: 'term 1', context: 'for [term 1], at https://api.host.internal.example/x' },
      { file: 'app.js', kind: 'ARTIFACT_SCAN_TERMS', term: 'term 2', context: 'for ACME CORP, at https://api.[term 2]/x; Acme Corporation, proj-1234' },
    ]);
  });

  it('give the text around a hit on one line', () => {
    const [hit] = scanText('a.js', `${'x'.repeat(60)}\n\t"_AdminLogs"\u0000${'y'.repeat(60)}`, terms());
    expect(hit!.context).toBe(`${'x'.repeat(37)} "_AdminLogs".${'y'.repeat(38)}`);
  });
});

describe('the shared names', () => {
  const real = scanTerms({ variable: '' });
  const names = (by: string) => SHARED_NAMES.filter((name) => name.by === by).map(({ name }) => name);

  // This one and the next need the real list of enterprise names, which only a repo with the multi-user edition has
  it.skipIf(!hasEnterpriseNames())("are allowed, and every other name of an enterprise file isn't", () => {
    expect(scanText('a.js', '"mq.ai_chat" "mq.ai_chat.AiChatService/AskQuestion" "mq.faasd.WorkerService"', real)).toEqual([]);
    expect(scanText('a.js', '"mq.ai_chat.AiChatService/DeleteThread" "mq.ai_chat.Thread"', real).map(({ term }) => term)).toEqual([
      'mq.ai_chat.AiChatService/DeleteThread',
      'mq.ai_chat.Thread',
    ]);
  });

  it.skipIf(!hasEnterpriseNames())("are exactly the router's methods from enterprise files, and their services", () => {
    const enterprise = (method: string) => scanText('router', method, real).length > 0 || SHARED_NAMES.some(({ name }) => name === method);
    const served = createRouter().methods.filter(enterprise);
    const methods = names('monoserver').filter((name) => name.includes('/'));
    expect(methods.sort()).toEqual(served.sort());
    expect(names('monoserver').filter((name) => !name.includes('/')).sort()).toEqual(
      [...new Set(methods.map((method) => method.split('/')[0]!)), 'mq.ai_chat', 'mq.cluster_interface.RuntimeEnvironmentDetailsList'].sort(),
    );
  });

  it("are a runtime worker's methods and their service", () => {
    expect(names('runtime worker').sort()).toEqual(['mq.faasd.WorkerService', ...WORKER_METHODS].sort());
  });

  it('each name a README row', () => {
    for (const { name, row } of SHARED_NAMES) expect(row, name).toMatch(/README\.md, /);
  });
});

/** A wheel, or any zip, with these files. */
const zip = (files: Record<string, string>) => zipSync(Object.fromEntries(Object.entries(files).map(([name, text]) => [name, strToU8(text)])));
const where = (hits: Hit[]) => hits.map(({ file, term }) => `${file}: ${term}`);

describe('scanFolder', () => {
  it('reads every file, those inside zips and wheels too, but not the .br files', () => {
    write('out/index.html', '<script src="/assets/index.js"></script>');
    write('out/assets/index.js', 'fetch("/_gcp_iap/session_refresher")');
    write('out/assets/index.js.br', 'mq.billing');
    write('out/assets/index.js.map', '{}');
    write('out/icon.png', new Uint8Array([0x89, ...strToU8('_AdminLogs'), 0]));
    // Not a zip, so read as it is
    write('out/notes.zip', 'see ops@microquant.io');
    write('out/pyodide/python_stdlib.zip', zip({ 'lib/mod.py': 'BUCKET = "_Authorizations"', 'lib/': '' }));
    write('out/pyodide/thing-1.0-py3-none-any.whl', zip({ 'thing/__init__.py': 'SERVICE = "mq.billing.BillingService"', 'thing-1.0.dist-info/METADATA': 'See multiuser/dev/README.md' }));
    const scan = scanFolder(join(root, 'out'), terms());
    expect(scan.files).toBe(7);
    expect(where(scan.hits)).toEqual([
      'assets/index.js: _gcp_iap',
      'assets/index.js.map: assets/index.js.map',
      'icon.png: _AdminLogs',
      'notes.zip: @microquant.io',
      'pyodide/python_stdlib.zip!lib/mod.py: _Authorizations',
      'pyodide/thing-1.0-py3-none-any.whl!thing-1.0.dist-info/METADATA: multiuser/',
      'pyodide/thing-1.0-py3-none-any.whl!thing/__init__.py: mq.billing.BillingService',
    ]);
    expect(scan.hits[1]).toMatchObject({ kind: 'a source map' });
  });

  it("allows the enterprise paths in the user libraries' READMEs, in their wheels' METADATA only", () => {
    const readme = 'Run `multiuser/dev/brickcheck.py` from the monorepo';
    write('out/pyodide/microquant_examples-0.1.0-py3-none-any.whl', zip({ 'microquant_examples-0.1.0.dist-info/METADATA': readme, 'examples/feeds.py': '# multiuser/faasd-worker' }));
    write('out/pyodide/microquant_brickutils-0.1.0-py3-none-any.whl', zip({ 'microquant_brickutils-0.1.0.dist-info/METADATA': `${readme}, "_AdminLogs"` }));
    expect(where(scanFolder(join(root, 'out'), terms()).hits)).toEqual([
      'pyodide/microquant_brickutils-0.1.0-py3-none-any.whl!microquant_brickutils-0.1.0.dist-info/METADATA: _AdminLogs',
      'pyodide/microquant_examples-0.1.0-py3-none-any.whl!examples/feeds.py: multiuser/',
    ]);
  });
});

describe("Firebase Auth's endpoints", () => {
  it("are allowed in Firebase's own chunk only, and IAP's names are not", () => {
    const sdk = 'apiHost:"identitytoolkit.googleapis.com",tokenApiHost:"securetoken.googleapis.com"';
    expect(scanText('assets/firebase-auth-Ab1_c-2D.js', sdk, terms())).toEqual([]);
    expect(scanText('assets/firebase-auth-Ab1_c-2D.js', '"x-goog-iap-jwt-assertion"', terms()).map(({ term }) => term)).toEqual(['x-goog-iap-jwt-assertion']);
    for (const file of ['assets/index-Ab1c2D3e.js', 'assets/account-sign-in-Ab1c2D3e.js', 'firebase-auth-Ab1c2D3e.js.map', 'assets/firebase-auth-Ab1c2D3e.css']) {
      expect(scanText(file, sdk, terms()).map(({ term }) => term), file).toEqual(['identitytoolkit.googleapis.com', 'securetoken.googleapis.com']);
    }
  });
});

describe('the plugin', () => {
  /** Builds `source` into out/ with the plugin, and gives what the build logged. */
  async function buildApp(source: string, variable = '') {
    write('app/main.js', source);
    const logged: string[] = [];
    const logger = createLogger('info');
    logger.info = (message) => void logged.push(message);
    await build({
      root: join(root, 'app'),
      configFile: false,
      customLogger: logger,
      plugins: [artifactScan({ root, variable })],
      build: { outDir: join(root, 'out'), emptyOutDir: true, minify: false, lib: { entry: 'main.js', formats: ['es'], fileName: () => 'main.js' } },
    });
    return logged;
  }

  it('passes a build with nothing to find, and says how many terms ARTIFACT_SCAN_TERMS gave', async () => {
    expect(await buildApp('export const greeting = "hello";', 'Acme,Initech')).toContain('The artifact scan read 2 terms from ARTIFACT_SCAN_TERMS.');
  });

  it('fails a build that writes a term, naming the file, the term and the text around it', async () => {
    const built = buildApp('export const method = "mq.billing.BillingService/Charge";');
    await expect(built).rejects.toThrow(/holds text that the single-user edition must not ship/);
    await expect(built).rejects.toThrow(/main\.js: a name from an enterprise proto file, mq\.billing\.BillingService\/Charge: \.\.\..*var method = "mq\.billing\.BillingService\/Charge"; export \{ method \}; \.\.\./);
  });

  it('hides the terms from ARTIFACT_SCAN_TERMS', async () => {
    const built = buildApp('export const customer = "Initech";', 'Acme,Initech');
    await expect(built).rejects.toThrow(/main\.js: ARTIFACT_SCAN_TERMS, term 2: \.\.\..*var customer = "\[term 2\]"; export \{ customer \}; \.\.\./);
    await expect(built).rejects.not.toThrow(/Initech/);
  });
});
