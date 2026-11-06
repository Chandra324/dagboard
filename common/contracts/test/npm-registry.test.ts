// Downloading a widget package from npm's registry, over a fake registry: a package by
// its name, at its latest or an exact version, checked against the registry's SHA-512; and the
// refusals of a name or version npm doesn't spell so, a package or version the registry hasn't, a
// tarball that isn't the registry's, has no SHA-512, isn't the one it names or is too large, and a
// registry that can't be reached or fails. With the channel check, against a fake
// Sigstore's trusted root (provenance-testing.ts): a package from an allowed scope or maintainer
// with valid provenance, and the refusals of one from another publisher, with no or another
// tarball's provenance, or both, before its tarball is asked for, and a fake Sigstore saved and
// restored, as the app's e2e uses it. And the name and version the user types, a package's npm:
// reference, and the publishers that may be allowed.

import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { downloadPackage, NpmRegistryError, type Fetch } from '../src/npm-registry.ts';
import { fakeSigstore, restoreSigstore, type SavedSigstore } from '../src/provenance-testing.ts';
import {
  allowedPublisher, isPublisher, MAX_PACKAGE_BYTES, npmRef, NPM_REGISTRY, parsePackageRef, parsePackageSpec, WidgetPackageError, type AllowedPublisher,
} from '../src/widget-packages.ts';

const TARBALL = new Uint8Array([0x1f, 0x8b, 8, 0, 1, 2, 3]);
const integrity = (bytes: Uint8Array) => `sha512-${createHash('sha512').update(bytes).digest('base64')}`;
const TARBALL_URL = `${NPM_REGISTRY}/@acme/candlestick/-/candlestick-1.2.0.tgz`;

/** A version's document, as the registry answers it. */
const versionDocument = (changes: Record<string, unknown> = {}, dist: Record<string, unknown> = {}) => ({
  name: '@acme/candlestick',
  version: '1.2.0',
  dist: { tarball: TARBALL_URL, integrity: integrity(TARBALL), shasum: 'abc', ...dist },
  ...changes,
});

/** A registry that answers these URLs, with a 404 for any other, and the URLs asked for. */
function registry(answers: Record<string, () => Response>): { fetch: Fetch; asked: string[] } {
  const asked: string[] = [];
  const fetch: Fetch = async (url) => {
    asked.push(url);
    return answers[url]?.() ?? new Response('{"error":"Not found"}', { status: 404 });
  };
  return { fetch, asked };
}

const json = (body: unknown) => () => new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });
const bytes = (body: Uint8Array, headers: Record<string, string> = {}) => () => new Response(body as Uint8Array<ArrayBuffer>, { headers });

async function refusal(promise: Promise<unknown>): Promise<NpmRegistryError> {
  const err = await promise.then(() => undefined, (e: unknown) => e);
  expect(err).toBeInstanceOf(NpmRegistryError);
  return err as NpmRegistryError;
}

