/** A series' default legend name: its symbol, then a dot and its field when it has one. */
export const DEFAULT_LEGEND_FORMAT = '{symbol}{.field}';

/** An id's symbol before its first dot, and its field, if any, after it. */
export const DEFAULT_ID_REGEX = '^(?<symbol>[^.]*)(\\.(?<field>.*))?$';

/**
 * A series' legend name: `legendFormat` with each placeholder filled from `id`'s match of
 * `idRegex`. A placeholder is braces around a group's name, with any text before or after it,
 * such as "{symbol}" or "{.field}", which gives that text around the group's value, or nothing
 * when the group has none. Every placeholder is filled, the id's text is taken as it is, and a
 * placeholder that names no group stays as typed. An id the regex doesn't match is named by the
 * id itself.
 */
export function legendName(id: string, legendFormat: string, idRegex: RegExp): string {
  const groups = id.match(idRegex)?.groups;
  if (groups === undefined) {
    return id;
  }
  // The longest name first, so "{symbol_name}" is symbol_name's when there are both
  const names = Object.keys(groups).sort((a, b) => b.length - a.length);
  return legendFormat.replace(/\{([^{}]*)\}/g, (placeholder, inside: string) => {
    const name = names.find((n) => inside.includes(n));
    if (name === undefined) {
      return placeholder;
    }
    const value = groups[name];
    if (value === undefined) {
      return '';
    }
    // The text around the name's last place in the braces, as the format has always been read
    const at = inside.lastIndexOf(name);
    return inside.slice(0, at) + value + inside.slice(at + name.length);
  });
}
