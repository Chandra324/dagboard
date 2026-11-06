// A package's provenance: a package from a reputable channel needs an
// attestation that links it to the public repo and commit it was built from. For npm, that's the
// version's SLSA provenance, which npm keeps as a Sigstore bundle beside the package. This verifies
// one offline, in a browser or in Node, with WebCrypto only, against the public-good instance's
// trusted root, bundled here (provenance/sigstore-trusted-root.json, the `trusted_root.json` target
// of Sigstore's TUF repository as @sigstore/tuf 5.0.0 seeds it, Apache-2.0), so no request leaves
// for Sigstore's own hosts:
//
// - the signing certificate chains to a Fulcio certificate authority of the trusted root, and was
//   valid when the transparency log took the entry;
// - the DSSE envelope's signature is the certificate's key's;
// - the transparency log's entry is for that envelope, its signed entry timestamp is the log's, and
//   its inclusion proof, when the bundle has one, reaches a checkpoint the log signed;
// - the in-toto statement names the package's version and the tarball's SHA-512;
// - the certificate names a public repository on GitHub or GitLab, and its commit.
//
// It answers that repository and commit, or throws a ProvenanceError that says which check failed.
// Logs whose entries the log doesn't sign with a timestamp, such as Rekor v2's, aren't read yet. The
// certificate's signed certificate timestamps aren't checked: its chain and the transparency log's
// entry vouch for it.

import TRUSTED_ROOT from '../provenance/sigstore-trusted-root.json' with { type: 'json' };

/** Why a package's provenance isn't accepted. */
export class ProvenanceError extends Error {
  /**
   * `missing` for a version with no provenance attestation, `invalid` for one that fails a check,
   * and `unsupported` for one in a form the app doesn't read yet.
   */
  readonly reason: 'missing' | 'invalid' | 'unsupported';

  constructor(reason: 'missing' | 'invalid' | 'unsupported', message: string) {
    super(message);
    this.name = 'ProvenanceError';
    this.reason = reason;
  }
}

/** What a verified attestation says of where the package was built. */
export interface Provenance {
  /** The source repository, such as `https://github.com/acme/candlestick`. */
  repository: string;
  /** The commit it was built from, as its full hash. */
  commit: string;
  /** The workflow that built it, with its ref, such as `https://github.com/acme/candlestick/.github/workflows/release.yml@refs/tags/v1.2.0`. */
  workflow?: string;
  /** Who vouched for the build's identity, such as `https://token.actions.githubusercontent.com`. */
  issuer: string;
  /** When the transparency log took the attestation, in RFC 3339. */
  signed: string;
  /** The entry's index in the transparency log. */
  logIndex: string;
  /**
   * The SHA-256 of the attestation's signed statement, its DSSE payload, in lower-case hex: what an
   * extensions catalogue pins of a version's provenance.
   */
  attestation: string;
}

/** The trusted root's parts this reads, in Sigstore's `trustedroot+json` format. */
export interface TrustedRoot {
  tlogs: { baseUrl: string; publicKey: { rawBytes: string; keyDetails: string; validFor: ValidFor }; logId: { keyId: string } }[];
  certificateAuthorities: { uri: string; certChain: { certificates: { rawBytes: string }[] }; validFor: ValidFor }[];
}

interface ValidFor {
  start: string;
  end?: string;
}

/** Sigstore's public-good instance's trusted root, which the app trusts by default. */
export const SIGSTORE_TRUSTED_ROOT: TrustedRoot = TRUSTED_ROOT;

/** The SLSA provenance predicates an npm attestation may have. */
const SLSA_PROVENANCE = ['https://slsa.dev/provenance/v1', 'https://slsa.dev/provenance/v0.2'];

export interface VerifyOptions {
  /** Default: SIGSTORE_TRUSTED_ROOT. */
  trustedRoot?: TrustedRoot;
}

