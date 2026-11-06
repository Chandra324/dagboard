export function addIfNotPresent(
  array: string[],
  value: string | null
): string[] {
  if (value === '' || value === null || array.includes(value)) {
    return array;
  }
  return [...array, value];
}
