// Sizes in bytes as the app writes them, in a module of its own, so a page that shows one, such as
// Settings → Account's storage or a File input, doesn't load what else shows them.
import { numberFormat } from '@microquant/model/core/i18n/locale';

const UNITS = ['byte', 'kilobyte', 'megabyte', 'gigabyte', 'terabyte'];

/** A size in bytes, in the largest unit of a thousand that keeps it at 1 or more, such as 15.8 MB. */
export function formatBytes(bytes: number): string {
  let value = bytes;
  let unit = 0;
  while (value >= 1000 && unit < UNITS.length - 1) {
    value /= 1000;
    unit++;
  }
  return numberFormat({
    style: 'unit',
    unit: UNITS[unit],
    unitDisplay: unit === 0 ? 'long' : 'short',
    maximumFractionDigits: 1,
  }).format(value);
}