/**
 * Verifies the provenance of npm's package `name` at `version`, whose tarball has the SHA-512
 * `sha512`, in base64 as npm's integrity hashes give it, from `attestations`, npm's answer for the
 * version (`/-/npm/v1/attestations/<name>@<version>`). Undefined for a version npm has none for.
 * Resolves with where it was built, or rejects with a ProvenanceError.
 */
export async function verifyNpmProvenance(
  { name, version, sha512 }: { name: string; version: string; sha512: string },
  attestations: unknown,
  { trustedRoot = SIGSTORE_TRUSTED_ROOT }: VerifyOptions = {},
): Promise<Provenance> {
  const what = `${name}@${version}`;
  const list = attestations === undefined ? [] : field(attestations, 'attestations', what);
  if (!Array.isArray(list)) {
    throw invalid(`npm's attestations of ${what} aren't a list`);
  }
  const attestation = list.find((it: unknown) => isObject(it) && SLSA_PROVENANCE.includes(it.predicateType as string));
  if (attestation === undefined) {
    throw new ProvenanceError('missing', `${what} has no provenance attestation, which links a package to the repo and commit it was built from`);
  }
  const bundle = readBundle(field(attestation, 'bundle', what), what);
  const certificate = parseCertificate(bundle.certificate, `${what}'s signing certificate`);
  const entry = bundle.tlogEntry;
  const log = trustedLog(trustedRoot, entry.logId, entry.integratedTime, what);

  // The log vouches for the entry, and for when it took it
  await verifySignedEntryTimestamp(entry, log, what);
  if (entry.inclusionProof !== undefined) {
    await verifyInclusion(entry, log, what);
  }
  // The certificate was a Fulcio CA's, and valid then
  await verifyChain(certificate, trustedRoot, entry.integratedTime, what);
  // The envelope is the certificate's key's, and the entry the envelope's
  const envelope = bundle.envelope;
  if (!(await verify(certificate.publicKey, envelope.signature, pae(envelope.payloadType, envelope.payload)))) {
    throw invalid(`${what}'s attestation isn't signed by its certificate's key`);
  }
  await verifyEntryBody(entry, envelope, bundle.certificate, what);
  // The statement names this tarball
  verifyStatement(envelope, name, version, sha512, what);
  return {
    ...identity(certificate, what),
    signed: new Date(entry.integratedTime * 1000).toISOString(),
    logIndex: String(entry.logIndex),
    attestation: toHex(await sha256(envelope.payload)),
  };
}

// --- The bundle ---

interface Envelope {
  payloadType: string;
  payload: Uint8Array;
  signature: Uint8Array;
}

interface TlogEntry {
  logIndex: number;
  logId: Uint8Array;
  kind: string;
  version: string;
  integratedTime: number;
  signedEntryTimestamp: Uint8Array;
  inclusionProof?: { logIndex: number; treeSize: number; rootHash: Uint8Array; hashes: Uint8Array[]; checkpoint: string };
  body: Uint8Array;
}

interface Bundle {
  certificate: Uint8Array;
  envelope: Envelope;
  tlogEntry: TlogEntry;
}

/** A Sigstore bundle, 0.1 to 0.3, of a DSSE envelope signed with a certificate, in one log. */
function readBundle(bundle: unknown, what: string): Bundle {
  const mediaType = field(bundle, 'mediaType', what);
  if (typeof mediaType !== 'string' || !/^application\/vnd\.dev\.sigstore\.bundle(\.v0\.[1-3]\+json|\+json;version=0\.[1-3])$/.test(mediaType)) {
    throw unsupported(`${what}'s attestation is a ${JSON.stringify(mediaType)}, not a Sigstore bundle the app reads`);
  }
  const material = field(bundle, 'verificationMaterial', what);
  const chain = isObject(material) && isObject(material.x509CertificateChain) ? material.x509CertificateChain.certificates : undefined;
  const leaf = isObject(material) && isObject(material.certificate) ? material.certificate : Array.isArray(chain) ? chain[0] : undefined;
  if (!isObject(leaf) || typeof leaf.rawBytes !== 'string') {
    throw unsupported(`${what}'s attestation isn't signed with a certificate`);
  }
  const entries = field(material, 'tlogEntries', what);
  if (!Array.isArray(entries) || entries.length !== 1) {
    throw invalid(`${what}'s attestation must have one transparency log entry`);
  }
  const envelope = field(bundle, 'dsseEnvelope', what);
  const signatures = field(envelope, 'signatures', what);
  if (!Array.isArray(signatures) || signatures.length !== 1 || !isObject(signatures[0])) {
    throw invalid(`${what}'s attestation must have one signature`);
  }
  return {
    certificate: fromBase64(leaf.rawBytes, what),
    envelope: {
      payloadType: text(field(envelope, 'payloadType', what), what),
      payload: fromBase64(field(envelope, 'payload', what), what),
      signature: fromBase64(signatures[0].sig, what),
    },
    tlogEntry: readEntry(entries[0], what),
  };
}

