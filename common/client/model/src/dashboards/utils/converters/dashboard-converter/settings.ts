import type {
  DagboardSettingsJson,
  ReportLayoutMode_ReportPaperSizeJson,
  ReportLayoutModeJson,
} from '@microquant/contracts/shared/dagboard';
import { cloneDeep, isEqual } from 'lodash-es';

import type {
  DashboardSettings,
  DashboardSettingsReport,
} from '../../../types/DashboardWrapper.ts';
import { DEFAULT_REPORT_SETTINGS } from '../../../types/DashboardWrapper.ts';

// A dagboard's settings both ways. Saving writes the settings back as they were loaded unless
// studio changed them, so the fields studio doesn't know survive a save.

/**
 * Returns studio's settings for a dagboard's settings, apart from subdagboardSelector, which isn't one of them.
 */
export function fromDagboardSettings(
  settings?: DagboardSettingsJson | null
): Omit<DashboardSettings, 'subdagboardSelector'> {
  return {
    // a dagboard without settings refreshes on input change
    refreshOnInputChange:
      settings == undefined ? true : (settings.refreshOnInputChange ?? false),
    automaticRefreshTimeout: settings?.automaticRefreshTimeout || 0,
    hideRefreshButton: settings?.hideRefreshButton || false,
    report: fromReportLayoutMode(settings?.layoutModes?.report),
    loaded: settings ?? undefined,
  };
}

/**
 * Returns the settings to save: the settings as loaded if studio didn't change them, otherwise the settings as loaded
 * with studio's settings written over them.
 */
export function toDagboardSettings({
  subdagboardSelector: _subdagboardSelector,
  ...settings
}: DashboardSettings): DagboardSettingsJson | undefined {
  const { loaded } = settings;
  if (isEqual(fromDagboardSettings(loaded), settings)) {
    return loaded;
  }
  const report = toReportLayoutMode(
    settings.report,
    loaded?.layoutModes?.report
  );
  return {
    ...loaded,
    refreshOnInputChange: settings.refreshOnInputChange,
    automaticRefreshTimeout: settings.automaticRefreshTimeout,
    hideRefreshButton: settings.hideRefreshButton,
    layoutModes:
      loaded?.layoutModes != undefined || report != undefined
        ? { ...loaded?.layoutModes, report }
        : undefined,
  };
}

/**
 * Returns studio's report settings.  A field the report leaves unset has its protobuf default, and a dagboard without
 * report settings gets studio's defaults.
 */
function fromReportLayoutMode(
  report?: ReportLayoutModeJson | null
): DashboardSettingsReport {
  if (report == undefined) {
    return cloneDeep(DEFAULT_REPORT_SETTINGS);
  }
  return {
    orientation: report.orientation === 'LANDSCAPE' ? 'Landscape' : 'Portrait',
    paperSize: report.size || 'A0',
    // Doubles, which protobuf JSON writes as strings only for NaN and the infinities
    margins: {
      top: (report.margins?.top ?? 0) as number,
      right: (report.margins?.right ?? 0) as number,
      bottom: (report.margins?.bottom ?? 0) as number,
      left: (report.margins?.left ?? 0) as number,
    },
    header: {
      left: report.header?.left ?? '',
      center: report.header?.center ?? '',
      right: report.header?.right ?? '',
    },
    footer: {
      left: report.footer?.left ?? '',
      center: report.footer?.center ?? '',
      right: report.footer?.right ?? '',
    },
  };
}

/**
 * Returns the report settings to save: the report settings as loaded if studio didn't change them, otherwise the
 * report settings as loaded, such as its LayoutMode settings, with studio's written over them.
 */
function toReportLayoutMode(
  report: DashboardSettingsReport,
  loaded?: ReportLayoutModeJson | null
): ReportLayoutModeJson | undefined {
  if (isEqual(fromReportLayoutMode(loaded), report)) {
    return loaded ?? undefined;
  }
  return {
    ...loaded,
    orientation: report.orientation === 'Landscape' ? 'LANDSCAPE' : 'PORTRAIT',
    size: report.paperSize as ReportLayoutMode_ReportPaperSizeJson,
    margins: report.margins,
    header: report.header,
    footer: report.footer,
  };
}