describe('a download from npm', () => {
  it('gets the latest version, or an exact one, and its tarball, checked against its SHA-512', async () => {
    const { fetch, asked } = registry({
      [`${NPM_REGISTRY}/@acme/candlestick/latest`]: json(versionDocument()),
      [`${NPM_REGISTRY}/@acme/candlestick/1.2.0`]: json(versionDocument()),
      [TARBALL_URL]: bytes(TARBALL),
    });
    const downloaded = await downloadPackage({ name: '@acme/candlestick' }, { fetch });
    expect(downloaded).toEqual({
      name: '@acme/candlestick', version: '1.2.0', tarball: TARBALL_URL, file: TARBALL, sha512: integrity(TARBALL).slice('sha512-'.length),
    });
    expect(await downloadPackage({ name: '@acme/candlestick', version: '1.2.0' }, { fetch })).toEqual(downloaded);
    expect(asked).toEqual([`${NPM_REGISTRY}/@acme/candlestick/latest`, TARBALL_URL, `${NPM_REGISTRY}/@acme/candlestick/1.2.0`, TARBALL_URL]);
  });

  it('takes the SHA-512 among other hashes', async () => {
    const { fetch } = registry({
      [`${NPM_REGISTRY}/@acme/candlestick/latest`]: json(versionDocument({}, { integrity: `sha1-abc= ${integrity(TARBALL)}` })),
      [TARBALL_URL]: bytes(TARBALL),
    });
    await expect(downloadPackage({ name: '@acme/candlestick' }, { fetch })).resolves.toMatchObject({ version: '1.2.0' });
  });

  it("refuses a name or version npm doesn't spell so, asking nothing", async () => {
    const { fetch, asked } = registry({});
    expect(await refusal(downloadPackage({ name: '@Acme/Candlestick' }, { fetch }))).toMatchObject({ reason: 'invalid' });
    expect(await refusal(downloadPackage({ name: '../etc' }, { fetch }))).toMatchObject({ reason: 'invalid' });
    expect(await refusal(downloadPackage({ name: '@acme/candlestick', version: '^1.2.0' }, { fetch }))).toMatchObject({ reason: 'invalid' });
    expect(asked).toEqual([]);
  });

  it("says when the registry hasn't the package, the version or the tarball", async () => {
    const { fetch } = registry({
      [`${NPM_REGISTRY}/@acme/candlestick/latest`]: json(versionDocument()),
    });
    expect(await refusal(downloadPackage({ name: '@acme/nothing' }, { fetch }))).toMatchObject({
      reason: 'missing', message: 'registry.npmjs.org has no package @acme/nothing',
    });
    expect(await refusal(downloadPackage({ name: '@acme/candlestick', version: '9.9.9' }, { fetch }))).toMatchObject({
      reason: 'missing', message: 'registry.npmjs.org has no package @acme/candlestick@9.9.9',
    });
    expect(await refusal(downloadPackage({ name: '@acme/candlestick' }, { fetch }))).toMatchObject({
      reason: 'missing', message: 'registry.npmjs.org has no tarball for @acme/candlestick@1.2.0',
    });
  });

  it("refuses a tarball that isn't the registry's, has no SHA-512, or isn't the one it names", async () => {
    const answer = (dist: Record<string, unknown>) => registry({
      [`${NPM_REGISTRY}/@acme/candlestick/latest`]: json(versionDocument({}, dist)),
      [TARBALL_URL]: bytes(TARBALL),
      'https://elsewhere.example.com/candlestick.tgz': bytes(TARBALL),
    }).fetch;
    expect(await refusal(downloadPackage({ name: '@acme/candlestick' }, { fetch: answer({ tarball: 'https://elsewhere.example.com/candlestick.tgz' }) }))).toMatchObject({
      reason: 'refused', message: "@acme/candlestick@1.2.0's tarball isn't on registry.npmjs.org, so the app doesn't download it",
    });
    expect(await refusal(downloadPackage({ name: '@acme/candlestick' }, { fetch: answer({ integrity: undefined }) }))).toMatchObject({
      reason: 'refused', message: "registry.npmjs.org gives no SHA-512 for @acme/candlestick@1.2.0's tarball, so the app can't check it",
    });
    expect(await refusal(downloadPackage({ name: '@acme/candlestick' }, { fetch: answer({ integrity: integrity(new Uint8Array([1])) }) }))).toMatchObject({
      reason: 'refused', message: "@acme/candlestick@1.2.0's tarball isn't the one registry.npmjs.org's SHA-512 names, so the app doesn't install it",
    });
  });

  it('drops a tarball larger than a package may be, by its length or as it comes', async () => {
    const big = new Uint8Array(MAX_PACKAGE_BYTES + 1);
    for (const tarball of [bytes(TARBALL, { 'Content-Length': String(MAX_PACKAGE_BYTES + 1) }), bytes(big)]) {
      const { fetch } = registry({ [`${NPM_REGISTRY}/@acme/candlestick/latest`]: json(versionDocument()), [TARBALL_URL]: tarball });
      expect(await refusal(downloadPackage({ name: '@acme/candlestick' }, { fetch }))).toMatchObject({
        reason: 'refused', message: `@acme/candlestick@1.2.0's tarball has more than the ${MAX_PACKAGE_BYTES} bytes a package may have`,
      });
    }
  });

  it("says when the registry can't be reached, fails, or answers for another package", async () => {
    const down: Fetch = async () => {
      throw new TypeError('Failed to fetch');
    };
    expect(await refusal(downloadPackage({ name: '@acme/candlestick' }, { fetch: down }))).toMatchObject({
      reason: 'unavailable', message: "The app couldn't reach registry.npmjs.org: Failed to fetch",
    });
    const failing = registry({ [`${NPM_REGISTRY}/@acme/candlestick/latest`]: () => new Response('', { status: 503, statusText: 'Service Unavailable' }) });
    expect(await refusal(downloadPackage({ name: '@acme/candlestick' }, { fetch: failing.fetch }))).toMatchObject({
      reason: 'unavailable', message: 'registry.npmjs.org answered 503 Service Unavailable',
    });
    const other = registry({ [`${NPM_REGISTRY}/@acme/candlestick/1.2.0`]: json(versionDocument({ version: '1.3.0' })) });
    expect(await refusal(downloadPackage({ name: '@acme/candlestick', version: '1.2.0' }, { fetch: other.fetch }))).toMatchObject({ reason: 'unavailable' });
  });

  it('reads from another registry, when given one', async () => {
    const mirror = 'https://npm.example.com';
    const tarball = `${mirror}/@acme/candlestick/-/candlestick-1.2.0.tgz`;
    const { fetch } = registry({
      [`${mirror}/@acme/candlestick/latest`]: json(versionDocument({}, { tarball })),
      [tarball]: bytes(TARBALL),
    });
    await expect(downloadPackage({ name: '@acme/candlestick' }, { fetch, registry: mirror })).resolves.toMatchObject({ tarball });
  });
});