function readEntry(entry: unknown, what: string): TlogEntry {
  const kindVersion = field(entry, 'kindVersion', what);
  const promise = isObject(entry) ? entry.inclusionPromise : undefined;
  if (!isObject(promise)) {
    throw unsupported(`${what}'s log entry has no signed entry timestamp, which the app needs for when it was signed`);
  }
  const proof = isObject(entry) ? entry.inclusionProof : undefined;
  return {
    logIndex: integer(field(entry, 'logIndex', what), what),
    logId: fromBase64(field(field(entry, 'logId', what), 'keyId', what), what),
    kind: text(field(kindVersion, 'kind', what), what),
    version: text(field(kindVersion, 'version', what), what),
    integratedTime: integer(field(entry, 'integratedTime', what), what),
    signedEntryTimestamp: fromBase64(promise.signedEntryTimestamp, what),
    inclusionProof: isObject(proof)
      ? {
          logIndex: integer(proof.logIndex, what),
          treeSize: integer(proof.treeSize, what),
          rootHash: fromBase64(proof.rootHash, what),
          hashes: (Array.isArray(proof.hashes) ? proof.hashes : []).map((hash: unknown) => fromBase64(hash, what)),
          checkpoint: text(field(proof.checkpoint, 'envelope', what), what),
        }
      : undefined,
    body: fromBase64(field(entry, 'canonicalizedBody', what), what),
  };
}

// --- The transparency log ---

interface Log {
  key: Uint8Array;
  keyId: Uint8Array;
}

/** The trusted root's log that has the entry, valid when it took it. */
function trustedLog(root: TrustedRoot, logId: Uint8Array, at: number, what: string): Log {
  const id = toBase64(logId);
  const log = root.tlogs.find((it) => it.logId.keyId === id);
  if (log === undefined) {
    throw invalid(`${what}'s attestation is in a transparency log the trusted root doesn't have`);
  }
  if (log.publicKey.keyDetails !== 'PKIX_ECDSA_P256_SHA_256') {
    throw unsupported(`${what}'s attestation is in ${log.baseUrl}, whose entries the app doesn't read yet`);
  }
  if (!within(log.publicKey.validFor, at)) {
    throw invalid(`${what}'s attestation is dated outside the time ${log.baseUrl}'s key is valid for`);
  }
  return { key: fromBase64(log.publicKey.rawBytes, what), keyId: logId };
}

/** The log's signature over the entry, its index and when it took it. */
async function verifySignedEntryTimestamp(entry: TlogEntry, log: Log, what: string): Promise<void> {
  // Canonical JSON: the keys sorted, and no space
  const signed = JSON.stringify({
    body: toBase64(entry.body),
    integratedTime: entry.integratedTime,
    logID: toHex(entry.logId),
    logIndex: entry.logIndex,
  });
  if (!(await verify(log.key, entry.signedEntryTimestamp, utf8(signed)))) {
    throw invalid(`${what}'s transparency log entry isn't signed by the log`);
  }
}

