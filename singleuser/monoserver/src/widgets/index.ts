// The outside widget packages the workspace keeps, the sources they may come from
// and the publishers allowed, and their methods for the port router.

export { InstalledWidgets, listed, storedWidget, WIDGET_TYPE, widgetKey, widgetObject, type InstalledWidgetsOptions, type StoredWidget } from './installed.ts';
export { WidgetService } from './service.ts';
export { sourcesObject, storedPublishers, storedSources, PACKAGE_SOURCES, PackageSources, type PackageSourcesOptions } from './sources.ts';
