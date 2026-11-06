// What Firebase Auth's errors say on both sign-in forms, Settings → Account and the consent on the
// sign-in page: the message for each code the map names, what the password policy asks
// for, a translated generic message for any other `auth/` code, and nothing for an error that
// isn't Firebase's, which each form says its own way.
import { describe, expect, it } from 'vitest';
import { signInFailed, signInMessage } from '../src/account/sign-in-errors.ts';

const firebase = (code: string) => Object.assign(new Error(`Firebase: Error (${code}).`), { code });

describe("Firebase's sign-in errors", () => {
  it('says what each code the map names means', () => {
    expect(signInMessage(firebase('auth/invalid-credential'))).toBe('Wrong email or password.');
    expect(signInMessage(firebase('auth/email-already-in-use'))).toBe('An account with this email exists. Sign in instead.');
    expect(signInMessage(firebase('auth/account-exists-with-different-credential'))).toBe('That email signs in another way: use the way you signed up with.');
    expect(signInMessage(firebase('auth/user-disabled'))).toBe('This account is turned off. Contact support.');
    expect(signInMessage(firebase('auth/operation-not-allowed'))).toBe('That way of signing in isn’t on yet: use another.');
    expect(signInMessage(firebase('auth/user-token-expired'))).toBe('Sign in again.');
  });

  it("says what the password policy asks for", () => {
    expect(signInMessage(firebase('auth/password-does-not-meet-requirements'))).toBe('The password doesn’t meet the requirements. Use at least 12 characters.');
  });

  it('says a generic message for a code it doesn’t name, never Firebase’s own', () => {
    for (const code of ['auth/quota-exceeded', 'auth/internal-error', 'auth/something-new']) {
      expect(signInMessage(firebase(code))).toBe(signInFailed());
    }
    expect(signInFailed()).toBe('Sign-in didn’t work. Try again.');
  });

  it("leaves an error that isn't Firebase Auth's to the form", () => {
    expect(signInMessage(new Error('The token’s email isn’t verified'))).toBeUndefined();
    expect(signInMessage(Object.assign(new Error('Sign in again'), { code: 'RECENT_SIGN_IN' }))).toBeUndefined();
    expect(signInMessage(undefined)).toBeUndefined();
  });
});
