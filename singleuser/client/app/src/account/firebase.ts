// The lazy sign-in module: Firebase Auth's SDK on the app's page, which Settings imports
// only when someone signs in, or when this browser remembers a session. It's the app's only module
// with Firebase in it, but the sign-in page's (common/workspace/firebase-auth.mjs). It has no
// redirect resolver, so it never loads Google's script or the /__/auth/ frame, which the page's
// cross-origin isolation blocks: Google's sign-in runs in the sign-in page, and leaves its session
// in Firebase's IndexedDB, which this reads. Email and password sign in here, on
// identitytoolkit.googleapis.com, and fresh ID tokens come from securetoken.googleapis.com. The
// browser tests' fake speaks the Auth emulator's protocol, on the app's own origin.
import { initializeApp, type FirebaseApp } from '@firebase/app';
import {
  connectAuthEmulator, createUserWithEmailAndPassword, deleteUser, indexedDBLocalPersistence, initializeAuth, sendEmailVerification, sendPasswordResetEmail,
  signInWithEmailAndPassword, signOut as firebaseSignOut, type Auth, type User,
} from '@firebase/auth';
import { appBaseUrl } from '../app-origin.ts';
import { rememberSignIn, type AccountConfig } from './config.ts';
import { signInEnded } from './sign-in-errors.ts';
import type { AccountAuth, Session } from './types.ts';

// A token that Firebase refuses because the sign-in ended has signed the user out, so the browser
// forgets the session too, and the next visit loads no Firebase for it
const session = (user: User): Session => ({
  email: user.email ?? '',
  verified: user.emailVerified,
  idToken: async (force) => {
    try {
      return await user.getIdToken(force);
    } catch (error) {
      if (signInEnded(error)) {
        rememberSignIn(false);
      }
      throw error;
    }
  },
});

let started: { app: FirebaseApp; auth: Auth } | undefined;

/** Firebase Auth for `config`, on this page, with its authDomain on the app's own host: one per page. */
export function accountAuth(config: AccountConfig): AccountAuth {
  started ??= (() => {
    const app = initializeApp({ apiKey: config.apiKey, projectId: config.projectId, authDomain: location.host });
    const auth = initializeAuth(app, { persistence: indexedDBLocalPersistence });
    if (config.fake) {
      connectAuthEmulator(auth, new URL(appBaseUrl()).origin, { disableWarnings: true });
    }
    return { app, auth };
  })();
  const { auth } = started;
  return {
    async current() {
      await auth.authStateReady();
      const user = auth.currentUser;
      if (!user) {
        return null;
      }
      if (!user.emailVerified) {
        // The email may have been verified since: a new token then says so. A sign-in that ended
        // since signs out instead
        await user.reload().catch(() => undefined);
        if (auth.currentUser !== user) {
          return null;
        }
        if (user.emailVerified) {
          await user.getIdToken(true).catch(() => undefined);
        }
      }
      return session(user);
    },
    async signInWithEmail(email, password) {
      return session((await signInWithEmailAndPassword(auth, email, password)).user);
    },
    async createAccount(email, password) {
      return session((await createUserWithEmailAndPassword(auth, email, password)).user);
    },
    async sendVerification() {
      if (auth.currentUser) {
        await sendEmailVerification(auth.currentUser);
      }
    },
    async sendPasswordReset(email) {
      await sendPasswordResetEmail(auth, email);
    },
    async signOut() {
      await firebaseSignOut(auth);
    },
    async deleteAccount() {
      if (auth.currentUser) {
        await deleteUser(auth.currentUser);
      }
    },
  };
}