describe("a download from npm with the channel check", () => {
  const ATTESTATIONS_URL = `${NPM_REGISTRY}/-/npm/v1/attestations/@acme/candlestick@1.2.0`;
  const allow = (...publishers: string[]): AllowedPublisher[] => publishers.map((publisher) => ({ channel: 'npm', publisher, added: '2026-10-21T10:00:00.000Z' }));
  const withAttestations = { attestations: { url: ATTESTATIONS_URL, provenance: { predicateType: 'https://slsa.dev/provenance/v1' } } };
  const maintained = { maintainers: [{ name: 'acme-bot', email: 'bot@acme.example.com' }] };

  /** A fake Sigstore's trusted root, its attestation of the tarball, and its attestation of another. */
  async function signed() {
    const sigstore = await fakeSigstore();
    const attest = (tarball: Uint8Array) => sigstore.attest({ name: '@acme/candlestick', version: '1.2.0', sha512: integrity(tarball).slice('sha512-'.length) });
    return { trustedRoot: sigstore.trustedRoot, answer: await attest(TARBALL), another: await attest(new Uint8Array([9])) };
  }

  it('gets a package from an allowed scope or maintainer, with its provenance', async () => {
    const { trustedRoot, answer } = await signed();
    const { fetch, asked } = registry({
      [`${NPM_REGISTRY}/@acme/candlestick/latest`]: json(versionDocument(maintained, withAttestations)),
      [ATTESTATIONS_URL]: json(answer),
      [TARBALL_URL]: bytes(TARBALL),
    });
    const downloaded = await downloadPackage({ name: '@acme/candlestick' }, { fetch, check: { publishers: allow('@other', '@acme'), trustedRoot } });
    expect(downloaded).toMatchObject({
      file: TARBALL,
      provenance: {
        repository: 'https://github.com/acme/candlestick',
        commit: 'a'.repeat(40),
        workflow: 'https://github.com/acme/candlestick/.github/workflows/release.yml@refs/tags/v1.2.0',
      },
      publisher: { channel: 'npm', publisher: '@acme' },
    });
    expect(asked).toEqual([`${NPM_REGISTRY}/@acme/candlestick/latest`, ATTESTATIONS_URL, TARBALL_URL]);
    await expect(downloadPackage({ name: '@acme/candlestick' }, { fetch, check: { publishers: allow('acme-bot'), trustedRoot } })).resolves.toMatchObject({
      publisher: { publisher: 'acme-bot' },
    });
  });

  it("reads the version's attestations as they're served, without checking them, when asked to", async () => {
    const { answer } = await signed();
    const { fetch, asked } = registry({
      [`${NPM_REGISTRY}/@acme/candlestick/1.2.0`]: json(versionDocument({}, withAttestations)),
      [ATTESTATIONS_URL]: json(answer),
      [TARBALL_URL]: bytes(TARBALL),
    });
    const downloaded = await downloadPackage({ name: '@acme/candlestick', version: '1.2.0' }, { fetch, attestations: true });
    expect(downloaded).toMatchObject({ file: TARBALL, attestations: answer });
    expect(downloaded).not.toHaveProperty('provenance');
    expect(asked).toEqual([`${NPM_REGISTRY}/@acme/candlestick/1.2.0`, ATTESTATIONS_URL, TARBALL_URL]);
    // A version with none has none, and without the option none are asked for
    const none = registry({ [`${NPM_REGISTRY}/@acme/candlestick/1.2.0`]: json(versionDocument()), [TARBALL_URL]: bytes(TARBALL) });
    expect(await downloadPackage({ name: '@acme/candlestick', version: '1.2.0' }, { fetch: none.fetch, attestations: true })).toHaveProperty('attestations', undefined);
    expect(await downloadPackage({ name: '@acme/candlestick', version: '1.2.0' }, { fetch })).not.toHaveProperty('attestations');
  });

  it("refuses one from a publisher that isn't allowed, or with no provenance, or another tarball's, before asking for its tarball", async () => {
    const { trustedRoot, answer, another } = await signed();
    const check = (fetch: Fetch, publishers = allow('@acme')) => downloadPackage({ name: '@acme/candlestick' }, { fetch, check: { publishers, trustedRoot } });
    const answering = (changes: Record<string, unknown>, dist: Record<string, unknown>, attestations?: unknown) => registry({
      [`${NPM_REGISTRY}/@acme/candlestick/latest`]: json(versionDocument(changes, dist)),
      ...(attestations !== undefined && { [ATTESTATIONS_URL]: json(attestations) }),
      [TARBALL_URL]: bytes(TARBALL),
    });

    const publisher = answering(maintained, withAttestations, answer);
    expect(await refusal(check(publisher.fetch, allow('@other', 'someone')))).toMatchObject({
      reason: 'refused', message: "@acme/candlestick@1.2.0 isn't from a publisher you allow: allow its scope, @acme, or a maintainer, acme-bot",
    });
    const none = answering(maintained, {});
    expect(await refusal(check(none.fetch))).toMatchObject({
      reason: 'refused', message: '@acme/candlestick@1.2.0 has no provenance attestation, which links a package to the repo and commit it was built from',
    });
    const missing = answering(maintained, withAttestations);
    expect(await refusal(check(missing.fetch))).toMatchObject({ reason: 'refused', message: expect.stringContaining('has no provenance attestation') });
    const forged = answering(maintained, withAttestations, another);
    expect(await refusal(check(forged.fetch))).toMatchObject({
      reason: 'refused', message: "@acme/candlestick@1.2.0's attestation is for another package or tarball",
    });
    const both = answering(maintained, {});
    expect(await refusal(check(both.fetch, []))).toMatchObject({
      reason: 'refused',
      message: "@acme/candlestick@1.2.0 isn't from a publisher you allow: allow its scope, @acme, or a maintainer, acme-bot; @acme/candlestick@1.2.0 has no provenance attestation, which links a package to the repo and commit it was built from",
    });
    for (const { asked } of [publisher, none, missing, forged, both]) {
      expect(asked).not.toContain(TARBALL_URL);
    }
  });

  it("refuses provenance against Sigstore's own trusted root that only a fake Sigstore signed", async () => {
    const { answer } = await signed();
    const { fetch } = registry({
      [`${NPM_REGISTRY}/@acme/candlestick/latest`]: json(versionDocument(maintained, withAttestations)),
      [ATTESTATIONS_URL]: json(answer),
      [TARBALL_URL]: bytes(TARBALL),
    });
    expect(await refusal(downloadPackage({ name: '@acme/candlestick' }, { fetch, check: { publishers: allow('@acme') } }))).toMatchObject({
      reason: 'refused', message: "@acme/candlestick@1.2.0's attestation is in a transparency log the trusted root doesn't have",
    });
  });

  it('gets one attested by a fake Sigstore saved as JSON and restored, against its trusted root', async () => {
    const saved = JSON.parse(JSON.stringify(await (await fakeSigstore()).save())) as SavedSigstore;
    const sigstore = await restoreSigstore(saved);
    const answer = await sigstore.attest({ name: '@acme/candlestick', version: '1.2.0', sha512: integrity(TARBALL).slice('sha512-'.length), commit: 'b'.repeat(40) });
    const { fetch } = registry({
      [`${NPM_REGISTRY}/@acme/candlestick/latest`]: json(versionDocument(maintained, withAttestations)),
      [ATTESTATIONS_URL]: json(answer),
      [TARBALL_URL]: bytes(TARBALL),
    });
    await expect(downloadPackage({ name: '@acme/candlestick' }, { fetch, check: { publishers: allow('@acme'), trustedRoot: saved.trustedRoot } })).resolves.toMatchObject({
      provenance: { repository: 'https://github.com/acme/candlestick', commit: 'b'.repeat(40) },
    });
    expect(sigstore.trustedRoot).toEqual(saved.trustedRoot);
  });

  it("refuses attestations that aren't on the registry, and says when it can't read them", async () => {
    const { trustedRoot } = await signed();
    const elsewhere = registry({
      [`${NPM_REGISTRY}/@acme/candlestick/latest`]: json(versionDocument(maintained, { attestations: { url: 'https://elsewhere.example.com/attestations' } })),
    });
    expect(await refusal(downloadPackage({ name: '@acme/candlestick' }, { fetch: elsewhere.fetch, check: { publishers: allow('@acme'), trustedRoot } }))).toMatchObject({
      reason: 'refused', message: "@acme/candlestick@1.2.0's attestations aren't on registry.npmjs.org, so the app doesn't read them",
    });
    const failing = registry({
      [`${NPM_REGISTRY}/@acme/candlestick/latest`]: json(versionDocument(maintained, withAttestations)),
      [ATTESTATIONS_URL]: () => new Response('', { status: 500, statusText: 'Internal Server Error' }),
    });
    expect(await refusal(downloadPackage({ name: '@acme/candlestick' }, { fetch: failing.fetch, check: { publishers: allow('@acme'), trustedRoot } }))).toMatchObject({
      reason: 'unavailable', message: 'registry.npmjs.org answered 500 Internal Server Error',
    });
  });

  it("verifies an org's own registry's provenance only when it serves one, when-attested", async () => {
    const OWN = 'https://npm.acme.example.com';
    const { trustedRoot, answer, another } = await signed();
    const own = (dist: Record<string, unknown>, attestations?: unknown) => registry({
      [`${OWN}/@acme/candlestick/latest`]: json(versionDocument(maintained, { tarball: `${OWN}/@acme/candlestick/-/candlestick-1.2.0.tgz`, ...dist })),
      ...(attestations !== undefined && { [`${OWN}/-/npm/v1/attestations/@acme/candlestick@1.2.0`]: json(attestations) }),
      [`${OWN}/@acme/candlestick/-/candlestick-1.2.0.tgz`]: bytes(TARBALL),
    });
    const attested = { attestations: { url: `${OWN}/-/npm/v1/attestations/@acme/candlestick@1.2.0` } };
    const check = (fetch: Fetch, publishers = allow('@acme')) =>
      downloadPackage({ name: '@acme/candlestick' }, { fetch, registry: OWN, check: { publishers, trustedRoot, provenance: 'when-attested' } });

    const none = await check(own({}).fetch);
    expect(none).toMatchObject({ file: TARBALL, publisher: { publisher: '@acme' } });
    expect(none.provenance).toBeUndefined();
    await expect(check(own(attested, answer).fetch)).resolves.toMatchObject({ provenance: { commit: 'a'.repeat(40) } });
    expect(await refusal(check(own(attested, another).fetch))).toMatchObject({
      reason: 'refused', message: "@acme/candlestick@1.2.0's attestation is for another package or tarball",
    });
    expect(await refusal(check(own({}).fetch, allow('@other')))).toMatchObject({
      reason: 'refused', message: expect.stringContaining("isn't from a publisher you allow"),
    });
    expect(await refusal(downloadPackage({ name: '@acme/candlestick' }, { fetch: own({}).fetch, registry: OWN, check: { publishers: allow('@acme'), trustedRoot } }))).toMatchObject({
      reason: 'refused', message: expect.stringContaining('has no provenance attestation'),
    });
  });
});

