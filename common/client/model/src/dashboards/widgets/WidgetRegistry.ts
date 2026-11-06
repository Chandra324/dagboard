import type { WidgetNodeType } from '../types/DashboardWrapper.ts';
import type {
  WidgetConfig,
  WidgetConfigOf,
  WidgetKind,
} from '../types/LatestWidgetConfig.ts';

/** A widget in a registry: its config, and what an app adds to it, such as its component. */
export interface WidgetEntry {
  config: WidgetConfig;
}

/** An entry whose config is of kind K. */
type WidgetEntryOf<E extends WidgetEntry, K extends WidgetKind> = E & {
  config: WidgetConfigOf<K>;
};

/**
 * The widgets an app has. model's converters and ui-core are given it rather than import the widgets, so that widgets
 * that aren't compiled in can join it later. A widget is known by its kind and its type.
 */
export interface WidgetRegistry<E extends WidgetEntry = WidgetEntry> {
  /** The widget of this kind and type, if the app has it. */
  get<K extends WidgetKind>(
    kind: K,
    subType: string
  ): WidgetEntryOf<E, K> | undefined;
  /** The widgets of this kind, sorted by type. */
  list<K extends WidgetKind>(kind: K): readonly WidgetEntryOf<E, K>[];
}

/** Returns a registry of `entries`. It throws when two widgets of a kind have the same type. */
export function createWidgetRegistry<E extends WidgetEntry>(
  entries: readonly E[]
): WidgetRegistry<E> {
  const byKind: Record<WidgetKind, Map<string, E>> = {
    input: new Map(),
    visualization: new Map(),
  };
  entries.forEach((entry) => {
    const { kind, subType } = entry.config;
    if (byKind[kind].has(subType)) {
      throw new Error(`Two widgets were found with the same type ${subType}`);
    }
    byKind[kind].set(subType, entry);
  });
  const sorted = (kind: WidgetKind) =>
    [...byKind[kind].values()].sort((a, b) =>
      a.config.subType < b.config.subType
        ? -1
        : a.config.subType > b.config.subType
          ? 1
          : 0
    );
  const lists: Record<WidgetKind, E[]> = {
    input: sorted('input'),
    visualization: sorted('visualization'),
  };
  // A widget is filed under its config's kind, so the entries of a kind have configs of that kind.
  return {
    get: <K extends WidgetKind>(kind: K, subType: string) =>
      byKind[kind].get(subType) as WidgetEntryOf<E, K> | undefined,
    list: <K extends WidgetKind>(kind: K) =>
      lists[kind] as unknown as readonly WidgetEntryOf<E, K>[],
  };
}

/** The kind of widget a node is: an input, in an input panel, or a visualization, in an output panel's grid. */
export function widgetKindOf(node: WidgetNodeType): WidgetKind {
  return node.type == 'inpWidget' ? 'input' : 'visualization';
}
