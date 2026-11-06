// The workspace's own widgets, which the assistant writes: making, validating and getting one.

import type { ManifestSetting, ManifestSlot, ManifestWidget } from '../widgets.ts';
import type { InstalledWidget } from './installed.ts';

/**
 * The workspace's own widget, as the assistant writes it: its widget part, but for its icon,
 * with its description, script and stylesheet. The app gives it the rest of its widget.json: its
 * name and version, which it keeps from one change to the next, its licence and repository, and an
 * icon for its kind.
 */
export interface WidgetDraft {
  kind: ManifestWidget['kind'];
  /** Its type, which a dagboard saves as a widget node's widgetSubtype, and no other widget has. */
  type: string;
  /** What it shows or takes. */
  description: string;
  inputs: ManifestSlot[];
  outputs: ManifestSlot[];
  settings: ManifestSetting[];
  /** A visualization's size when it's added, in the output panel's grid units. Default: 6 by 4. */
  layout?: { w: number; h: number };
  /** One classic script with no imports, of MAX_SCRIPT_BYTES at most. */
  script: string;
  stylesheet?: string;
}

export interface CreateWidgetResponse {
  /** The widget, as installed. */
  widget: InstalledWidget;
  /** Whether it changed an own widget of its type made before, rather than adding one. */
  changed: boolean;
}

export interface ValidateWidgetResponse {
  /** Why the draft can't be made, each in a sentence: none when it can. */
  problems: string[];
}

export interface GetWidgetRequest {
  /** The type of the widget, as a dagboard names it. */
  type: string;
}
