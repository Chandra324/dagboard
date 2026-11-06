// The single-user edition's Bundles methods, each named by its request and what it answers,
// and the call metadata that sends a call to a sandbox or carries the host's token.

const SERVICE = 'singleuser.Bundles';

/** ExportBundleRequest → the bundle, a Uint8Array. */
export const EXPORT_BUNDLE = `${SERVICE}/Export`;
/** PreviewBundleRequest → BundlePreview. */
export const PREVIEW_BUNDLE = `${SERVICE}/Preview`;
/** ImportBundleRequest → BundleImport. */
export const IMPORT_BUNDLE = `${SERVICE}/Import`;
/** DagboardSourceRequest → DagboardSource, or null for a dagboard that didn't come from outside the app. */
export const DAGBOARD_SOURCE = `${SERVICE}/Source`;
/** TrustDagboardRequest → DagboardSource. */
export const TRUST_DAGBOARD = `${SERVICE}/Trust`;
/** SourceRequest → SourceRead. */
export const READ_SOURCE = `${SERVICE}/ReadSource`;
/** Nothing → DagboardSource[]: every dagboard of the workspace that came from outside the app, in id order. */
export const LIST_SOURCES = `${SERVICE}/ListSources`;
/** UpdateSourceRequest → SourceUpdate. */
export const UPDATE_SOURCE = `${SERVICE}/UpdateSource`;
/** OpenSandboxRequest → OpenedSandbox. */
export const OPEN_SANDBOX = `${SERVICE}/OpenSandbox`;
/** CloseSandboxRequest → nothing, null. */
export const CLOSE_SANDBOX = `${SERVICE}/CloseSandbox`;
/** PushRepoRequest, with the host's token in HOST_TOKEN_METADATA → RepoPush. */
export const PUSH_REPO = `${SERVICE}/PushRepo`;

/**
 * The call metadata that sends a call to a sandbox: its value is the sandbox's id, as
 * OpenSandbox answers it, and the call then reads and writes the sandbox's workspace, which holds
 * the bundle alone, rather than the user's. Any method but OpenSandbox's and CloseSandbox's takes it.
 */
export const SANDBOX_METADATA = 'mq-sandbox';

/**
 * The call metadata that carries the user's token for the repo's host to PushRepo, and to
 * Sources' PublishGitBranch, and to no other call: its value is the token, which the window keeps as it keeps the AI key, and the
 * monoserver sends to the host and keeps no copy of.
 */
export const HOST_TOKEN_METADATA = 'mq-host-token';
