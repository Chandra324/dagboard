// The account service's origin, which the window and the monoserver's worker both use: the
// worker has no localStorage, so it doesn't import config.ts.
import { appBaseUrl } from '../app-origin.ts';

/** The account service's origin for the build's account: the app's own for the browser tests' fake. */
export const accountServiceOf = (config: { service: string; fake?: true }): string => (config.fake ? new URL(appBaseUrl()).origin : config.service);
