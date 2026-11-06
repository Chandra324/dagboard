// The outside widget packages installed, the sources they come from and the publishers allowed.

import type { AllowedPublisher, CheckedPackage, InstalledWidget, PackageSource } from '@microquant/contracts/widget-packages';

/**
 * The outside widget packages installed, each pinned by its name, version and SHA-256,
 * and checked against its pin each time it's read. A package is installed by its name from one of
 * `sources`, never from a file the user picks. The single-user edition keeps them with the
 * workspace, so a dagboard that uses one draws it offline and never calls a source again.
 * backend-http lists the org's, which it records in the org's _Widgets bucket, and fetches each
 * package from its registry, keeping it in the browser.
 */
export interface Widgets {
  /** The installed packages, by name. One whose file fails its check has no `pkg`, and its `problem` says why. */
  list(): Promise<InstalledWidget[]>;
  /**
   * Removes the package `name`, with the others it goes with, as one of several installed together
   * from a source of the edition's own does. Rejects with NOT_FOUND when it isn't installed.
   */
  remove(name: string): Promise<void>;
  /** The sources packages may come from, where the user chooses them: the workspace's, in the single-user edition. */
  sources?: PackageSources;
  /** The publishers packages from a source may come from, beside the sources: the workspace's, in the single-user edition. */
  publishers?: AllowedPublishers;
}

/**
 * A source the app lists: one of npm's, a PackageSource of kind `npm`, or one of a kind of the
 * edition's own, such as a catalogue of its own, which the edition's shell slot names (ui-core's
 * `widgetSources`). The user adds and removes only npm's.
 */
export interface ListedPackageSource {
  kind: string;
  /** Where it answers, with no trailing `/`. */
  url: string;
  /** When the user added it, in RFC 3339: empty for one of the edition's own, which no one adds. */
  added: string;
}

/**
 * The sources the user lets widget packages come from: none until the user adds one, so
 * nothing is installed from the network until then. For now the only one is npm's public registry,
 * NPM_REGISTRY. The single-user edition keeps them with the workspace, and its export leaves them
 * out. Studio's are the org's, which its admins change on the Widget Sources page, so it has no
 * `add` or `remove`, and an org's own npm-compatible registry may be one. An
 * edition may also list sources of its own kinds.
 */
export interface PackageSources {
  /** The sources, in the order they were added. */
  list(): Promise<ListedPackageSource[]>;
  /**
   * Adds the source at `url`, of kind `kind`, and resolves with it: the one there when it was added
   * before. Rejects with INVALID_ARGUMENT for one that isn't npm's public registry.
   */
  add?(kind: 'npm', url: string): Promise<PackageSource>;
  /** Removes the source at `url`, keeping the packages installed from it. Rejects with NOT_FOUND when it isn't added. */
  remove?(url: string): Promise<void>;
  /**
   * Downloads the package `name`, at `version` or its latest, from the source at `url`, checks the
   * tarball against the source's SHA-512, installs it from the package at that source, such as
   * `registry.npmjs.org/@acme/candlestick`, and resolves with it as listed. A package
   * of a name already installed is replaced, at whatever version. Rejects with FAILED_PRECONDITION
   * for a source that isn't added, a tarball it doesn't vouch for or a package of a newer format,
   * INVALID_ARGUMENT for a name or version npm doesn't spell so or a tarball that isn't a valid
   * package, NOT_FOUND for a package or version the source hasn't, UNAVAILABLE when it can't be
   * reached, and ALREADY_EXISTS for a package whose widget's type a built-in widget or another
   * installed package has. With `sha256`, such as the pin check() gave, it installs only that file,
   * and rejects with FAILED_PRECONDITION for another. From a source of the edition's own
   * kind, `name` may stand for several packages, which it installs together, in place of
   * those installed before, and which may take built-in widgets' types: it resolves with the
   * package `name`, or the first, and rejects as that source says.
   */
  install(url: string, name: string, version?: string, sha256?: string): Promise<InstalledWidget>;
  /**
   * Downloads the package and checks it as install() does, without installing it, and resolves with
   * its pin and package, so the app shows the scan of its script and stylesheet before the user
   * installs it, by its pin's version and SHA-256. Rejects as install() does. Default: none,
   * and install() is the only step.
   */
  check?(url: string, name: string, version?: string): Promise<CheckedPackage>;
}

/**
 * The publishers the user allows packages from a source to come from: npm scopes, such as
 * `@acme`, and npm users' names, such as `acme-bot`. None until the user allows one. The
 * single-user edition keeps them with the workspace, beside the sources, and its export leaves them
 * out; the multi-user edition's admins keep them per org, on studio's Widget Sources page, so
 * studio's have no `add` or `remove`.
 */
export interface AllowedPublishers {
  /** The publishers, in the order they were allowed. */
  list(): Promise<AllowedPublisher[]>;
  /**
   * Allows packages from `publisher` on `channel`, and resolves with it, in lower case: the one
   * there when it was allowed before. Rejects with INVALID_ARGUMENT for one npm doesn't spell so.
   */
  add?(channel: 'npm', publisher: string): Promise<AllowedPublisher>;
  /** No longer allows packages from `publisher`, keeping the packages installed from it. Rejects with NOT_FOUND when it isn't allowed. */
  remove?(channel: 'npm', publisher: string): Promise<void>;
}
