// @vitest-environment jsdom
// The lazy sign-in module follows Firebase's own sign-out once a sign-in has ended:
// an unverified email's session that reloading signs out is no session, and a token that Firebase
// refuses for an ended sign-in makes the browser forget the session, but not one refused for
// another reason, such as the network. Firebase's SDK is a fake here.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const firebase = vi.hoisted(() => {
  const auth = { currentUser: null as unknown, authStateReady: async () => undefined };
  return { auth };
});

vi.mock('@firebase/app', () => ({ initializeApp: () => ({}) }));
vi.mock('@firebase/auth', () => ({
  initializeAuth: () => firebase.auth,
  indexedDBLocalPersistence: {},
  connectAuthEmulator: () => undefined,
}));

const { accountAuth } = await import('../src/account/firebase.ts');
const { SIGNED_IN_KEY, rememberSignIn } = await import('../src/account/config.ts');

const CONFIG = { apiKey: 'AIzaSyA-fake-key-0123456789', projectId: 'dagboard-test', service: 'https://api.dagboard.ai' };
const ended = Object.assign(new Error('Firebase: Error (auth/user-token-expired).'), { code: 'auth/user-token-expired' });

/** A user as Firebase's SDK keeps it, which signs out, as the SDK does, when its token is refused for an ended sign-in. */
function user({ verified, refusal }: { verified: boolean; refusal?: Error }) {
  const stored = {
    email: 'ada@example.com',
    emailVerified: verified,
    reload: async () => {
      if (refusal !== undefined) {
        firebase.auth.currentUser = null;
        throw refusal;
      }
    },
    getIdToken: async () => {
      if (refusal !== undefined) {
        if ((refusal as { code?: string }).code === ended.code) firebase.auth.currentUser = null;
        throw refusal;
      }
      return 'a token';
    },
  };
  firebase.auth.currentUser = stored;
  return stored;
}

beforeEach(() => rememberSignIn(true));
afterEach(() => localStorage.clear());

describe('the lazy sign-in module', () => {
  it('gives no session for an unverified email whose reload finds the sign-in ended', async () => {
    user({ verified: false, refusal: ended });
    expect(await accountAuth(CONFIG).current()).toBeNull();
  });

  it("gives an unverified email's session that reloads", async () => {
    user({ verified: false });
    expect(await accountAuth(CONFIG).current()).toMatchObject({ email: 'ada@example.com', verified: false });
  });

  it('forgets the session when Firebase refuses its token for an ended sign-in', async () => {
    const stored = user({ verified: true });
    const session = (await accountAuth(CONFIG).current())!;
    stored.getIdToken = async () => {
      firebase.auth.currentUser = null;
      throw ended;
    };
    await expect(session.idToken()).rejects.toBe(ended);
    expect(localStorage.getItem(SIGNED_IN_KEY)).toBeNull();
  });

  it('keeps the session when its token fails for another reason', async () => {
    const offline = Object.assign(new Error('Firebase: Error (auth/network-request-failed).'), { code: 'auth/network-request-failed' });
    user({ verified: true, refusal: offline });
    const session = (await accountAuth(CONFIG).current())!;
    await expect(session.idToken()).rejects.toBe(offline);
    expect(localStorage.getItem(SIGNED_IN_KEY)).toBe('1');
  });
});