/** The entry's inclusion proof (RFC 9162 §2.1.3.2), up to the root hash of a checkpoint the log signed. */
async function verifyInclusion(entry: TlogEntry, log: Log, what: string): Promise<void> {
  const proof = entry.inclusionProof!;
  const checkpoint = await readCheckpoint(proof.checkpoint, log, what);
  if (checkpoint.treeSize !== proof.treeSize || !equal(checkpoint.rootHash, proof.rootHash)) {
    throw invalid(`${what}'s inclusion proof isn't for the log's checkpoint`);
  }
  let index = proof.logIndex;
  let last = proof.treeSize - 1;
  if (index > last) {
    throw invalid(`${what}'s inclusion proof is for an entry past the end of the log`);
  }
  let hash = await sha256(concat(new Uint8Array([0]), entry.body));
  for (const sibling of proof.hashes) {
    if (last === 0) {
      throw invalid(`${what}'s inclusion proof has more hashes than the log's tree`);
    }
    if (index % 2 === 1 || index === last) {
      hash = await sha256(concat(new Uint8Array([1]), sibling, hash));
      if (index % 2 === 0) {
        while (index % 2 === 0 && index !== 0) {
          index = Math.floor(index / 2);
          last = Math.floor(last / 2);
        }
      }
    } else {
      hash = await sha256(concat(new Uint8Array([1]), hash, sibling));
    }
    index = Math.floor(index / 2);
    last = Math.floor(last / 2);
  }
  if (last !== 0 || !equal(hash, proof.rootHash)) {
    throw invalid(`${what}'s inclusion proof doesn't reach the log's root hash`);
  }
}

/**
 * A checkpoint, a signed note: its origin, the tree's size and its root hash, each on a line, a
 * blank line, then a line per signature, `— <name> <base64 of the key's 4-byte hint and the signature>`.
 */
async function readCheckpoint(note: string, log: Log, what: string): Promise<{ treeSize: number; rootHash: Uint8Array }> {
  const split = note.indexOf('\n\n');
  if (split < 0) {
    throw invalid(`${what}'s checkpoint isn't a signed note`);
  }
  const body = note.slice(0, split + 1);
  const [, size, root] = body.split('\n');
  const hint = log.keyId.subarray(0, 4);
  const signatures = note
    .slice(split + 2)
    .split('\n')
    .flatMap((line) => {
      const match = /^— \S+ (\S+)$/.exec(line);
      return match === null ? [] : [fromBase64(match[1], what)];
    })
    .filter((signature) => equal(signature.subarray(0, 4), hint));
  for (const signature of signatures) {
    if (await verify(log.key, signature.subarray(4), utf8(body))) {
      return { treeSize: integer(size, what), rootHash: fromBase64(root, what) };
    }
  }
  throw invalid(`${what}'s checkpoint isn't signed by the log`);
}

/** The entry is the envelope's: its payload's hash, and its signature with the certificate. */
async function verifyEntryBody(entry: TlogEntry, envelope: Envelope, certificate: Uint8Array, what: string): Promise<void> {
  const body = json(entry.body, what);
  const spec = field(body, 'spec', what);
  const payloadHash = toHex(await sha256(envelope.payload));
  const signature = toBase64(envelope.signature);
  const isCertificate = (pem: unknown) => typeof pem === 'string' && equal(fromPem(pem, what), certificate);
  let matches: boolean;
  if (entry.kind === 'dsse' && entry.version === '0.0.1') {
    const signatures = field(spec, 'signatures', what);
    matches =
      field(field(spec, 'payloadHash', what), 'value', what) === payloadHash &&
      Array.isArray(signatures) &&
      signatures.length === 1 &&
      isObject(signatures[0]) &&
      signatures[0].signature === signature &&
      isCertificate(signatures[0].verifier);
  } else if (entry.kind === 'intoto' && entry.version === '0.0.2') {
    const content = field(spec, 'content', what);
    const signatures = field(field(content, 'envelope', what), 'signatures', what);
    // The entry keeps the signature base64-encoded twice
    matches =
      field(field(content, 'payloadHash', what), 'value', what) === payloadHash &&
      Array.isArray(signatures) &&
      signatures.length === 1 &&
      isObject(signatures[0]) &&
      signatures[0].sig === toBase64(utf8(signature)) &&
      isCertificate(signatures[0].publicKey);
  } else {
    throw unsupported(`${what}'s log entry is a ${entry.kind} ${entry.version}, which the app doesn't read yet`);
  }
  if (!matches) {
    throw invalid(`${what}'s transparency log entry isn't for its attestation`);
  }
}

