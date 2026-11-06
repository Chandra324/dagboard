// The consent of OAuth for the MCP routes, on the sign-in page, apart from
// Firebase and the page's DOM, so tests can run it against fakes. The account service's authorize
// endpoint sends the browser here with the request's parameters and `oauth=authorize`, once the
// request checks out. The user signs in with Google or GitHub, by Firebase's redirect, which
// brings the browser back here with the same query, or with an email and password, whose "Forgot
// password?" sends Firebase's reset email (password.ts); then the page shows the client's name, the
// scopes and where the browser goes back to, as the service answers them for the user's Firebase
// ID token, and sends the user's decision, which answers where the browser goes: the client's
// redirect URI, with the code or the denial. It never starts a redirect by itself, and goes only to
// an http or https URL the service gave.
import { t } from '@microquant/model/core/i18n/locale';
import {
  authorizationParams, OAUTH_ROUTES, readConsentDecision, readConsentRequest, type AuthorizationParams, type ConsentRequest,
} from '@microquant/contracts/account-oauth';
import { rememberSignIn } from '../account/config.ts';
import { resetNeedsEmail, resetSent, sendReset } from '../account/password.ts';
import { signInEnded, signInEndedMessage, signInFailed, signInMessage } from '../account/sign-in-errors.ts';
import type { Session } from '../account/types.ts';

/** The providers that sign in by Firebase's redirect. */
type RedirectProvider = 'google' | 'github';

/** What the consent uses of Firebase Auth. */
export interface ConsentAuth {
  /** Finishes a redirect sign-in that Firebase brought the browser back from, if any: throws its error. */
  finish(): Promise<void>;
  /** The signed-in user, or null. */
  current(): Promise<Session | null>;
  /** Starts the redirect to the provider: the page unloads. */
  start(provider: RedirectProvider): Promise<void>;
  signInWithEmail(email: string, password: string): Promise<Session>;
  /** Sends `email` Firebase's password-reset email. */
  sendPasswordReset(email: string): Promise<void>;
  signOut(): Promise<void>;
}

/** What the sign-in form does. */
interface SignInActions {
  redirect(provider: RedirectProvider): void;
  email(email: string, password: string): void;
  /** "Forgot password?", with the email typed. */
  reset(email: string): void;
}

/** What the consent asks the user, with who's signed in. */
export interface Asked extends ConsentRequest {
  email: string;
}

interface ConsentActions {
  allow(): void;
  deny(): void;
  /** Signs out, to sign in with another account. */
  switchAccount(): void;
}

/** The page's DOM, as the consent uses it. */
export interface ConsentView {
  /** Says `text` alone, with a link to `back` if there's one. */
  message(text: string, back?: string): void;
  /** Offers the ways to sign in, with what went wrong the last time, if anything, or else a `notice`. */
  signIn(actions: SignInActions, problem?: string, notice?: string): void;
  /** Asks the user to allow or deny. */
  ask(asked: Asked, actions: ConsentActions): void;
  /** While a request is out: the buttons are disabled. */
  busy(): void;
  /** Goes to `url`, the client's redirect URI. */
  go(url: string): void;
}

interface ConsentPage {
  /** The page's query. */
  search: string;
  /** The account service's origin. */
  service: string;
  view: ConsentView;
  /** The tab's session storage, where it marks a redirect it started. */
  session: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
  /** Default: the global fetch. */
  fetch?: typeof fetch;
}

/** Where the page marks that it started a redirect, so a redirect that came back with no sign-in says so. */
export const CONSENT_STARTED_KEY = 'dagboard.account.consent-started';

/** What went wrong with a sign-in, as Settings → Account says it too. */
const failedSignIn = (error: unknown) => signInMessage(error) ?? signInFailed();

const unavailable = () => t('dagboard.ai’s account service isn’t answering. Try again in a few minutes.');

