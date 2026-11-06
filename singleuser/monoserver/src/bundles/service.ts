// The Bundles methods over the workspace's bundles, for the port router. They're the
// single-user edition's own, `singleuser.Bundles/<Method>`, with no gateway method or proto, and
// a bundle crosses the port as bytes (@microquant/contracts/bundles). ReadSource reads a source
// from outside the app, which the user adds or opens from a link, into a bundle, and UpdateSource
// takes what changed in one since the user trusted it. PushRepo pushes the workspace to the
// repo it's shared in, with the user's token for the host, which its metadata alone brings.

import {
  DAGBOARD_SOURCE, EXPORT_BUNDLE, HOST_TOKEN_METADATA, hostedRepo, IMPORT_BUNDLE, LIST_SOURCES, PREVIEW_BUNDLE, PUSH_REPO, READ_SOURCE, TRUST_DAGBOARD,
  UPDATE_SOURCE, type BundleConflicts, type BundleOrigin, type PushRepoRequest,
} from '@microquant/contracts/bundles';
import { Code, RpcError, type CallContext } from '@microquant/contracts/rpc';
import { SourceReader, sourceRequest } from './read-source.ts';
import { readOrigin } from './sources.ts';
import type { WorkspaceBundles } from './workspace.ts';

/**
 * Methods whose bodies and answers may hold bytes, each from a request body, and the call's context
 * for those that read its metadata or stop with its signal, to its answer. A failure rejects with
 * an RpcError.
 */
export type PortMethods = Record<string, (body: unknown, context: CallContext) => Promise<unknown>>;

export class BundleService {
  private readonly bundles: WorkspaceBundles;
  private readonly sources: SourceReader;

  constructor(bundles: WorkspaceBundles, sources: SourceReader = new SourceReader()) {
    this.bundles = bundles;
    this.sources = sources;
  }

  methods(): PortMethods {
    return {
      [EXPORT_BUNDLE]: (body) => {
        const request = fields(body, 'ExportBundleRequest');
        if (!share(request)) {
          return this.bundles.export(dagboards(request));
        }
        if (dagboards(request) !== undefined) {
          throw invalid('a repo to share is the whole workspace: share takes no dagboards');
        }
        return this.bundles.exportRepo();
      },
      [PREVIEW_BUNDLE]: (body) => this.bundles.preview(bundle(fields(body, 'PreviewBundleRequest'))),
      [IMPORT_BUNDLE]: (body) => {
        const request = fields(body, 'ImportBundleRequest');
        return this.bundles.import(bundle(request), request.conflicts as BundleConflicts, importOptions(request));
      },
      [DAGBOARD_SOURCE]: (body) => this.bundles.source(dagboard(fields(body, 'DagboardSourceRequest'))),
      [TRUST_DAGBOARD]: (body) => this.bundles.trust(dagboard(fields(body, 'TrustDagboardRequest'))),
      [READ_SOURCE]: (body) => this.sources.read(sourceRequest(fields(body, 'SourceRequest'))),
      [LIST_SOURCES]: () => this.bundles.listSources(),
      [UPDATE_SOURCE]: (body) => {
        const request = fields(body, 'UpdateSourceRequest');
        const ids = dagboards(request);
        const origin = readOrigin(request.origin);
        if (ids === undefined || !origin) {
          throw invalid('an update names its dagboards, and the origin of the source it read');
        }
        return this.bundles.update(ids, bundle(request), origin, importOptions({ untrusted: request.untrusted }));
      },
      [PUSH_REPO]: (body, { metadata }) => {
        const request = pushRequest(fields(body, 'PushRepoRequest'));
        const token = metadata[HOST_TOKEN_METADATA]?.trim();
        if (!token) {
          throw new RpcError(Code.UNAUTHENTICATED, `Paste your token for ${request.repo.host} first: the app pushes with it.`);
        }
        return this.bundles.pushRepo(request, token);
      },
    };
  }
}

function fields(body: unknown, what: string): Record<string, unknown> {
  if (body === null || body === undefined) {
    return {};
  }
  if (typeof body !== 'object' || Array.isArray(body)) {
    throw invalid(`${what} must be an object`);
  }
  return body as Record<string, unknown>;
}

// The chosen dagboards, or undefined for the whole workspace
function dagboards({ dagboards: ids }: Record<string, unknown>): string[] | undefined {
  if (ids === undefined || ids === null) {
    return undefined;
  }
  if (!Array.isArray(ids) || ids.some((id) => typeof id !== 'string')) {
    throw invalid('dagboards must be a list of dagboard ids');
  }
  return ids as string[];
}

// Whether the request asks for the workspace as a repo to share
function share({ share: asked }: Record<string, unknown>): boolean {
  if (asked !== undefined && asked !== null && typeof asked !== 'boolean') {
    throw invalid('share must be true or false');
  }
  return asked === true;
}

// An import's options: whether it's untrusted, and the source the user trusted, a file's name or a source's origin
function importOptions({ untrusted, source }: Record<string, unknown>): { untrusted?: boolean; source?: string | BundleOrigin } {
  if (untrusted !== undefined && untrusted !== null && typeof untrusted !== 'boolean') {
    throw invalid('untrusted must be true or false');
  }
  const origin = typeof source === 'string' ? undefined : readOrigin(source);
  if (origin === null) {
    throw invalid('source must be the name of the file the bundle came from, or the origin of a source');
  }
  return { ...(untrusted === true && { untrusted }), ...(typeof source === 'string' ? { source } : origin && { source: origin }) };
}

// A push's repo, on GitHub or GitLab, its commit's message, and whether it goes on top of a branch that moved
function pushRequest({ repo, message, onTop }: Record<string, unknown>): PushRepoRequest {
  const { host, path } = (repo ?? {}) as { host?: unknown; path?: unknown };
  const named = typeof host === 'string' && typeof path === 'string' ? hostedRepo(`https://${host}/${path}`) : undefined;
  if (named === undefined || named.host !== host || named.path !== path) {
    throw invalid('repo must be a repo on github.com or gitlab.com, as {host, path}');
  }
  if (typeof message !== 'string' || message.trim() === '') {
    throw invalid("message must be the commit's message");
  }
  if (onTop !== undefined && onTop !== null && typeof onTop !== 'boolean') {
    throw invalid('onTop must be true or false');
  }
  return { repo: named, message: message.trim(), ...(onTop === true && { onTop }) };
}

function dagboard({ dagboard: id }: Record<string, unknown>): string {
  if (typeof id !== 'string' || id === '') {
    throw invalid('dagboard must be a dagboard id');
  }
  return id;
}

// The bundle's bytes: a Uint8Array, or any view of an ArrayBuffer, or one
function bundle({ bundle: bytes }: Record<string, unknown>): Uint8Array {
  if (bytes instanceof Uint8Array) {
    return bytes;
  }
  if (ArrayBuffer.isView(bytes)) {
    return new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }
  if (bytes instanceof ArrayBuffer) {
    return new Uint8Array(bytes);
  }
  throw invalid('bundle must be bytes, a Uint8Array');
}

const invalid = (message: string) => new RpcError(Code.INVALID_ARGUMENT, message);
