import type { DashboardSettingsReport } from '@microquant/model/dashboards/types/DashboardWrapper';

/** A header or footer of the report's Page Setup: its left, center and right texts. */
export type PageSetupFields = DashboardSettingsReport['header'];

/** Whether a header or footer of the Page Setup has any text, and so prints. */
export function hasFields(fields: PageSetupFields | undefined): boolean {
  return (
    fields !== undefined &&
    [fields.left, fields.center, fields.right].some(
      (text) => (text ?? '').trim() !== ''
    )
  );
}

/**
 * A header's or footer's text with its placeholders, such as `${date}`, filled in from `values`.
 * A placeholder with no value, such as `${pageCount}` in the browser's print, which only the
 * browser knows, is left out.
 */
export function fillPlaceholders(
  template: string,
  values: Record<string, string>
): string {
  return template.replace(/\$\{(\w+)\}/g, (_, key: string) => values[key] ?? '');
}

/** A header or footer with each of its texts filled in from `values`. */
export function fillFields(
  fields: PageSetupFields,
  values: Record<string, string>
): PageSetupFields {
  return {
    left: fillPlaceholders(fields.left ?? '', values).trim(),
    center: fillPlaceholders(fields.center ?? '', values).trim(),
    right: fillPlaceholders(fields.right ?? '', values).trim(),
  };
}

/**
 * `${currentUrl}`'s value: the dagboard's address, its origin and path, which a reader of the
 * printed page can open. The report's own query, `?layout=report`, is left out. Letters
 * outside ASCII, such as a Cyrillic or CJK dagboard name's, are shown as written; a space and the
 * rest of ASCII stay percent-encoded, so that the address still works as a link.
 */
export function currentUrl(
  location: Pick<Location, 'origin' | 'pathname'> = window.location
): string {
  const path = location.pathname.replace(/(%[89a-f][0-9a-f])+/gi, (bytes) => {
    try {
      return decodeURIComponent(bytes);
    } catch {
      return bytes;
    }
  });
  return `${location.origin}${path}`;
}
