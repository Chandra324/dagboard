export function buildNestedObjectFromTemplateKey(
  templateKey: string,
  parsedValue: unknown
) {
  const keys = templateKey.split('.');
  return keys.reduceRight((acc, key) => {
    const obj = { [key]: acc };
    return obj;
  }, parsedValue as unknown);
}
