// The sign-in forms' password reset and the project's password policy, shared by Settings →
// Account and the consent on the sign-in page. Firebase sends the reset email, and its default
// action page at /__/auth/action takes the new password, so the app has no page of its own for it.
import { formatList, t } from '@microquant/model/core/i18n/locale';

/** The Firebase error code of `error`, if it has one. */
export const errorCode = (error: unknown): string | undefined => {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === 'string' ? code : undefined;
};

/** What a form says once a reset is asked for: the same whether the account exists or not, as Firebase's email enumeration protection expects. */
export const resetSent = (): string => t('If an account exists for that email, a reset link is on its way.');

/** What a form says when "Forgot password?" is chosen with no email typed. */
export const resetNeedsEmail = (): string => t('Type your email, then choose “Forgot password?” again.');

/**
 * Sends `email` Firebase's password-reset email with `send`. A project without email enumeration
 * protection answers an unknown email with `auth/user-not-found`, which is no error here, so the
 * form can't tell whether the account exists.
 */
export async function sendReset(send: (email: string) => Promise<void>, email: string): Promise<void> {
  try {
    await send(email);
  } catch (error) {
    if (errorCode(error) !== 'auth/user-not-found') throw error;
  }
}

/** One requirement of the policy, as Firebase's error names it, in the chosen language, or as it came when it's unknown. */
function requirement(text: string): string {
  const atLeast = /at least (\d+) characters?/i.exec(text);
  if (atLeast) return t('at least {count, plural, one {# character} other {# characters}}', { count: Number(atLeast[1]) });
  const atMost = /at most (\d+) characters?/i.exec(text);
  if (atMost) return t('at most {count, plural, one {# character} other {# characters}}', { count: Number(atMost[1]) });
  if (/upper ?case/i.test(text)) return t('an upper-case letter');
  if (/lower ?case/i.test(text)) return t('a lower-case letter');
  if (/non-?alphanumeric/i.test(text)) return t('a symbol');
  if (/numeric/i.test(text)) return t('a digit');
  return text.trim();
}

/**
 * What the project's password policy asks for that a new password lacks, from Firebase's
 * `auth/password-does-not-meet-requirements`, whose message lists them in brackets: "Missing
 * password requirements: [Password must contain at least 12 characters, …]".
 */
export function passwordPolicyMessage(error: unknown): string {
  const message = (error as { message?: unknown } | null)?.message;
  const listed = typeof message === 'string' ? /\[([^\]]+)\]/.exec(message)?.[1] : undefined;
  const requirements = listed?.split(',').map(requirement).filter((text) => text !== '') ?? [];
  return requirements.length === 0
    ? t('The password doesn’t meet the requirements. Use at least 12 characters.')
    : t('The password needs {requirements}.', { requirements: formatList(requirements) });
}
