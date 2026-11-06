// The single-user edition's Bundles methods: exporting the workspace, or some of
// its dagboards, as one file, previewing what importing a bundle would do, and importing one, with
// where the dagboards imported from outside the app came from, and the user's trust in them,
// a bundle from outside opened in a sandbox of its own, whose dagboards compute without
// the user trusting it, and the link that opens a dagboard from where it lives, a git repo,
// a folder or a cloud drive, which a shared repo's README gives, the Share button builds
// and the app's `/open` route reads, and the push of the workspace to the repo it's
// shared in, through the host's API, with the user's token for that host. The app's
// backend-worker calls the methods and the monoserver serves them, over the postMessage RPC
// (rpc.ts). They have no gateway method and no proto, since the multi-user edition has no Bundles,
// so their names are in the `singleuser.` package, which no gateway method uses. A bundle crosses
// the port as bytes, a Uint8Array, which postMessage copies as it is.
//
// Both ends are here because backend-worker and the monoserver may share only the contracts.
//
// The declarations are in bundles/, one module per area, and re-exported here.

export {
  CLOSE_SANDBOX, DAGBOARD_SOURCE, EXPORT_BUNDLE, HOST_TOKEN_METADATA, IMPORT_BUNDLE, LIST_SOURCES, OPEN_SANDBOX, PREVIEW_BUNDLE, PUSH_REPO,
  READ_SOURCE, SANDBOX_METADATA, TRUST_DAGBOARD, UPDATE_SOURCE,
} from './bundles/methods.ts';
export type {
  BundleConflicts, BundleIds, BundleImport, BundlePreview, BundleSearchMetadata, BundleWidget, ExportBundleRequest, ImportBundleRequest,
  PreviewBundleRequest, UntrustedBundle, UntrustedFile,
} from './bundles/export-import.ts';
export type { CloseSandboxRequest, OpenSandboxRequest, OpenedSandbox } from './bundles/sandbox.ts';
export type { PushRepoRequest, RepoPush } from './bundles/push.ts';
export type { DagboardSource, DagboardSourceRequest, TrustDagboardRequest } from './bundles/dagboard-sources.ts';
export {
  SOURCE_LIMIT_BYTES, SOURCE_LIMIT_FILES, originName, type BundleOrigin, type SourceRead, type SourceRequest, type SourceUpdate,
  type UpdateSourceRequest, type UpdatedFile,
} from './bundles/outside-sources.ts';
export { dagboardNameMessage, dagboardNameProblem, titleFileName, type DagboardNameProblem } from './bundles/file-names.ts';
export {
  EMPTY_REPO, GIT_HOSTS_ERROR_DOMAIN, hostedRepo, repoUrlOf, withoutCredentials, type HostedRepo, type RepoUrl,
} from './bundles/hosted-repos.ts';
export {
  APP_URL, DRIVE_PROVIDERS, LINK_DRIVES, OPEN_ROUTE, isRef, linkProvider, openLink, readOpenLink, type DriveProvider, type OpenSource,
  type OpenTarget,
} from './bundles/open-links.ts';
