/**
 * The purpose of this function is to prevent Hot Reloads from re-initializing certain values in dev-mode.
 *
 * In production, we DO NOT want to save these values to globalThis; but in development, it is a useful tool to
 * prevent re-initializing certain values on Hot Reloads.
 *
 * An example of a time this is useful is when we create context.
 * IFF we create context and then down the tree we modify code which causes a hot-reload, it
 * becomes possible for the context to switch and the sub-components depending on the context to not be
 * aware of it and cause a crash.
 */
export function hotModuleReplacementWrapper<T>(key: string, value: T) {
  if (process.env.NODE_ENV === 'development') {
    const gt = globalThis as unknown as Record<string, T>;
    const globalValue = gt[key];
    if (globalValue !== undefined) {
      return globalValue;
    }
    gt[key] = value;
  }
  return value;
}

/**
 * The purpose of this function is to prevent Hot Reloads from re-initializing certain values in dev-mode.
 *
 * An example of a time this is useful is when we create the router that depends on ORG_DETAILS.
 * IFF we create router and then down the tree we modify code which causes a hot-reload, it
 * becomes possible for the router to re-initialize and the app to behave in an unexpected way.
 */
export function hotModuleInitWrapper<T>(key: string): T {
  if (process.env.NODE_ENV === 'development') {
    const gt = globalThis as unknown as Record<string, T>;
    const globalValue = gt[key];
    if (globalValue !== undefined) {
      return globalValue;
    }
  }
  return undefined as unknown as T;
}

/**
 * The purpose of this function is to be used in conjunction with hotModuleInitWrapper.  It is to take the value defined in the params
 * and to set it on globalThis.  This is useful for when we are in test and we want to prevent issues with HMR when it would try and reset initial values.
 */
export function hotModuleSetterWrapper<T>(key: string, value: T): T {
  if (process.env.NODE_ENV === 'development') {
    const gt = globalThis as unknown as Record<string, T>;
    gt[key] = value;
  }
  return value;
}
