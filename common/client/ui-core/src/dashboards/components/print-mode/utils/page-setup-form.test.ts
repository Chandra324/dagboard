import type { DashboardSettingsReport } from '@microquant/model/dashboards/types/DashboardWrapper';
import { describe, expect, test } from 'vitest';

import {
  pageSetupFields,
  pageSetupValues,
  reportFromPageSetup,
  type PageSetupValues,
} from './page-setup-form.ts';

const report: DashboardSettingsReport = {
  orientation: 'Portrait',
  paperSize: 'LETTER',
  margins: { top: 0.5, left: 0.25, bottom: 1, right: 0.75 },
  header: { left: '${dashboardName}', center: '', right: '${date}' },
  footer: { left: 'Confidential', center: '${pageCount}', right: '' },
};

describe('the Page Setup form', () => {
  test('has a field for each of its values', () => {
    expect(pageSetupFields().map((field) => field.name)).toEqual(
      Object.keys(pageSetupValues(report))
    );
  });

  test('puts the margins, the header and the footer in sections of their own', () => {
    const sections = pageSetupFields().map((field) =>
      'section' in field ? field.section : undefined
    );
    expect(sections).toEqual([
      undefined,
      undefined,
      ...Array(4).fill('Margins (inches)'),
      ...Array(3).fill('Header'),
      ...Array(3).fill('Footer'),
    ]);
  });

  test("starts from the report's settings, and saves them back unchanged", () => {
    expect(pageSetupValues(report)).toMatchObject({
      orientation: 'Portrait',
      topMargins: 0.5,
      rightMargins: 0.75,
      headerRight: '${date}',
      footerLeft: 'Confidential',
    });
    expect(reportFromPageSetup(pageSetupValues(report))).toEqual(report);
  });

  test('saves the defaults for the fields left empty: a landscape A4 page, no margins and no texts', () => {
    const empty = Object.fromEntries(
      pageSetupFields().map((field) => [field.name, undefined])
    ) as unknown as PageSetupValues;
    expect(reportFromPageSetup(empty)).toEqual({
      orientation: 'Landscape',
      paperSize: 'A4',
      margins: { top: 0, left: 0, bottom: 0, right: 0 },
      header: { left: '', center: '', right: '' },
      footer: { left: '', center: '', right: '' },
    });
  });
});
