// What the app sees of a subscriber's sign-in, apart from the lazy sign-in module that
// gives it (firebase.ts), so that importing these types loads none of Firebase.

/** A signed-in subscriber, as the app sees them. */
export interface Session {
  email: string;
  /** Whether the email is verified: the account service refuses a token without it. */
  verified: boolean;
  /** A fresh Firebase ID token, for the account service, renewed first with `force`. */
  idToken(force?: boolean): Promise<string>;
}

/** What Settings does with Firebase Auth. */
export interface AccountAuth {
  /** The session Firebase keeps in this browser, or null. */
  current(): Promise<Session | null>;
  signInWithEmail(email: string, password: string): Promise<Session>;
  /**
   * Makes an account and signs it in. Settings then sends its email the link to verify it with
   * `sendVerification`, so an email that fails leaves the account signed in.
   */
  createAccount(email: string, password: string): Promise<Session>;
  /** Sends the signed-in email a link to verify it again. */
  sendVerification(): Promise<void>;
  /** Sends `email` Firebase's password-reset email. */
  sendPasswordReset(email: string): Promise<void>;
  signOut(): Promise<void>;
  /** Deletes the signed-in account's sign-in from Firebase, once its data is deleted. Firebase asks for a recent sign-in. */
  deleteAccount(): Promise<void>;
}