// --- The certificate ---

/** The leaf, then each certificate authority's certificate up to the root, each signed by the next. */
async function verifyChain(leaf: Certificate, root: TrustedRoot, at: number, what: string): Promise<void> {
  const time = at * 1000;
  if (time < leaf.notBefore.getTime() || time > leaf.notAfter.getTime()) {
    throw invalid(`${what}'s signing certificate wasn't valid when the log took the attestation`);
  }
  const usage = leaf.extensions.get(EXTENDED_KEY_USAGE);
  if (usage === undefined || !includesOid(usage.value, CODE_SIGNING)) {
    throw invalid(`${what}'s signing certificate isn't for code signing`);
  }
  for (const authority of root.certificateAuthorities) {
    if (!within(authority.validFor, at)) continue;
    const chain = authority.certChain.certificates.map(({ rawBytes }) => parseCertificate(fromBase64(rawBytes, what), `${authority.uri}'s certificate`));
    if (await chains([leaf, ...chain], time)) return;
  }
  throw invalid(`${what}'s signing certificate isn't from a certificate authority the trusted root has`);
}

async function chains(path: Certificate[], time: number): Promise<boolean> {
  for (let i = 0; i < path.length; i++) {
    const certificate = path[i]!;
    const issuer = path[i + 1] ?? certificate;
    if (time < certificate.notBefore.getTime() || time > certificate.notAfter.getTime()) return false;
    if (!equal(certificate.issuer, issuer.subject)) return false;
    if (i > 0 && !certificate.isAuthority) return false;
    if (!(await verify(issuer.publicKey, certificate.signature, certificate.tbs, certificate.signatureHash))) return false;
  }
  return true;
}

/** The repository, commit, workflow and issuer that Fulcio's extensions name, from a public repo on GitHub or GitLab. */
function identity(certificate: Certificate, what: string): Pick<Provenance, 'repository' | 'commit' | 'workflow' | 'issuer'> {
  const read = (oid: string) => {
    const value = certificate.extensions.get(oid)?.value;
    if (value === undefined) return undefined;
    const node = readDer(value, 0);
    return node.tag === UTF8_STRING ? new TextDecoder().decode(node.value) : undefined;
  };
  const repository = read(SOURCE_REPOSITORY_URI);
  const commit = read(SOURCE_REPOSITORY_DIGEST);
  const issuer = read(ISSUER);
  const visibility = read(SOURCE_REPOSITORY_VISIBILITY);
  if (repository === undefined || commit === undefined || issuer === undefined) {
    throw invalid(`${what}'s signing certificate doesn't name the repository and commit it was built from`);
  }
  if (!/^https:\/\/(github\.com|gitlab\.com)\/[^/]+(\/[^/]+)+$/.test(repository)) {
    throw invalid(`${what} was built from ${repository}, which isn't a repository on GitHub or GitLab`);
  }
  if (visibility !== undefined && visibility !== 'public') {
    throw invalid(`${what} was built from ${repository}, which was ${visibility} then, not public`);
  }
  const workflow = read(BUILD_SIGNER_URI);
  return { repository, commit, issuer, ...(workflow !== undefined && { workflow }) };
}

// --- The statement ---