describe("a package's npm: reference and its publishers", () => {
  it('are `npm:<name>@<version>`, read back for an exact version only', () => {
    expect(npmRef({ name: '@acme/candlestick', version: '1.2.0' })).toBe('npm:@acme/candlestick@1.2.0');
    expect(parsePackageRef('npm:@acme/candlestick@1.2.0')).toEqual({ channel: 'npm', name: '@acme/candlestick', version: '1.2.0' });
    expect(parsePackageRef('npm:candlestick@2.0.0-beta.1')).toEqual({ channel: 'npm', name: 'candlestick', version: '2.0.0-beta.1' });
    for (const ref of ['@acme/candlestick@1.2.0', 'npm:@acme/candlestick', 'npm:@acme/candlestick@^1.2.0', 'pypi:candlestick==1.2.0', 'npm:Candlestick@1.2.0']) {
      expect(parsePackageRef(ref)).toBeUndefined();
    }
  });

  it("allow a package by its scope or a maintainer, and are spelt as npm spells them", () => {
    const publishers = (...names: string[]): AllowedPublisher[] => names.map((publisher) => ({ channel: 'npm', publisher, added: '' }));
    expect(allowedPublisher(publishers('@acme'), { name: '@acme/candlestick', maintainers: [] })?.publisher).toBe('@acme');
    expect(allowedPublisher(publishers('@acme'), { name: '@acmeco/candlestick', maintainers: [] })).toBeUndefined();
    expect(allowedPublisher(publishers('@acme'), { name: 'candlestick', maintainers: ['acme'] })).toBeUndefined();
    expect(allowedPublisher(publishers('acme-bot'), { name: 'candlestick', maintainers: ['someone', 'acme-bot'] })?.publisher).toBe('acme-bot');
    expect(['@acme', 'acme-bot', 'a.b_c'].every(isPublisher)).toBe(true);
    expect(['', '@', '@Acme', 'acme/bot', '@acme/candlestick', 'Acme'].some(isPublisher)).toBe(false);
  });
});

describe('the name and version the user types', () => {
  it('are a name, scoped or not, and an exact version, if any', () => {
    expect(parsePackageSpec(' @acme/candlestick ')).toEqual({ name: '@acme/candlestick' });
    expect(parsePackageSpec('@acme/candlestick@1.2.0')).toEqual({ name: '@acme/candlestick', version: '1.2.0' });
    expect(parsePackageSpec('candlestick@2.0.0-beta.1')).toEqual({ name: 'candlestick', version: '2.0.0-beta.1' });
  });

  it("refuse a name npm doesn't spell so, and a range or a tag", () => {
    for (const spec of ['', '@acme', 'Candlestick', '@acme/candlestick@^1.2.0', 'candlestick@latest', 'candlestick@1.2']) {
      expect(() => parsePackageSpec(spec)).toThrow(WidgetPackageError);
    }
    expect(() => parsePackageSpec('candlestick@latest')).toThrow('"latest" isn\'t an exact version, such as 1.2.0');
  });
});
