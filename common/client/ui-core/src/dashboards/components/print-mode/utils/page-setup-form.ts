// The report's Page Setup form: its fields, the values it starts from, and the report settings
// it saves.
import { t } from '@microquant/model/core/i18n/locale';
import {
  REPORT_ORIENTATIONS,
  REPORT_PAPER_SIZES,
  type DashboardSettingsReport,
} from '@microquant/model/dashboards/types/DashboardWrapper';
import type {
  Prettify,
  ValuesFromFields,
} from '@microquant/ui-kit/core/common/CommonForm/CommonForm.types.ts';

import { marginError } from './report-page.ts';

/** The placeholders that a header's or footer's text field suggests */
const HEADER_FOOTER_SUGGESTIONS = [
  '${date}',
  '${dashboardName}',
  '${pageCount}',
  '${currentUrl}',
];

const marginField = <N extends string>(name: N, label: string) =>
  ({
    section: t('Margins (inches)'),
    label,
    name,
    type: 'float',
    container: 'scalar',
    isValid: marginError,
  }) as const;

const headerFooterField = <N extends string>(
  section: string,
  name: N,
  label: string
) =>
  ({
    section,
    label,
    name,
    type: 'autocomplete',
    container: 'scalar',
    options: HEADER_FOOTER_SUGGESTIONS,
    clearable: true,
  }) as const;

/** The Page Setup's fields: the paper, then its margins, header and footer, each in a section. */
export function pageSetupFields() {
  return [
    {
      label: t('Orientation'),
      name: 'orientation',
      type: 'select',
      container: 'scalar',
      options: REPORT_ORIENTATIONS.map((value) => ({
        label: value === 'Landscape' ? t('Landscape') : t('Portrait'),
        value,
      })),
    },
    {
      label: t('Paper size'),
      name: 'paperSize',
      type: 'select',
      container: 'scalar',
      options: Object.keys(REPORT_PAPER_SIZES).map((value) => ({
        label: value,
        value,
      })),
    },
    marginField('topMargins', t('Top')),
    marginField('leftMargins', t('Left')),
    marginField('bottomMargins', t('Bottom')),
    marginField('rightMargins', t('Right')),
    headerFooterField(t('Header'), 'headerLeft', t('Header Left')),
    headerFooterField(t('Header'), 'headerCenter', t('Header Center')),
    headerFooterField(t('Header'), 'headerRight', t('Header Right')),
    headerFooterField(t('Footer'), 'footerLeft', t('Footer Left')),
    headerFooterField(t('Footer'), 'footerCenter', t('Footer Center')),
    headerFooterField(t('Footer'), 'footerRight', t('Footer Right')),
  ] as const;
}

/** The Page Setup's values, by field name. */
export type PageSetupValues = Prettify<
  ValuesFromFields<ReturnType<typeof pageSetupFields>>
>;

/** The Page Setup's values for a report's settings. */
export function pageSetupValues({
  orientation,
  paperSize,
  margins,
  header,
  footer,
}: DashboardSettingsReport): PageSetupValues {
  return {
    orientation,
    paperSize,
    topMargins: margins.top,
    leftMargins: margins.left,
    bottomMargins: margins.bottom,
    rightMargins: margins.right,
    headerLeft: header.left,
    headerCenter: header.center,
    headerRight: header.right,
    footerLeft: footer.left,
    footerCenter: footer.center,
    footerRight: footer.right,
  };
}

/**
 * The report's settings from the Page Setup's values. A field left empty gets its default: a
 * landscape A4 page, no margin and no text.
 */
export function reportFromPageSetup(
  values: PageSetupValues
): DashboardSettingsReport {
  return {
    orientation:
      (values.orientation as DashboardSettingsReport['orientation']) ||
      'Landscape',
    paperSize:
      (values.paperSize as DashboardSettingsReport['paperSize']) || 'A4',
    margins: {
      top: values.topMargins || 0,
      left: values.leftMargins || 0,
      bottom: values.bottomMargins || 0,
      right: values.rightMargins || 0,
    },
    header: {
      left: values.headerLeft || '',
      center: values.headerCenter || '',
      right: values.headerRight || '',
    },
    footer: {
      left: values.footerLeft || '',
      center: values.footerCenter || '',
      right: values.footerRight || '',
    },
  };
}
