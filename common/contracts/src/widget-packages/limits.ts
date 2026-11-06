// The names of a package's manifest and file, and the sizes the app takes.

/** The manifest's name in a package. */
export const MANIFEST_FILE = 'widget.json';
/** The name ending of a package file. */
export const PACKAGE_EXTENSION = '.tgz';
/** The largest package file the app takes, in bytes. */
export const MAX_PACKAGE_BYTES = 10 * 1024 * 1024;
/** The most a package file may hold once unzipped, in bytes, so a small file can't unzip into a huge one. */
export const MAX_UNPACKED_BYTES = 50 * 1024 * 1024;
/** The largest script, in bytes of UTF-8, that the workspace's own widget may have, its libraries bundled in. */
export const MAX_SCRIPT_BYTES = 1024 * 1024;