/** The in-toto statement names the package's version, as a package URL, with the tarball's SHA-512. */
function verifyStatement(envelope: Envelope, name: string, version: string, sha512: string, what: string): void {
  if (envelope.payloadType !== 'application/vnd.in-toto+json') {
    throw invalid(`${what}'s attestation isn't an in-toto statement`);
  }
  const statement = json(envelope.payload, what);
  if (!SLSA_PROVENANCE.includes(field(statement, 'predicateType', what) as string)) {
    throw invalid(`${what}'s attestation isn't SLSA provenance`);
  }
  const subjects = field(statement, 'subject', what);
  const purl = `pkg:npm/${name.replace(/^@/, '%40')}@${version}`;
  const digest = toHex(fromBase64(sha512, what));
  const named = Array.isArray(subjects) && subjects.some((subject: unknown) => isObject(subject) && subject.name === purl && isObject(subject.digest) && subject.digest.sha512 === digest);
  if (!named) {
    throw invalid(`${what}'s attestation is for another package or tarball`);
  }
}

// --- X.509 ---

const UTF8_STRING = 0x0c;
const EXTENDED_KEY_USAGE = '2.5.29.37';
const BASIC_CONSTRAINTS = '2.5.29.19';
const CODE_SIGNING = '1.3.6.1.5.5.7.3.3';
// Fulcio's extensions (https://github.com/sigstore/fulcio/blob/main/docs/oid-info.md), each a DER UTF8String
const ISSUER = '1.3.6.1.4.1.57264.1.8';
const BUILD_SIGNER_URI = '1.3.6.1.4.1.57264.1.9';
const SOURCE_REPOSITORY_URI = '1.3.6.1.4.1.57264.1.12';
const SOURCE_REPOSITORY_DIGEST = '1.3.6.1.4.1.57264.1.13';
const SOURCE_REPOSITORY_VISIBILITY = '1.3.6.1.4.1.57264.1.22';

interface Certificate {
  tbs: Uint8Array;
  signature: Uint8Array;
  signatureHash: Hash;
  issuer: Uint8Array;
  subject: Uint8Array;
  notBefore: Date;
  notAfter: Date;
  publicKey: Uint8Array;
  isAuthority: boolean;
  extensions: Map<string, { critical: boolean; value: Uint8Array }>;
}

type Hash = 'SHA-256' | 'SHA-384';

const SIGNATURE_HASHES: Record<string, Hash> = { '1.2.840.10045.4.3.2': 'SHA-256', '1.2.840.10045.4.3.3': 'SHA-384' };

/** A DER certificate's parts this reads (RFC 5280 §4.1). */
function parseCertificate(der: Uint8Array, what: string): Certificate {
  try {
    const [tbsNode, algorithm, signature] = children(readDer(der, 0));
    const tbs = children(tbsNode!);
    // The version, [0], is there in a v3 certificate
    const at = tbs[0]!.tag === 0xa0 ? 1 : 0;
    const [, , issuer, validity, subject, publicKey] = tbs.slice(at);
    const [notBefore, notAfter] = children(validity!);
    const extensions = new Map<string, { critical: boolean; value: Uint8Array }>();
    for (const node of tbs.slice(at + 6)) {
      if (node.tag !== 0xa3) continue;
      for (const extension of children(children(node)[0]!)) {
        const parts = children(extension);
        const critical = parts.length === 3 && parts[1]!.value[0] !== 0;
        extensions.set(oid(parts[0]!.value), { critical, value: parts[parts.length - 1]!.value });
      }
    }
    const signatureHash = SIGNATURE_HASHES[oid(children(algorithm!)[0]!.value)];
    if (signatureHash === undefined) {
      throw new Error('its signature algorithm isn’t ECDSA with SHA-256 or SHA-384');
    }
    const constraints = extensions.get(BASIC_CONSTRAINTS)?.value;
    const isAuthority = constraints !== undefined && children(readDer(constraints, 0)).some((node) => node.tag === 0x01 && node.value[0] !== 0);
    return {
      tbs: tbsNode!.whole,
      // A BIT STRING's first byte counts its unused bits, none here
      signature: signature!.value.subarray(1),
      signatureHash,
      issuer: issuer!.whole,
      subject: subject!.whole,
      notBefore: time(notBefore!),
      notAfter: time(notAfter!),
      publicKey: publicKey!.whole,
      isAuthority,
      extensions,
    };
  } catch (err) {
    throw invalid(`${what} isn't a certificate the app reads: ${err instanceof Error ? err.message : String(err)}`);
  }
}

