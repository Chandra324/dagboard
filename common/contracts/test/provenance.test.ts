// npm packages' provenance, with npm's own attestations of two sigstore-js
// releases as fixtures, verified offline against the bundled trusted root: a bundle 0.3 with a dsse
// log entry and a bundle 0.2 with an intoto one, each naming its repository, commit and workflow;
// a version with none; and forged ones: another tarball, a changed statement, a signature from
// another key, a log entry for another attestation, a changed signed entry timestamp, time,
// inclusion proof or checkpoint, and a trusted root without the log or the certificate authority.
// And bundles in a form the app doesn't read yet.

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ProvenanceError, SIGSTORE_TRUSTED_ROOT, verifyNpmProvenance, type TrustedRoot } from '../src/provenance.ts';

interface Fixture {
  name: string;
  version: string;
  integrity: string;
  attestations: { attestations: { predicateType: string; bundle: Bundle }[] };
}

// The parts of a bundle the tests change
interface Bundle {
  mediaType: string;
  verificationMaterial: { tlogEntries: Record<string, unknown>[] } & Record<string, unknown>;
  dsseEnvelope: { payload: string; payloadType: string; signatures: { sig: string; keyid: string }[] };
}

const fixture = (file: string): Fixture => JSON.parse(readFileSync(new URL(`provenance/${file}`, import.meta.url), 'utf8')) as Fixture;

/** sigstore@5.0.0: a bundle 0.3, with its certificate alone and a dsse 0.0.1 log entry. */
const V5 = fixture('sigstore-5.0.0.json');
/** sigstore@3.1.0: a bundle 0.2, with a certificate chain and an intoto 0.0.2 log entry. */
const V3 = fixture('sigstore-3.1.0.json');

const SLSA = 'https://slsa.dev/provenance/v1';
const sha512 = ({ integrity }: Fixture) => integrity.slice('sha512-'.length);
const pkg = (it: Fixture) => ({ name: it.name, version: it.version, sha512: sha512(it) });
/** The SHA-256 of the fixture's provenance statement, its DSSE payload, in hex. */
const statementSha256 = (it: Fixture) =>
  createHash('sha256')
    .update(Buffer.from(it.attestations.attestations.find(({ predicateType }) => predicateType === SLSA)!.bundle.dsseEnvelope.payload, 'base64'))
    .digest('hex');

/** The fixture's attestations, with its provenance's bundle changed by `change`. */
function changed(it: Fixture, change: (bundle: Bundle) => void): Fixture['attestations'] {
  const copy = structuredClone(it.attestations);
  change(copy.attestations.find(({ predicateType }) => predicateType === SLSA)!.bundle);
  return copy;
}

const entry = (bundle: Bundle) => bundle.verificationMaterial.tlogEntries[0]!;

/** A base64 value with one byte changed. */
function flip(base64: string, at = 10): string {
  const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
  bytes[at] = bytes[at]! ^ 1;
  return btoa(String.fromCharCode(...bytes));
}

async function refusal(promise: Promise<unknown>): Promise<ProvenanceError> {
  const err = await promise.then(() => undefined, (e: unknown) => e);
  expect(err).toBeInstanceOf(ProvenanceError);
  return err as ProvenanceError;
}