/** Runs the consent: `auth` is null where the build offers no sign-in. */
export async function runConsent(auth: ConsentAuth | null, page: ConsentPage): Promise<void> {
  const { view } = page;
  const get = page.fetch ?? fetch;
  const request: AuthorizationParams = authorizationParams(new URLSearchParams(page.search));
  if (auth === null) {
    view.message(t('This build of dagboard.ai offers no sign-in.'));
    return;
  }

  /** A POST of `body` to the consent's route, with the session's ID token: the answer's status and JSON. */
  const post = async (session: Session, path: string, body: unknown) => {
    const answer = await get(new URL(path, page.service), {
      method: 'POST',
      headers: { Authorization: `Bearer ${await session.idToken()}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      credentials: 'omit',
    });
    return { status: answer.status, body: (await answer.json().catch(() => ({}))) as unknown };
  };

  /** Says why the service refused, with the link back to the client that it gave, if any. */
  const refused = (status: number, body: unknown) => {
    const { error, redirect } = (body ?? {}) as { error?: unknown; redirect?: unknown };
    const back = readConsentDecision({ redirect })?.redirect;
    view.message(typeof error === 'string' && status < 500 ? error : unavailable(), back);
  };

  const actions: SignInActions = {
    redirect(provider) {
      view.busy();
      page.session.setItem(CONSENT_STARTED_KEY, '1');
      void auth.start(provider).catch((error: unknown) => {
        page.session.removeItem(CONSENT_STARTED_KEY);
        view.signIn(actions, failedSignIn(error));
      });
    },
    email(email, password) {
      view.busy();
      auth.signInWithEmail(email.trim(), password).then(
        (session) => void consent(session),
        (error: unknown) => view.signIn(actions, failedSignIn(error)),
      );
    },
    reset(email) {
      if (email.trim() === '') {
        view.signIn(actions, resetNeedsEmail());
        return;
      }
      view.busy();
      sendReset((address) => auth.sendPasswordReset(address), email.trim()).then(
        () => view.signIn(actions, undefined, resetSent()),
        (error: unknown) => view.signIn(actions, failedSignIn(error)),
      );
    },
  };

  async function signOutTo(problem?: string) {
    await auth!.signOut().catch(() => undefined);
    rememberSignIn(false);
    view.signIn(actions, problem);
  }

  // A call that failed before the service answered: when Firebase refused the session's token
  // because the sign-in has ended, as after a password change on another device, its SDK has
  // signed out already, and only signing in again helps, so the form says so. Anything else is
  // the network's or the service's.
  async function failedCall(error: unknown) {
    if (signInEnded(error)) {
      await signOutTo(signInEndedMessage(error));
    } else {
      view.message(unavailable());
    }
  }

  async function decide(session: Session, allow: boolean) {
    view.busy();
    try {
      const { status, body } = await post(session, OAUTH_ROUTES.decision, { request, allow });
      const decision = status === 200 ? readConsentDecision(body) : undefined;
      if (decision === undefined) {
        refused(status, body);
        return;
      }
      view.go(decision.redirect);
    } catch (error) {
      await failedCall(error);
    }
  }

  async function consent(session: Session) {
    if (!session.verified) {
      await signOutTo(t('Verify {email} first: open the link sent to it, then sign in again.', { email: session.email }));
      return;
    }
    rememberSignIn(true);
    view.busy();
    let asked: ConsentRequest | undefined;
    try {
      const { status, body } = await post(session, OAUTH_ROUTES.request, request);
      if (status === 401) {
        await signOutTo(t('Sign in again.'));
        return;
      }
      asked = status === 200 ? readConsentRequest(body) : undefined;
      if (asked === undefined) {
        refused(status, body);
        return;
      }
    } catch (error) {
      await failedCall(error);
      return;
    }
    view.ask(
      { ...asked, email: session.email },
      {
        allow: () => void decide(session, true),
        deny: () => void decide(session, false),
        switchAccount: () => void signOutTo(),
      },
    );
  }

  const started = page.session.getItem(CONSENT_STARTED_KEY) !== null;
  page.session.removeItem(CONSENT_STARTED_KEY);
  let problem: string | undefined;
  try {
    await auth.finish();
  } catch (error) {
    problem = failedSignIn(error);
  }
  const session = problem === undefined ? await auth.current().catch(() => null) : null;
  if (session !== null) {
    await consent(session);
    return;
  }
  view.signIn(actions, problem ?? (started ? t('Sign-in didn’t finish. Try again.') : undefined));
}
