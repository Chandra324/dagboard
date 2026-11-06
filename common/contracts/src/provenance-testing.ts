// A Sigstore of the tests' own, so a test can give a package of its own a provenance
// attestation that verifyNpmProvenance (provenance.ts) accepts against the trusted root it makes:
// a certificate authority, which issues a signing certificate with Fulcio's extensions, and a
// transparency log, which signs the entry's timestamp and a checkpoint of a tree of one entry. Its
// keys are WebCrypto's, made anew by each fakeSigstore(), so nothing it signs passes against
// Sigstore's own trusted root. save() gives its trusted root and keys as JSON, which
// restoreSigstore() takes back in another process, as the app's e2e does: its release is built
// with the trusted root, and its tests attest packages with the keys. It's for tests only: the app
// never imports it.

import type { TrustedRoot } from './provenance.ts';

export interface FakeAttestation {
  name: string;
  version: string;
  /** The tarball's SHA-512, in base64, as npm's integrity hashes give it. */
  sha512: string;
  /** Default: `https://github.com/acme/<the package's name without its scope>`. */
  repository?: string;
  /** Default: forty `a`s. */
  commit?: string;
  /** Default: `public`. */
  visibility?: string;
}

export interface FakeSigstore {
  /** The trusted root with the fake certificate authority and log, to pass as verifyNpmProvenance's. */
  trustedRoot: TrustedRoot;
  /** npm's answer for the package's attestations, `{attestations: [{predicateType, bundle}]}`, with its SLSA provenance. */
  attest(attestation: FakeAttestation): Promise<unknown>;
  /** Its trusted root and private keys, for restoreSigstore(). */
  save(): Promise<SavedSigstore>;
}

/** A fake Sigstore as JSON: its trusted root, and its certificate authority's and log's private keys, as JWKs. */
export interface SavedSigstore {
  trustedRoot: TrustedRoot;
  authority: Jwk;
  log: Jwk;
}

const SLSA = 'https://slsa.dev/provenance/v1';
/** A WebCrypto key, as Node's types and the DOM's both name it. */
type Key = Parameters<typeof crypto.subtle.sign>[1];
/** A JSON Web Key, as Node's types and the DOM's both name it. */
type Jwk = Awaited<ReturnType<typeof jwk>>;
const P256 = { name: 'ECDSA', namedCurve: 'P-256' } as const;

/** The certificate authority's common name, as its certificate and the ones it issues name it. */
const AUTHORITY = 'fake-sigstore';

/** A new certificate authority and transparency log, valid from a day ago for a year. */
export async function fakeSigstore(now = new Date()): Promise<FakeSigstore> {
  const start = new Date(now.getTime() - 24 * 3600 * 1000);
  const end = new Date(now.getTime() + 365 * 24 * 3600 * 1000);
  const authority = await crypto.subtle.generateKey(P256, true, ['sign', 'verify']);
  const log = await crypto.subtle.generateKey(P256, true, ['sign', 'verify']);
  const authoritySpki = await spki(authority.publicKey);
  const logSpki = await spki(log.publicKey);
  const logId = await sha256(logSpki);
  const rootCertificate = await certificate({
    serial: 1, issuer: name(AUTHORITY), subject: name(AUTHORITY), notBefore: start, notAfter: end, publicKey: authoritySpki, signer: authority.privateKey,
    extensions: [extension('2.5.29.19', true, seq(bool(true))), extension('2.5.29.15', true, bitString(new Uint8Array([0x06])))],
  });
  const trustedRoot: TrustedRoot = {
    tlogs: [{
      baseUrl: 'https://rekor.test',
      publicKey: { rawBytes: base64(logSpki), keyDetails: 'PKIX_ECDSA_P256_SHA_256', validFor: { start: start.toISOString() } },
      logId: { keyId: base64(logId) },
    }],
    certificateAuthorities: [{ uri: 'https://fulcio.test', certChain: { certificates: [{ rawBytes: base64(rootCertificate) }] }, validFor: { start: start.toISOString() } }],
  };
  return sigstore(trustedRoot, authority.privateKey, log.privateKey, logId, () => now);
}

/**
 * The fake Sigstore that `saved` holds, as fakeSigstore() made it, which signs at the time each
 * attestation is made: its trusted root, which a release may be built with, still verifies them.
 */
export async function restoreSigstore(saved: SavedSigstore): Promise<FakeSigstore> {
  const key = (value: Jwk) => crypto.subtle.importKey('jwk', value, P256, true, ['sign']);
  const logId = fromBase64(saved.trustedRoot.tlogs[0]!.logId.keyId);
  return sigstore(saved.trustedRoot, await key(saved.authority), await key(saved.log), logId, () => new Date());
}