interface Der {
  tag: number;
  value: Uint8Array;
  whole: Uint8Array;
}

/** The DER element at `at`: its one-byte tag, its value, and the whole element. */
function readDer(bytes: Uint8Array, at: number): Der {
  const tag = bytes[at];
  let length = bytes[at + 1];
  if (tag === undefined || length === undefined) {
    throw new Error('it ends early');
  }
  let start = at + 2;
  if (length & 0x80) {
    const count = length & 0x7f;
    if (count === 0 || count > 4) throw new Error('a length is too long');
    length = 0;
    for (let i = 0; i < count; i++) {
      length = length * 256 + (bytes[start + i] ?? NaN);
    }
    start += count;
  }
  const end = start + length;
  if (!(end <= bytes.length)) {
    throw new Error('it ends early');
  }
  return { tag, value: bytes.subarray(start, end), whole: bytes.subarray(at, end) };
}

/** A constructed element's children. */
function children({ value }: Der): Der[] {
  const nodes: Der[] = [];
  for (let at = 0; at < value.length; ) {
    const node = readDer(value, at);
    nodes.push(node);
    at += node.whole.length;
  }
  return nodes;
}

/** An OBJECT IDENTIFIER's dotted form. */
function oid(value: Uint8Array): string {
  const arcs: number[] = [];
  let arc = 0;
  for (const byte of value) {
    arc = arc * 128 + (byte & 0x7f);
    if (!(byte & 0x80)) {
      arcs.push(arc);
      arc = 0;
    }
  }
  const first = arcs.shift() ?? 0;
  return [Math.min(2, Math.floor(first / 40)), first - 40 * Math.min(2, Math.floor(first / 40)), ...arcs].join('.');
}

/** Whether a SEQUENCE of OBJECT IDENTIFIERs, as extended key usage's, has `wanted`. */
function includesOid(sequence: Uint8Array, wanted: string): boolean {
  return children(readDer(sequence, 0)).some((node) => node.tag === 0x06 && oid(node.value) === wanted);
}

/** A UTCTime or GeneralizedTime, in UTC. */
function time(node: Der): Date {
  const text = new TextDecoder().decode(node.value);
  const match = (node.tag === 0x17 ? /^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})Z$/ : /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})Z$/).exec(text);
  if (match === null) throw new Error(`${text} isn't a time`);
  const [, y, mo, d, h, mi, s] = match.map(Number) as number[];
  const year = node.tag === 0x17 ? (y! < 50 ? 2000 + y! : 1900 + y!) : y!;
  return new Date(Date.UTC(year, mo! - 1, d, h, mi, s));
}

// --- Signatures ---

const CURVES: Record<string, { name: string; size: number; hash: Hash }> = {
  '1.2.840.10045.3.1.7': { name: 'P-256', size: 32, hash: 'SHA-256' },
  '1.3.132.0.34': { name: 'P-384', size: 48, hash: 'SHA-384' },
};

/**
 * Whether `signature`, ECDSA's DER, is the key's over `data`, a SubjectPublicKeyInfo's EC key on
 * P-256 or P-384, hashed with `hash` or, by default, the curve's hash.
 */
async function verify(spki: Uint8Array, signature: Uint8Array, data: Uint8Array, hash?: Hash): Promise<boolean> {
  let curve: { name: string; size: number; hash: Hash } | undefined;
  let raw: Uint8Array;
  try {
    const [algorithm] = children(readDer(spki, 0));
    curve = CURVES[oid(children(algorithm!)[1]!.value)];
    if (curve === undefined) return false;
    raw = rawSignature(signature, curve.size);
  } catch {
    return false;
  }
  const key = await crypto.subtle.importKey('spki', buffer(spki), { name: 'ECDSA', namedCurve: curve.name }, false, ['verify']);
  return crypto.subtle.verify({ name: 'ECDSA', hash: hash ?? curve.hash }, key, buffer(raw), buffer(data));
}

