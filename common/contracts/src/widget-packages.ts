// A widget package as a file: a versioned tarball, `.tgz`, that holds a widget.json and
// the files it names (widgets.ts), at its root or under one folder, as `npm pack` writes `package/`.
// Installing one records its pin: its name, its version and the file's SHA-256, in lower-case hex,
// as the single-user app's release manifest pins its files. The app checks the file against its pin
// when it stores it and each time it reads it, so a package that changed is never framed. Both
// editions read and write packages with this module, and the SDK's build packs them with it.
//
// It also has the single-user edition's Widgets methods: listing and removing the packages the
// workspace keeps, listing, adding and removing the sources the user lets packages come from,
// installing a package from one of them by its name (npm-registry.ts), never from a
// file the user picks, checked first without installing it, so the user sees the scan of
// its code before installing it, and making the workspace's own widgets, which the
// assistant writes. The app's backend-worker calls them and the monoserver serves them,
// over the postMessage RPC (rpc.ts), as Bundles' are (bundles.ts). They have no gateway method and
// no proto, so their names are in the `singleuser.` package.
//
// A dagboard repo keeps its widgets as readable files rather than package files: each in
// the folder of its type, widgets/<type>/, its widget.json with the script and stylesheet it names,
// as the frame runs them. The SDK's build writes that folder, and the single-user app reads it with
// readWidgetFolder().
//
// The declarations are in widget-packages/, one module per area, and re-exported here.

export { MANIFEST_FILE, MAX_PACKAGE_BYTES, MAX_SCRIPT_BYTES, MAX_UNPACKED_BYTES, PACKAGE_EXTENSION } from './widget-packages/limits.ts';
export { WidgetPackageError } from './widget-packages/errors.ts';
export {
  checkPackageFile, packageFiles, readPackageFile, sha256Hex, writePackageFile, type PackageFile, type WidgetPin,
} from './widget-packages/package-file.ts';
export {
  isExactVersion, isPackageName, npmRef, packageFileName, parsePackageRef, parsePackageSpec, type PackageSpec,
} from './widget-packages/npm.ts';
export {
  allowedPublisher, isPublisher, type AddAllowedPublisherRequest, type AllowedPublisher, type ListAllowedPublishersRequest,
  type ListAllowedPublishersResponse, type RemoveAllowedPublisherRequest,
} from './widget-packages/publishers.ts';
export {
  REPO_WIDGETS, readWidgetFolder, widgetFileSha256s, widgetFilesSha256, widgetFolder, widgetFolderFiles, widgetFolders,
} from './widget-packages/repo-folder.ts';
export {
  ADD_ALLOWED_PUBLISHER, ADD_PACKAGE_SOURCE, CHECK_FROM_SOURCE, CREATE_WIDGET, GET_WIDGET, INSTALL_FROM_SOURCE, LIST_ALLOWED_PUBLISHERS,
  LIST_PACKAGE_SOURCES, LIST_WIDGETS, REMOVE_ALLOWED_PUBLISHER, REMOVE_PACKAGE_SOURCE, REMOVE_WIDGET, VALIDATE_WIDGET,
} from './widget-packages/methods.ts';
export type {
  InstalledWidget, ListWidgetsRequest, ListWidgetsResponse, PackageProvenance, RemoveWidgetRequest, WidgetRecord,
} from './widget-packages/installed.ts';
export {
  NPM_REGISTRY, type AddPackageSourceRequest, type CheckFromSourceRequest, type CheckedPackage, type InstallFromSourceRequest,
  type ListPackageSourcesRequest, type ListPackageSourcesResponse, type PackageSource, type RemovePackageSourceRequest,
} from './widget-packages/package-sources.ts';
export type { CreateWidgetResponse, GetWidgetRequest, ValidateWidgetResponse, WidgetDraft } from './widget-packages/own-widgets.ts';