// The Sigstore of a trusted root, with its certificate authority's and log's private keys
function sigstore(trustedRoot: TrustedRoot, authority: Key, log: Key, logId: Uint8Array, clock: () => Date): FakeSigstore {
  const attest = async ({ name: pkg, version, sha512, repository, commit = 'a'.repeat(40), visibility = 'public' }: FakeAttestation) => {
    const now = clock();
    const repo = repository ?? `https://github.com/acme/${pkg.replace(/^@[^/]+\//, '')}`;
    const signing = await crypto.subtle.generateKey(P256, false, ['sign']);
    const signed = Math.floor(now.getTime() / 1000);
    const workflow = `${repo}/.github/workflows/release.yml@refs/tags/v${version}`;
    const leaf = await certificate({
      serial: 2, issuer: name(AUTHORITY), subject: seq(), notBefore: new Date((signed - 60) * 1000), notAfter: new Date((signed + 540) * 1000),
      publicKey: await spki(signing.publicKey), signer: authority,
      extensions: [
        extension('2.5.29.15', true, bitString(new Uint8Array([0x80]))),
        extension('2.5.29.37', false, seq(oid('1.3.6.1.5.5.7.3.3'))),
        extension('1.3.6.1.4.1.57264.1.8', false, utf8String('https://token.actions.githubusercontent.com')),
        extension('1.3.6.1.4.1.57264.1.9', false, utf8String(workflow)),
        extension('1.3.6.1.4.1.57264.1.12', false, utf8String(repo)),
        extension('1.3.6.1.4.1.57264.1.13', false, utf8String(commit)),
        extension('1.3.6.1.4.1.57264.1.22', false, utf8String(visibility)),
      ],
    });
    const statement = {
      _type: 'https://in-toto.io/Statement/v1',
      subject: [{ name: `pkg:npm/${pkg.replace(/^@/, '%40')}@${version}`, digest: { sha512: hex(fromBase64(sha512)) } }],
      predicateType: SLSA,
      predicate: { buildDefinition: { externalParameters: { workflow: { repository: repo } } } },
    };
    const payload = new TextEncoder().encode(JSON.stringify(statement));
    const payloadType = 'application/vnd.in-toto+json';
    const pae = concat(text(`DSSEv1 ${payloadType.length} ${payloadType} ${payload.length} `), payload);
    const signature = await sign(signing.privateKey, pae);
    const body = text(JSON.stringify({
      apiVersion: '0.0.1',
      kind: 'dsse',
      spec: {
        envelopeHash: { algorithm: 'sha256', value: hex(await sha256(payload)) },
        payloadHash: { algorithm: 'sha256', value: hex(await sha256(payload)) },
        signatures: [{ signature: base64(signature), verifier: base64(text(pem(leaf))) }],
      },
    }));
    const timestamp = await sign(log, text(JSON.stringify({ body: base64(body), integratedTime: signed, logID: hex(logId), logIndex: 0 })));
    // A tree of one entry, whose root hash is the entry's leaf hash
    const rootHash = await sha256(concat(new Uint8Array([0]), body));
    const note = `rekor.test - 1\n1\n${base64(rootHash)}\n`;
    const noteSignature = concat(logId.subarray(0, 4), await sign(log, text(note)));
    return {
      attestations: [{
        predicateType: SLSA,
        bundle: {
          mediaType: 'application/vnd.dev.sigstore.bundle.v0.3+json',
          verificationMaterial: {
            certificate: { rawBytes: base64(leaf) },
            tlogEntries: [{
              logIndex: '0',
              logId: { keyId: base64(logId) },
              kindVersion: { kind: 'dsse', version: '0.0.1' },
              integratedTime: String(signed),
              inclusionPromise: { signedEntryTimestamp: base64(timestamp) },
              inclusionProof: { logIndex: '0', rootHash: base64(rootHash), treeSize: '1', hashes: [], checkpoint: { envelope: `${note}\n— rekor.test ${base64(noteSignature)}\n` } },
              canonicalizedBody: base64(body),
            }],
          },
          dsseEnvelope: { payload: base64(payload), payloadType, signatures: [{ sig: base64(signature), keyid: '' }] },
        },
      }],
    };
  };
  const save = async (): Promise<SavedSigstore> => ({
    trustedRoot,
    authority: await jwk(authority),
    log: await jwk(log),
  });
  return { trustedRoot, attest, save };
}

// --- Certificates ---

interface CertificateParts {
  serial: number;
  issuer: Uint8Array;
  subject: Uint8Array;
  notBefore: Date;
  notAfter: Date;
  publicKey: Uint8Array;
  signer: Key;
  extensions: Uint8Array[];
}