/** ECDSA's DER signature, a SEQUENCE of r and s, as WebCrypto's r and s of `size` bytes each. */
function rawSignature(der: Uint8Array, size: number): Uint8Array {
  const [r, s] = children(readDer(der, 0));
  const raw = new Uint8Array(size * 2);
  [r!, s!].forEach(({ value }, i) => {
    const integer = value.subarray(value.findIndex((byte) => byte !== 0));
    if (integer.length > size) throw new Error('a signature is too long');
    raw.set(integer, size * (i + 1) - integer.length);
  });
  return raw;
}

/** DSSE's pre-authentication encoding of a payload and its type. */
function pae(type: string, payload: Uint8Array): Uint8Array {
  const typeBytes = utf8(type);
  return concat(utf8(`DSSEv1 ${typeBytes.length} `), typeBytes, utf8(` ${payload.length} `), payload);
}

// --- Bytes ---

const utf8 = (text: string) => new TextEncoder().encode(text);

const buffer = (bytes: Uint8Array) => bytes.slice().buffer;

const sha256 = async (bytes: Uint8Array) => new Uint8Array(await crypto.subtle.digest('SHA-256', buffer(bytes)));

function concat(...parts: Uint8Array[]): Uint8Array {
  const bytes = new Uint8Array(parts.reduce((size, part) => size + part.length, 0));
  parts.reduce((at, part) => (bytes.set(part, at), at + part.length), 0);
  return bytes;
}

const equal = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((byte, i) => byte === b[i]);

const toHex = (bytes: Uint8Array) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');

const toBase64 = (bytes: Uint8Array) => btoa(Array.from(bytes, (byte) => String.fromCharCode(byte)).join(''));

function fromBase64(value: unknown, what: string): Uint8Array {
  if (typeof value !== 'string') {
    throw invalid(`${what}'s attestation is missing a value`);
  }
  try {
    return Uint8Array.from(atob(value), (char) => char.charCodeAt(0));
  } catch {
    throw invalid(`${what}'s attestation has a value that isn't base64`);
  }
}

/** The DER certificate in a log entry's base64 of its PEM. */
function fromPem(value: string, what: string): Uint8Array {
  const pem = new TextDecoder().decode(fromBase64(value, what));
  const match = /^-----BEGIN CERTIFICATE-----([A-Za-z0-9+/=\s]+)-----END CERTIFICATE-----\s*$/.exec(pem);
  return match === null ? new Uint8Array() : fromBase64(match[1]!.replace(/\s+/g, ''), what);
}

// --- JSON ---

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

function field(object: unknown, key: string, what: string): unknown {
  if (!isObject(object) || !(key in object)) {
    throw invalid(`${what}'s attestation has no ${key}`);
  }
  return object[key];
}

function text(value: unknown, what: string): string {
  if (typeof value !== 'string') throw invalid(`${what}'s attestation has a value that isn't text`);
  return value;
}

function integer(value: unknown, what: string): number {
  const number = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;
  if (typeof number !== 'number' || !Number.isSafeInteger(number) || number < 0) throw invalid(`${what}'s attestation has a value that isn't a whole number`);
  return number;
}

function json(bytes: Uint8Array, what: string): unknown {
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw invalid(`${what}'s attestation has a part that isn't JSON`);
  }
}

const within = ({ start, end }: ValidFor, at: number) => at * 1000 >= Date.parse(start) && (end === undefined || at * 1000 <= Date.parse(end));

const invalid = (message: string) => new ProvenanceError('invalid', message);

const unsupported = (message: string) => new ProvenanceError('unsupported', message);