describe("an npm package's provenance", () => {
  it('names the repository, commit and workflow of a bundle 0.3 with a dsse log entry', async () => {
    await expect(verifyNpmProvenance(pkg(V5), V5.attestations)).resolves.toEqual({
      repository: 'https://github.com/sigstore/sigstore-js',
      commit: '7d2900eca1c22b3f87c13987c8d4b7c9a29b733a',
      workflow: 'https://github.com/sigstore/sigstore-js/.github/workflows/release.yml@refs/heads/main',
      issuer: 'https://token.actions.githubusercontent.com',
      signed: '2026-06-01T21:02:50.000Z',
      logIndex: '1697019812',
      attestation: statementSha256(V5),
    });
  });

  it('names the repository and commit of a bundle 0.2 with an intoto log entry and a certificate chain', async () => {
    await expect(verifyNpmProvenance(pkg(V3), V3.attestations)).resolves.toMatchObject({
      repository: 'https://github.com/sigstore/sigstore-js',
      commit: '06cd267cbdc2eeaa04294995622db9f6ad2fa7cf',
      signed: '2025-02-04T20:35:47.000Z',
      logIndex: '168704762',
      attestation: statementSha256(V3),
    });
  });

  it("is missing for a version npm has no attestations for, or only npm's publish attestation", async () => {
    const none = await refusal(verifyNpmProvenance(pkg(V5), undefined));
    expect(none.reason).toBe('missing');
    expect(none.message).toBe('sigstore@5.0.0 has no provenance attestation, which links a package to the repo and commit it was built from');
    const publishOnly = { attestations: V5.attestations.attestations.filter(({ predicateType }) => predicateType !== SLSA) };
    expect((await refusal(verifyNpmProvenance(pkg(V5), publishOnly))).reason).toBe('missing');
  });

  describe('is refused when forged', () => {
    const expectInvalid = async (promise: Promise<unknown>, message: string) => {
      const err = await refusal(promise);
      expect(err.reason).toBe('invalid');
      expect(err.message).toBe(message);
    };

    it('for another tarball or another package', async () => {
      await expectInvalid(verifyNpmProvenance({ ...pkg(V5), sha512: sha512(V3) }, V5.attestations), "sigstore@5.0.0's attestation is for another package or tarball");
      await expectInvalid(verifyNpmProvenance({ ...pkg(V5), name: 'sigstore-fork' }, V5.attestations), "sigstore-fork@5.0.0's attestation is for another package or tarball");
    });

    it("with a statement changed after it was signed, or a signature that isn't the certificate's key's", async () => {
      const statement = changed(V5, (bundle) => {
        const payload = JSON.parse(atob(bundle.dsseEnvelope.payload)) as { subject: { digest: { sha512: string } }[] };
        payload.subject[0]!.digest.sha512 = '0'.repeat(128);
        bundle.dsseEnvelope.payload = btoa(JSON.stringify(payload));
      });
      await expectInvalid(verifyNpmProvenance(pkg(V5), statement), "sigstore@5.0.0's attestation isn't signed by its certificate's key");

      const other = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
      const envelope = V5.attestations.attestations.find(({ predicateType }) => predicateType === SLSA)!.bundle.dsseEnvelope;
      const payload = Uint8Array.from(atob(envelope.payload), (char) => char.charCodeAt(0));
      const pae = new Uint8Array([...new TextEncoder().encode(`DSSEv1 ${envelope.payloadType.length} ${envelope.payloadType} ${payload.length} `), ...payload]);
      const raw = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, other.privateKey, pae));
      const signed = changed(V5, (bundle) => {
        bundle.dsseEnvelope.signatures[0]!.sig = btoa(String.fromCharCode(...derSignature(raw)));
      });
      await expectInvalid(verifyNpmProvenance(pkg(V5), signed), "sigstore@5.0.0's attestation isn't signed by its certificate's key");
    });

    it("with the log entry of another attestation, though the log's own", async () => {
      // npm's publish attestation of the same version, in the same log
      const publish = V5.attestations.attestations.find(({ predicateType }) => predicateType !== SLSA)!.bundle;
      const swapped = changed(V5, (bundle) => {
        bundle.verificationMaterial.tlogEntries = structuredClone(publish.verificationMaterial.tlogEntries);
      });
      await expectInvalid(verifyNpmProvenance(pkg(V5), swapped), "sigstore@5.0.0's transparency log entry isn't for its attestation");
    });

    it("with a signed entry timestamp, a time or an index the log didn't sign", async () => {
      const message = "sigstore@5.0.0's transparency log entry isn't signed by the log";
      const timestamp = changed(V5, (bundle) => {
        const promise = entry(bundle).inclusionPromise as { signedEntryTimestamp: string };
        promise.signedEntryTimestamp = flip(promise.signedEntryTimestamp, 20);
      });
      await expectInvalid(verifyNpmProvenance(pkg(V5), timestamp), message);
      const time = changed(V5, (bundle) => {
        entry(bundle).integratedTime = String(Number(entry(bundle).integratedTime) + 60);
      });
      await expectInvalid(verifyNpmProvenance(pkg(V5), time), message);
      const index = changed(V5, (bundle) => {
        entry(bundle).logIndex = String(Number(entry(bundle).logIndex) + 1);
      });
      await expectInvalid(verifyNpmProvenance(pkg(V5), index), message);
    });

    it("with an inclusion proof that doesn't reach the root hash, or a checkpoint the log didn't sign", async () => {
      const proof = changed(V5, (bundle) => {
        const hashes = (entry(bundle).inclusionProof as { hashes: string[] }).hashes;
        hashes[0] = flip(hashes[0]!);
      });
      await expectInvalid(verifyNpmProvenance(pkg(V5), proof), "sigstore@5.0.0's inclusion proof doesn't reach the log's root hash");
      const checkpoint = changed(V5, (bundle) => {
        const note = (entry(bundle).inclusionProof as { checkpoint: { envelope: string } }).checkpoint;
        note.envelope = note.envelope.replace(/\n(\d+)\n/, (_, size: string) => `\n${Number(size) + 1}\n`);
      });
      await expectInvalid(verifyNpmProvenance(pkg(V5), checkpoint), "sigstore@5.0.0's checkpoint isn't signed by the log");
    });

    it("by a log or a certificate authority the trusted root doesn't have", async () => {
      const noLog: TrustedRoot = { ...SIGSTORE_TRUSTED_ROOT, tlogs: SIGSTORE_TRUSTED_ROOT.tlogs.filter(({ baseUrl }) => baseUrl !== 'https://rekor.sigstore.dev') };
      await expectInvalid(
        verifyNpmProvenance(pkg(V5), V5.attestations, { trustedRoot: noLog }),
        "sigstore@5.0.0's attestation is in a transparency log the trusted root doesn't have",
      );
      const noAuthority: TrustedRoot = { ...SIGSTORE_TRUSTED_ROOT, certificateAuthorities: [] };
      await expectInvalid(
        verifyNpmProvenance(pkg(V5), V5.attestations, { trustedRoot: noAuthority }),
        "sigstore@5.0.0's signing certificate isn't from a certificate authority the trusted root has",
      );
      // The certificate authorities valid then, with each other's certificates
      const swappedChains: TrustedRoot = {
        ...SIGSTORE_TRUSTED_ROOT,
        certificateAuthorities: SIGSTORE_TRUSTED_ROOT.certificateAuthorities.map((authority, i, all) => ({ ...authority, certChain: all[all.length - 1 - i]!.certChain })),
      };
      await expectInvalid(
        verifyNpmProvenance(pkg(V5), V5.attestations, { trustedRoot: swappedChains }),
        "sigstore@5.0.0's signing certificate isn't from a certificate authority the trusted root has",
      );
    });
  });

  it("is unsupported in a form the app doesn't read yet", async () => {
    const mediaType = changed(V5, (bundle) => {
      bundle.mediaType = 'application/vnd.dev.sigstore.bundle.v0.4+json';
    });
    const err = await refusal(verifyNpmProvenance(pkg(V5), mediaType));
    expect(err.reason).toBe('unsupported');
    const noTimestamp = changed(V5, (bundle) => {
      delete entry(bundle).inclusionPromise;
    });
    expect(await refusal(verifyNpmProvenance(pkg(V5), noTimestamp))).toMatchObject({
      reason: 'unsupported',
      message: "sigstore@5.0.0's log entry has no signed entry timestamp, which the app needs for when it was signed",
    });
  });
});

/** WebCrypto's ECDSA signature, r and s, as DER's SEQUENCE of two INTEGERs. */
function derSignature(raw: Uint8Array): Uint8Array {
  const integer = (bytes: Uint8Array) => {
    let start = 0;
    while (start < bytes.length - 1 && bytes[start] === 0) start++;
    const value = bytes[start]! & 0x80 ? [0, ...bytes.subarray(start)] : [...bytes.subarray(start)];
    return [0x02, value.length, ...value];
  };
  const half = raw.length / 2;
  const body = [...integer(raw.subarray(0, half)), ...integer(raw.subarray(half))];
  return new Uint8Array([0x30, body.length, ...body]);
}
