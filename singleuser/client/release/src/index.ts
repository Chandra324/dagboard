// The window's side of the app's releases. The build's side is @microquant/release/build,
// and the Service Worker is @microquant/release/sw.js.

export {
  checkPath, INDEX_FILE, isExternal, parseRelease, RELEASE_FILE, RELEASE_FORMAT, releaseChannel, releaseInfo, type Release, type ReleaseFile,
  type ReleaseInfo, type ReleaseReady, type ReleaseRequest, type ReleaseStatus,
} from './protocol.ts';
export { onReleaseReady, releaseStatus, type ReleaseController } from './window.ts';
