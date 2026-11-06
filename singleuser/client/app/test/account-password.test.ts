// The password policy's refusal, as the sign-in forms say it: what Firebase's
// `auth/password-does-not-meet-requirements` lists, in the chosen language, or the policy's
// minimum when it lists nothing; and a reset that an unknown email answers is no error.
import { describe, expect, it } from 'vitest';
import { passwordPolicyMessage, sendReset } from '../src/account/password.ts';

const refused = (listed: string) =>
  Object.assign(new Error(`Firebase: Missing password requirements: [${listed}] (auth/password-does-not-meet-requirements).`), { code: 'auth/password-does-not-meet-requirements' });

describe("The password policy's refusal", () => {
  it('says each requirement Firebase lists', () => {
    expect(passwordPolicyMessage(refused('Password must contain at least 12 characters'))).toBe('The password needs at least 12 characters.');
    expect(
      passwordPolicyMessage(
        refused('Password must contain an upper case character, Password must contain a lower case character, Password must contain a numeric character, Password must contain a non-alphanumeric character'),
      ),
    ).toBe('The password needs an upper-case letter, a lower-case letter, a digit, and a symbol.');
    expect(passwordPolicyMessage(refused('Password may contain at most 1 character'))).toBe('The password needs at most 1 character.');
  });

  it('keeps a requirement it doesn’t know as Firebase wrote it', () => {
    expect(passwordPolicyMessage(refused('Password must rhyme'))).toBe('The password needs Password must rhyme.');
  });

  it("says the policy's minimum when Firebase lists nothing", () => {
    expect(passwordPolicyMessage(Object.assign(new Error('Firebase: Error (auth/password-does-not-meet-requirements).'), { code: 'auth/password-does-not-meet-requirements' }))).toBe(
      'The password doesn’t meet the requirements. Use at least 12 characters.',
    );
  });
});

describe('A password reset', () => {
  it('takes an unknown email as sent, and throws any other error', async () => {
    const unknown = Object.assign(new Error('no user'), { code: 'auth/user-not-found' });
    await expect(sendReset(async () => Promise.reject(unknown), 'nobody@example.com')).resolves.toBeUndefined();
    const busy = Object.assign(new Error('slow down'), { code: 'auth/too-many-requests' });
    await expect(sendReset(async () => Promise.reject(busy), 'ada@example.com')).rejects.toBe(busy);
  });
});
