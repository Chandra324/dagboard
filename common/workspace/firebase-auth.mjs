// Firebase Auth's web SDK, which the multi-user edition signs in with, and which the single-user
// app may use only for subscribers' sign-in: in the app's lazy sign-in module, which
// Settings loads only when someone signs in, and in its sign-in page, account-sign-in.html. Free
// use loads neither. Firebase's packages stay enterprise packages everywhere else (enterprise.mjs);
// the boundary, manifest and bundle checks allow them here only.

/** Firebase's npm packages. A name ending in / covers a whole scope. */
export const firebaseAuthPackages = ['firebase', '@firebase/'];

/** The one manifest that may declare them: the app's. */
export const firebaseAuthManifest = 'singleuser/client/app/package.json';

/**
 * The files that may import them, relative to the repo root: the lazy sign-in module, and the
 * sign-in page's folder. A name ending in / covers a folder.
 */
export const firebaseAuthFiles = ['singleuser/client/app/src/account/firebase.ts', 'singleuser/client/app/src/account-sign-in/'];

/**
 * Whether name is one of Firebase's packages.
 * @param {string} name
 */
export function isFirebaseAuth(name) {
  return firebaseAuthPackages.some((n) => (n.endsWith('/') ? name.startsWith(n) : name === n));
}
