// Where a dagboard imported from outside the app came from, and the user's trust in it.

import type { BundleOrigin } from './outside-sources.ts';

export interface DagboardSourceRequest {
  dagboard: string;
}

export interface TrustDagboardRequest {
  dagboard: string;
}

/**
 * Where a dagboard imported from outside the app came from, as the user trusted it. The
 * workspace keeps each one in `.dagboard/sources.json`.
 */
export interface DagboardSource {
  dagboard: string;
  /** The name of what it was imported from: a file's or a folder's, or a repo's `<host>/<path>` (originName). */
  file: string;
  /** Where it came from, for a source the user added: a repo with the commit trusted, a folder or a file. */
  origin?: BundleOrigin;
  /** When the user trusted it, in RFC 3339. */
  trusted: string;
  /** The SHA-256, in base64, of the code of each of the workspace's bricks it used then, by id, `_private/<name>`. */
  bricks: Record<string, string>;
  /**
   * The bricks it uses whose code another import has changed since, by id: while there's one, it
   * opens untrusted, in a read-only preview, until the user trusts it again. The user's own edits
   * don't change it.
   */
  changed: string[];
  /** The SHA-256 of the files of each installed widget it used then, by the widget's type, in lower-case hex. None for a source trusted before. */
  widgets?: Record<string, string>;
  /** The widgets it uses whose files another import has changed since, by type, which lock it as `changed` does. None when there's none. */
  changedWidgets?: string[];
  /**
   * The files of those widgets that changed, by their paths in a repo, `widgets/<type>/<path>`:
   * all of a widget's files for a source trusted before its record kept each file's. None when there's none.
   */
  changedWidgetFiles?: string[];
}
