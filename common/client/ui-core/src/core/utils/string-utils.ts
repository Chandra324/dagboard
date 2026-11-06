/**
 * Splits a string into an array of substrings based on a delimiter with an option maxParts limit.
 *
 * Example:
 * split("one.two.three", ".", 2) => ["one", "two.three"]
 */
export function split(
  str: string,
  delimiter: string,
  maxParts?: number
): string[] {
  if (!delimiter) return [str]; // Prevent infinite loop if delimiter is empty
  if (maxParts === undefined || maxParts < 1) return str.split(delimiter); // Default behavior

  const result: string[] = [];
  let remaining = str || '';

  for (let i = 1; i < maxParts; i++) {
    const index = remaining.indexOf(delimiter);
    if (index === -1) break; // No more delimiters, stop splitting

    result.push(remaining.slice(0, index));
    remaining = remaining.slice(index + delimiter.length);
  }

  result.push(remaining); // Add the remaining part of the string
  return result;
}
