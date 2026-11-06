/**
 * A type helper that extracts the resolved type from a Promise.
 */
type UnwrapPromise<T> = T extends Promise<infer U> ? U : T;

/**
 * The functions to call, each with no arguments, that return Promises. Their return type is
 * `unknown`, and not `Promise<unknown>`, so that it doesn't infer the type of a generic call's
 * result, such as `ensureQueryData`'s data, as `unknown`.
 */
type PromiseFnMap = Record<string, () => unknown>;

/** The values that the functions' promises resolve to, by the same keys */
type Resolved<T extends PromiseFnMap> = {
  [K in keyof T]: UnwrapPromise<ReturnType<T[K]>>;
};

/**
 * A utility function that:
 * - Accepts an object where each value is a function returning a Promise.
 * - Awaits all the promises in parallel via Promise.all.
 * - Returns an object with the same keys, but containing the resolved values.
 */
export async function ensureAll<T extends PromiseFnMap>(
  promiseFns: T
): Promise<Resolved<T>> {
  // 1. Extract the keys
  const keys = Object.keys(promiseFns) as (keyof T)[];

  // 2. Call each function to get a promise
  const promises = keys.map((key) => promiseFns[key]!());

  // 3. Wait for all promises to resolve
  const results = await Promise.all(promises);

  // 4. Combine keys with results
  const resultObj = {} as Resolved<T>;
  keys.forEach((key, index) => {
    // The result of the promise from the function at `key`, which Promise.all keeps in order
    resultObj[key] = results[index] as Resolved<T>[typeof key];
  });

  // 5. Return them in an object with the same keys
  return resultObj;
}
