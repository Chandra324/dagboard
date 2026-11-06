import type { NamedVariable } from '@microquant/model/dashboards/types/LatestWidgetConfig';
import stableStringify from 'fast-json-stable-stringify';

export async function makeHash(values: NamedVariable[]): Promise<string> {
  // deterministically stringify
  const str = stableStringify(values);

  // get the raw bytes of that string
  const data = new TextEncoder().encode(str);

  // hash them via Web Crypto
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);

  // convert ArrayBuffer > hex string
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const hashHex = hashArray
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');

  return hashHex;
}
