// What Firebase Auth's errors mean to someone signing in, in the chosen language: one map for both
// sign-in forms, Settings → Account and the consent on the sign-in page, so that neither
// shows the SDK's own English, "Firebase: Error (auth/…).".
import { t } from '@microquant/model/core/i18n/locale';
import { errorCode, passwordPolicyMessage } from './password.ts';

/** The codes the forms name, and what they say for each. */
const messages = (): Record<string, string> => ({
  'auth/invalid-credential': t('Wrong email or password.'),
  'auth/invalid-email': t('Not a valid email address.'),
  'auth/email-already-in-use': t('An account with this email exists. Sign in instead.'),
  'auth/weak-password': t('Password too short. Use at least 12 characters.'),
  'auth/too-many-requests': t('Too many attempts. Wait a moment, then try again.'),
  'auth/network-request-failed': t('Can’t reach the sign-in service. Check the connection.'),
  'auth/user-cancelled': t('Sign-in was cancelled.'),
  'auth/redirect-cancelled-by-user': t('Sign-in was cancelled.'),
  'auth/account-exists-with-different-credential': t('That email signs in another way: use the way you signed up with.'),
  'auth/operation-not-allowed': t('That way of signing in isn’t on yet: use another.'),
  'auth/user-disabled': t('This account is turned off. Contact support.'),
  'auth/user-token-expired': t('Sign in again.'),
});

/** What the forms say for a Firebase error that the map doesn't name. */
export const signInFailed = (): string => t('Sign-in didn’t work. Try again.');

/**
 * What a form says for `error`, if it's Firebase Auth's: the message for its code, what the
 * password policy asks for, or else `signInFailed()`. Undefined for an error with no `auth/` code,
 * such as the account service's.
 */
export function signInMessage(error: unknown): string | undefined {
  const code = errorCode(error);
  if (code === undefined || !code.startsWith('auth/')) return undefined;
  if (code === 'auth/password-does-not-meet-requirements') return passwordPolicyMessage(error);
  return messages()[code] ?? signInFailed();
}

/**
 * Whether `error` says the sign-in has ended: its refresh token no longer works, such as after the
 * password changed on another device or the tokens were revoked, or the account is turned off.
 * Firebase's SDK signs out by itself then.
 */
export function signInEnded(error: unknown): boolean {
  const code = errorCode(error);
  return code === 'auth/user-token-expired' || code === 'auth/user-disabled';
}

/** What Settings → Account says once a sign-in ended: why, or else that it has. */
export const signInEndedMessage = (error?: unknown): string =>
  errorCode(error) === 'auth/user-disabled' ? signInMessage(error)! : t('Your sign-in has ended. Sign in again.');