/** An X.509 v3 certificate, signed with ECDSA and SHA-256. */
async function certificate({ serial, issuer, subject, notBefore, notAfter, publicKey, signer, extensions }: CertificateParts): Promise<Uint8Array> {
  const algorithm = seq(oid('1.2.840.10045.4.3.2'));
  const tbs = seq(
    tagged(0xa0, integer(2)), integer(serial), algorithm, issuer, seq(utcTime(notBefore), utcTime(notAfter)), subject, publicKey,
    tagged(0xa3, seq(...extensions)),
  );
  return seq(tbs, algorithm, bitString(await sign(signer, tbs)));
}

const name = (commonName: string) => seq(set(seq(oid('2.5.4.10'), utf8String('sigstore.test'))), set(seq(oid('2.5.4.3'), utf8String(commonName))));

const extension = (id: string, critical: boolean, value: Uint8Array) => seq(oid(id), ...(critical ? [bool(true)] : []), tlv(0x04, value));

// --- DER ---

function tlv(tag: number, value: Uint8Array): Uint8Array {
  const length = value.length < 0x80 ? [value.length] : value.length < 0x100 ? [0x81, value.length] : [0x82, value.length >> 8, value.length & 0xff];
  return concat(new Uint8Array([tag, ...length]), value);
}

const seq = (...parts: Uint8Array[]) => tlv(0x30, concat(...parts));
const set = (...parts: Uint8Array[]) => tlv(0x31, concat(...parts));
const tagged = (tag: number, value: Uint8Array) => tlv(tag, value);
const bool = (value: boolean) => tlv(0x01, new Uint8Array([value ? 0xff : 0]));
const utf8String = (value: string) => tlv(0x0c, text(value));
const bitString = (value: Uint8Array) => tlv(0x03, concat(new Uint8Array([0]), value));

function integer(value: number): Uint8Array {
  const bytes: number[] = [];
  for (let rest = value; rest > 0 || bytes.length === 0; rest = Math.floor(rest / 256)) bytes.unshift(rest % 256);
  return tlv(0x02, new Uint8Array(bytes[0]! & 0x80 ? [0, ...bytes] : bytes));
}

function oid(dotted: string): Uint8Array {
  const [first, second, ...rest] = dotted.split('.').map(Number) as number[];
  const bytes = [first! * 40 + second!];
  for (const arc of rest) {
    const base128 = [arc & 0x7f];
    for (let high = Math.floor(arc / 128); high > 0; high = Math.floor(high / 128)) base128.unshift((high & 0x7f) | 0x80);
    bytes.push(...base128);
  }
  return tlv(0x06, new Uint8Array(bytes));
}

function utcTime(date: Date): Uint8Array {
  const two = (n: number) => String(n).padStart(2, '0');
  const value = `${two(date.getUTCFullYear() % 100)}${two(date.getUTCMonth() + 1)}${two(date.getUTCDate())}${two(date.getUTCHours())}${two(date.getUTCMinutes())}${two(date.getUTCSeconds())}Z`;
  return tlv(0x17, text(value));
}

// --- Keys and signatures ---

const spki = async (key: Key) => new Uint8Array(await crypto.subtle.exportKey('spki', key));
const jwk = (key: Key) => crypto.subtle.exportKey('jwk', key);

/** ECDSA with SHA-256, as DER's SEQUENCE of r and s. */
async function sign(key: Key, data: Uint8Array): Promise<Uint8Array> {
  const raw = new Uint8Array(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, buffer(data)));
  const half = raw.length / 2;
  const unsigned = (bytes: Uint8Array) => {
    let start = 0;
    while (start < bytes.length - 1 && bytes[start] === 0) start++;
    return tlv(0x02, bytes[start]! & 0x80 ? concat(new Uint8Array([0]), bytes.subarray(start)) : bytes.subarray(start));
  };
  return seq(unsigned(raw.subarray(0, half)), unsigned(raw.subarray(half)));
}

const pem = (der: Uint8Array) => `-----BEGIN CERTIFICATE-----\n${base64(der).replace(/.{64}/g, '$&\n').replace(/\n$/, '')}\n-----END CERTIFICATE-----\n`;

// --- Bytes ---

const text = (value: string) => new TextEncoder().encode(value);
const buffer = (bytes: Uint8Array) => bytes.slice().buffer;
const sha256 = async (bytes: Uint8Array) => new Uint8Array(await crypto.subtle.digest('SHA-256', buffer(bytes)));
const hex = (bytes: Uint8Array) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
const base64 = (bytes: Uint8Array) => btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''));
const fromBase64 = (value: string) => Uint8Array.from(atob(value), (char) => char.charCodeAt(0));

function concat(...parts: Uint8Array[]): Uint8Array {
  const bytes = new Uint8Array(parts.reduce((size, part) => size + part.length, 0));
  parts.reduce((at, part) => (bytes.set(part, at), at + part.length), 0);
  return bytes;
}
