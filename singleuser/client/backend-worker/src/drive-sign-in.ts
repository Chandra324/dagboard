// The user's sign-in to each cloud drive the app offers, kept in the window and
// nowhere else, as the AI key is (assistant-key.ts, item 6): in sessionStorage for this tab's
// session, and in localStorage too, so the other tabs and the next visit have it, unless the
// provider's `remember` is off, as a git host's Remember may be. The monoserver
// gets only the access token, over Storage/DriveToken, and holds it in memory: as the window
// starts, as it renews the token, and once the user signs in again.
//
// The user signs in in a window of the drive's own, with OAuth 2.0 in the browser and no server of
// ours (item 2). Only a click may open the window, so signIn opens it at once, and sends it to
// the drive once the request is ready. OneDrive's and Dropbox's sign-ins give a code, which the
// window turns into tokens with PKCE, and a refresh token, which renews the access token before it
// expires. Google's gives the access token itself, for an hour, with no refresh token, so the user
// signs in again after it. The drive sends the sign-in's window back to the app's sign-in page
// (DRIVE_SIGN_IN_PAGE), which can't reach this window as its opener, since the app's pages are
// cross-origin isolated: it answers on a BroadcastChannel, with the state the sign-in was opened
// with, and closes.
//
// For the same reason, this window can't see the sign-in's window closed. It sees itself get the
// focus back, as the sign-in's window closes, or as the user comes back without signing in: the
// sign-in page answers before its window closes, so a sign-in that has no answer SIGN_IN_GRACE_MS
// later, and that the user didn't go back to meanwhile, is given up, so that the user can start it
// again at once.
//
// A drive whose folders the app sees only once the user picks them, as Google Drive's with
// `drive.file`, has a picker of its own, which a source from outside is read through. The
// fakes' picker is a page that sends its window back to the sign-in page with the item picked, as a
// sign-in does, in place of Google's Picker.
//
// Where the user is signed in to dagboard.ai, a drive whose sign-in takes an account hint gets the
// session's email as one, so that the drive preselects that account. It's only a hint: the
// drive still asks for consent the first time, and the user can pick another account. It goes to
// the drive's own authorization endpoint and nowhere else.
//
// The git hosts' one-click sign-ins are the same flow, as WindowSignIn over the hosts
// (host-tokens.ts): GitLab's with PKCE at its own token endpoint, and GitHub's through the account
// service's exchange, which holds the GitHub App's client secret. Their redirect URI is their own
// page's, GIT_SIGN_IN_PAGE, which answers on the same channel. A sign-in may ask for its own scope,
// as GitLab's does for reading only, and keeps the scope the host granted.

import { Code, errorResponse } from '@microquant/api-core';
import { DRIVE_NAMES, DRIVE_SIGN_IN_CHANNEL, type DriveProvider } from '@microquant/contracts/storage';
import type { KeyStorage } from './assistant-key.ts';

/** How the user signs in to a drive: the app's client with it, and the drive's OAuth 2.0 endpoints. */
export interface DriveSignInConfig {
  /** The app's client ID with the drive. */
  clientId: string;
  /** The drive's authorization endpoint, where the user signs in. */
  authorize: string;
  /**
   * The drive's token endpoint, which turns the sign-in's code into tokens, with PKCE, and renews
   * them: none for a drive whose sign-in gives the access token itself, as Google's does.
   */
  token?: string;
  /** The scopes the app asks for, space-separated. */
  scope: string;
  /** The sign-in's other parameters, such as Dropbox's `token_access_type`. */
  params?: Readonly<Record<string, string>>;
  /** The refresh's other fields, such as GitLab's `redirect_uri`. */
  refreshFields?: Readonly<Record<string, string>>;
  /**
   * The parameter that names the account to preselect, such as Google's and Microsoft's
   * `login_hint`: none for a drive that takes no hint, as Dropbox.
   */
  hint?: string;
  /**
   * The drive's own picker, for a drive whose folders the app sees only once the user picks them:
   * the page that sends its window back to the app's sign-in page with the folder picked, as
   * `picked` and `name`, or `error`.
   */
  picker?: string;
}

/** A folder the user picked in a drive's own picker: the drive's id for it, and its name. */
export interface DrivePick {
  id: string;
  name: string;
}

/** The window the sign-in opens in: what the port does with window.open's answer. */
export interface SignInWindow {
  location: { replace(url: string): void };
}

/** The channel the sign-in page answers on: what the port uses of a BroadcastChannel. */
export interface SignInChannel {
  addEventListener(type: 'message', listener: (event: { data: unknown }) => void): void;
  close(): void;
}

/** What the port uses of the window's timers. */
export interface Timers {
  setTimeout(run: () => void, ms: number): unknown;
  clearTimeout(timer: unknown): void;
}

/** What a sign-in is to: a cloud drive, or a git host. */
export interface SignInOptions<P extends string> {
  /** The providers the app offers, each with its sign-in. */
  providers: Readonly<Partial<Record<P, DriveSignInConfig>>>;
  /** Each provider's name, as a sentence says it. */
  names: Readonly<Record<P, string>>;
  /** The prefix of the storage keys the sign-ins are kept under, which each provider's id ends. */
  key: string;
  /** The name of the sign-in's window, which a second sign-in reuses. */
  window: string;
  /** The URL of the app's sign-in page, which each provider sends the user back to. */
  redirect: string;
  /**
   * The email of the user's dagboard.ai session, or undefined with none: a drive with a `hint`
   * gets it as one. By default, none.
   */
  account?: () => Promise<string | undefined>;
  /** Gives the monoserver the access token for a provider, or none: Storage/DriveToken for a drive. */
  give: (provider: P, token: string | undefined) => Promise<unknown>;
  /** Where the sign-ins are kept: by default, the window's sessionStorage and localStorage, which it hears the other tabs change. */
  storage?: KeyStorage;
  /**
   * Whether the sign-in to a provider is kept on the device too, for the other tabs and the next
   * visit, or for this tab's session only: by default, on the device.
   */
  remember?: (provider: P) => boolean;
  /** Opens the sign-in's window: by default, window.open. */
  open?: (url: string, target: string, features: string) => SignInWindow | null;
  /** Opens the channel the sign-in page answers on: by default, a BroadcastChannel. */
  channel?: (name: string) => SignInChannel;
  /** Calls the drives' token endpoints: by default, the global fetch. */
  fetch?: (url: string, init: RequestInit) => Promise<Response>;
  /** The time, in ms. Default: Date.now. */
  now?: () => number;
  /** Default: the global timers. */
  timers?: Timers;
  /**
   * What tells the window it got the focus back, or lost it, as `focus` and `blur` events: by
   * default, the window.
   */
  focus?: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>;
}

export interface DriveSignInOptions extends Omit<SignInOptions<DriveProvider>, 'providers' | 'names' | 'key' | 'window'> {
  /** The drives the app offers, each with its sign-in. */
  drives: Readonly<Partial<Record<DriveProvider, DriveSignInConfig>>>;
}

/** A drive's sign-in, as the window keeps it. */
interface Session {
  /** The access token. */
  access: string;
  /** When it expires, in ms. */
  expires: number;
  /** The refresh token, which renews it, where the drive gives one. */
  refresh?: string;
  /** The scopes granted, space-separated, where the provider says or the sign-in asked. */
  scope?: string;
}

/** The sign-in page's answer: the parameters the drive sent it back with. */
type Answer = Record<string, string>;

const KEY = 'microquant.drive.';
// The name of the drives' sign-in's window, which a second sign-in reuses
const WINDOW = 'microquant-drive-sign-in';
const FEATURES = 'popup,width=520,height=680';
/** How long a sign-in waits for the user, in ms, before it gives up. */
export const SIGN_IN_WAIT_MS = 10 * 60_000;
/** How long a sign-in waits for its answer once the window gets the focus back, in ms, before it gives up. */
export const SIGN_IN_GRACE_MS = 3_000;
/** How long before the access token expires the window renews it, in ms. */
export const RENEW_BEFORE_MS = 5 * 60_000;
/** How long the window waits to try again when it couldn't reach the drive to renew the token, in ms. */
export const RENEW_RETRY_MS = 60_000;

// The drive's token endpoint couldn't be reached: the window tries again later
class Unreachable extends Error {}

/** The user's sign-ins to the providers `P`, kept in the window. */
export class WindowSignIn<P extends string> {
  /** The providers the app offers. */
  readonly providers: P[];
  /** Settles once the monoserver has the token of each provider the window kept a sign-in to, renewed where it had to be. */
  readonly ready: Promise<void>;
  private readonly configs: SignInOptions<P>['providers'];
  private readonly names: SignInOptions<P>['names'];
  private readonly key: string;
  private readonly windowName: string;
  private readonly redirect: string;
  private readonly give: SignInOptions<P>['give'];
  private readonly account?: SignInOptions<P>['account'];
  private readonly storage?: KeyStorage;
  private readonly remembers: (provider: P) => boolean;
  private readonly events?: KeyStorage['events'];
  private readonly openWindow: NonNullable<SignInOptions<P>['open']>;
  private readonly channel: NonNullable<SignInOptions<P>['channel']>;
  private readonly fetch: NonNullable<SignInOptions<P>['fetch']>;
  private readonly now: () => number;
  private readonly timers: Timers;
  private readonly focus?: SignInOptions<P>['focus'];
  private readonly renewals = new Map<P, unknown>();
  private readonly renewing = new Map<P, Promise<void>>();
  // Each drive's sign-in under way, which another sign-in to the drive abandons
  private readonly waiting = new Map<P, () => void>();
  private closed = false;
  private readonly onStorage = (event: Event) => this.changedElsewhere(event as Event & { key: string | null; newValue: string | null });

  constructor(options: SignInOptions<P>) {
    this.configs = options.providers;
    this.providers = (Object.keys(options.providers) as P[]).filter((provider) => options.providers[provider] !== undefined);
    this.names = options.names;
    this.key = options.key;
    this.windowName = options.window;
    this.redirect = options.redirect;
    this.give = options.give;
    this.account = options.account;
    this.storage = options.storage;
    this.remembers = options.remember ?? (() => true);
    this.events = options.storage ? options.storage.events : windowEvents();
    this.openWindow = options.open ?? ((url, target, features) => globalThis.open(url, target, features));
    this.channel = options.channel ?? ((name) => new BroadcastChannel(name));
    this.fetch = options.fetch ?? ((url, init) => globalThis.fetch(url, init));
    this.now = options.now ?? Date.now;
    this.timers = options.timers ?? { setTimeout: (run, ms) => globalThis.setTimeout(run, ms), clearTimeout: (timer) => globalThis.clearTimeout(timer as number) };
    this.focus = options.focus ?? windowEvents();
    this.events?.addEventListener('storage', this.onStorage);
    this.ready = Promise.all(this.providers.filter((drive) => this.read(drive) !== undefined).map((drive) => this.renew(drive))).then(() => {});
  }

  /** Whether the window keeps a sign-in to the drive, which may have expired. */
  signedIn(drive: P): boolean {
    return this.read(drive) !== undefined;
  }

  /**
   * Opens the drive's sign-in in a window of its own, which only a click may do, and resolves with
   * whether the user signed in, once the monoserver has the token: false when the user refused,
   * closed the window or came back to the app without signing in, or started another sign-in to the
   * drive, or none came within SIGN_IN_WAIT_MS. Rejects with
   * FAILED_PRECONDITION where the app doesn't offer the drive or the browser blocked the window, and
   * with the drive's refusal. `scope` asks for other scopes than the sign-in's config.
   */
  signIn(drive: P, scope?: string): Promise<boolean> {
    const config = this.configs[drive];
    if (config === undefined) {
      return Promise.reject(failure(Code.FAILED_PRECONDITION, `This app doesn't offer ${this.names[drive]}`));
    }
    // At once, while the click's activation lasts
    const popup = this.openWindow('', this.windowName, FEATURES);
    if (popup === null) {
      return Promise.reject(failure(
        Code.FAILED_PRECONDITION, `The browser blocked the window to sign in to ${this.names[drive]}. Allow pop-ups for this site, and try again.`,
      ));
    }
    this.waiting.get(drive)?.();
    const state = random(16);
    return this.signInWith(drive, scope === undefined ? config : { ...config, scope }, popup, state, this.answer(drive, state));
  }

  /** The scopes of the sign-in the window keeps to the provider, space-separated, where it knows them. */
  scope(drive: P): string | undefined {
    return this.read(drive)?.scope;
  }

  /** Whether the drive has a picker of its own. */
  picks(drive: P): boolean {
    return this.configs[drive]?.picker !== undefined;
  }

  /**
   * Opens the drive's own picker in a window of its own, which only a click may do, at the item
   * `item` when a link names one, and resolves with the folder the user picked, which the drive
   * lets the app read from then on, or undefined when they closed it or came back to the app
   * without picking one, or none came within SIGN_IN_WAIT_MS. Rejects with FAILED_PRECONDITION for
   * a drive without a picker, or where the browser blocked the window.
   */
  async pick(drive: P, item?: string): Promise<DrivePick | undefined> {
    const picker = this.configs[drive]?.picker;
    if (picker === undefined) {
      throw failure(Code.FAILED_PRECONDITION, `${this.names[drive]} has no picker in this app`);
    }
    const url = new URL(picker);
    const state = random(16);
    url.search = new URLSearchParams({ redirect_uri: this.redirect, state, ...(item !== undefined && { item }) }).toString();
    const popup = this.openWindow(url.href, this.windowName, FEATURES);
    if (popup === null) {
      throw failure(Code.FAILED_PRECONDITION, `The browser blocked the window to choose a folder in ${this.names[drive]}. Allow pop-ups for this site, and try again.`);
    }
    this.waiting.get(drive)?.();
    const answer = await this.answer(drive, state);
    return answer?.picked ? { id: answer.picked, name: answer.name || answer.picked } : undefined;
  }

  /**
   * Keeps this tab's sign-in to the provider on the device, or takes the device's copy away, as its
   * `remember` now says. This tab, and the others that have it, stay signed in.
   */
  rememberChanged(drive: P): void {
    const storage = this.stores();
    try {
      const kept = storage?.session.getItem(this.key + drive) ?? null;
      if (!this.remembers(drive)) {
        storage?.local.removeItem(this.key + drive);
      } else if (kept !== null) {
        storage?.local.setItem(this.key + drive, kept);
      }
    } catch {
      // As in keep
    }
  }

  /** Forgets the drive's sign-in, in every tab, and the monoserver's token. */
  async signOut(drive: P): Promise<void> {
    await this.keep(drive, undefined);
  }

  /** Stops renewing the tokens and following the other tabs. */
  close(): void {
    this.closed = true;
    this.events?.removeEventListener('storage', this.onStorage);
    this.renewals.forEach((timer) => this.timers.clearTimeout(timer));
    this.renewals.clear();
    this.waiting.forEach((abandon) => abandon());
  }

  private async signInWith(
    drive: P, config: DriveSignInConfig, popup: SignInWindow, state: string, answering: Promise<Answer | undefined>,
  ): Promise<boolean> {
    const verifier = config.token === undefined ? undefined : random(48);
    const email = config.hint === undefined ? undefined : await this.accountEmail();
    const url = new URL(config.authorize);
    url.search = new URLSearchParams({
      client_id: config.clientId,
      redirect_uri: this.redirect,
      response_type: verifier === undefined ? 'token' : 'code',
      // A GitHub App's permissions are its own, so it asks for no scope
      ...(config.scope !== '' && { scope: config.scope }),
      state,
      ...(verifier !== undefined && { code_challenge: await challenge(verifier), code_challenge_method: 'S256' }),
      ...config.params,
      ...(email !== undefined && { [config.hint!]: email }),
    }).toString();
    popup.location.replace(url.href);
    const answer = await answering;
    if (answer === undefined || answer.error === 'access_denied') {
      return false;
    }
    if (answer.error !== undefined) {
      throw failure(Code.PERMISSION_DENIED, `${this.names[drive]} didn't sign you in: ${answer.error_description || answer.error}`);
    }
    let session: Session;
    if (verifier !== undefined) {
      session = await this.tokens(drive, config, {
        grant_type: 'authorization_code', code: answer.code ?? '', redirect_uri: this.redirect, code_verifier: verifier,
      }, config.scope).catch((err: unknown) => {
        throw err instanceof Unreachable ? failure(Code.UNAVAILABLE, err.message) : err;
      });
    } else if (answer.access_token) {
      session = { access: answer.access_token, expires: this.expiry(answer.expires_in), ...scopeOf(answer.scope ?? config.scope) };
    } else {
      throw failure(Code.PERMISSION_DENIED, `${this.names[drive]} gave the app no access token`);
    }
    await this.keep(drive, session);
    return true;
  }

  // The email of the user's dagboard.ai session, or undefined where there's none or it can't be read now
  private async accountEmail(): Promise<string | undefined> {
    try {
      return (await this.account?.()) || undefined;
    } catch {
      return undefined;
    }
  }

  // The sign-in page's answer with `state`, or undefined once the sign-in is abandoned: by another
  // sign-in, after SIGN_IN_WAIT_MS, or SIGN_IN_GRACE_MS after the window gets the focus back
  private answer(drive: P, state: string): Promise<Answer | undefined> {
    return new Promise((resolve) => {
      const channel = this.channel(DRIVE_SIGN_IN_CHANNEL);
      let grace: unknown;
      // The window got the focus back: the sign-in's window closed, or the user came back without
      // signing in, unless they go back to it
      const back = () => {
        this.timers.clearTimeout(grace);
        grace = this.timers.setTimeout(abandon, SIGN_IN_GRACE_MS);
      };
      const away = () => this.timers.clearTimeout(grace);
      const settle = (answer?: Answer) => {
        this.timers.clearTimeout(timer);
        this.timers.clearTimeout(grace);
        this.focus?.removeEventListener('focus', back);
        this.focus?.removeEventListener('blur', away);
        channel.close();
        if (this.waiting.get(drive) === abandon) {
          this.waiting.delete(drive);
        }
        resolve(answer);
      };
      const abandon = () => settle();
      const timer = this.timers.setTimeout(abandon, SIGN_IN_WAIT_MS);
      this.waiting.set(drive, abandon);
      this.focus?.addEventListener('focus', back);
      this.focus?.addEventListener('blur', away);
      channel.addEventListener('message', ({ data }) => {
        if (typeof data === 'object' && data !== null && (data as Answer).state === state) {
          settle(Object.fromEntries(Object.entries(data).filter(([, value]) => typeof value === 'string')));
        }
      });
    });
  }

  // The tokens the drive's token endpoint answers `fields` with. Rejects with Unreachable where it
  // can't be reached, and with PERMISSION_DENIED where it refuses
  // The scopes are the provider's answer's, or else `scope`, those asked for
  private async tokens(drive: P, config: DriveSignInConfig, fields: Record<string, string>, scope?: string): Promise<Session> {
    let response: Response;
    try {
      response = await this.fetch(config.token!, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ client_id: config.clientId, ...fields }).toString(),
      });
    } catch (err) {
      throw new Unreachable(`The app couldn't reach ${this.names[drive]}: ${err instanceof Error ? err.message : String(err)}`);
    }
    if (response.status >= 500) {
      throw new Unreachable(`${this.names[drive]} answered ${response.status} to the app's sign-in`);
    }
    const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (!response.ok || typeof body.access_token !== 'string' || body.access_token === '') {
      const said = typeof body.error_description === 'string' ? body.error_description : typeof body.error === 'string' ? body.error : String(response.status);
      throw failure(Code.PERMISSION_DENIED, `${this.names[drive]} refused the app's sign-in: ${said}`);
    }
    const refresh = typeof body.refresh_token === 'string' ? body.refresh_token : fields.refresh_token;
    return {
      access: body.access_token, expires: this.expiry(body.expires_in), ...(refresh !== undefined && { refresh }),
      ...scopeOf(typeof body.scope === 'string' && body.scope !== '' ? body.scope : scope),
    };
  }

  // Keeps the sign-in, in this tab and, where the provider's remember is on, on the device, or
  // forgets it, renews it before it expires, and gives the monoserver its token
  private async keep(drive: P, session: Session | undefined): Promise<void> {
    const storage = this.stores();
    try {
      if (session === undefined) {
        storage?.session.removeItem(this.key + drive);
        storage?.local.removeItem(this.key + drive);
      } else {
        storage?.session.setItem(this.key + drive, JSON.stringify(session));
        if (this.remembers(drive)) {
          storage?.local.setItem(this.key + drive, JSON.stringify(session));
        } else {
          storage?.local.removeItem(this.key + drive);
        }
      }
    } catch {
      // A browser that blocks the site's storage keeps the sign-in for this page only
    }
    this.schedule(drive, session);
    await this.give(drive, session !== undefined && session.expires > this.now() ? session.access : undefined);
  }

  // Gives the monoserver the kept token, renewed first where it expires soon and the drive gave a
  // refresh token, one renewal of a drive's at a time
  private renew(drive: P): Promise<void> {
    const under = this.renewing.get(drive);
    if (under !== undefined) {
      return under;
    }
    const renewing = this.renewNow(drive).catch((err: unknown) => {
      console.error(`The app couldn't give the monoserver its sign-in to ${this.names[drive]}`, err);
    }).finally(() => this.renewing.delete(drive));
    this.renewing.set(drive, renewing);
    return renewing;
  }

  private async renewNow(drive: P): Promise<void> {
    const session = this.read(drive);
    const config = this.configs[drive];
    if (session === undefined || config === undefined) {
      this.schedule(drive, undefined);
      await this.give(drive, undefined);
      return;
    }
    if (session.refresh === undefined || config.token === undefined || session.expires - this.now() > RENEW_BEFORE_MS) {
      this.schedule(drive, session);
      await this.give(drive, session.expires > this.now() ? session.access : undefined);
      return;
    }
    try {
      await this.keep(drive, await this.tokens(drive, config, { grant_type: 'refresh_token', refresh_token: session.refresh, ...config.refreshFields }, session.scope));
    } catch (err) {
      if (!(err instanceof Unreachable)) {
        // The drive refused the refresh token: the user signs in again, unless another tab renewed it meanwhile
        const renewed = this.onDevice(drive);
        if (renewed !== undefined && renewed.refresh !== session.refresh) {
          this.stores()?.session.setItem(this.key + drive, JSON.stringify(renewed));
          this.schedule(drive, renewed);
          await this.give(drive, renewed.expires > this.now() ? renewed.access : undefined);
          return;
        }
        await this.keep(drive, undefined);
        return;
      }
      this.later(drive, RENEW_RETRY_MS);
      await this.give(drive, session.expires > this.now() ? session.access : undefined);
    }
  }

  // Renews the sign-in before it expires, where the drive gave a refresh token
  private schedule(drive: P, session: Session | undefined): void {
    if (session?.refresh === undefined || this.configs[drive]?.token === undefined) {
      this.later(drive, undefined);
      return;
    }
    this.later(drive, Math.max(0, session.expires - RENEW_BEFORE_MS - this.now()));
  }

  private later(drive: P, ms: number | undefined): void {
    this.timers.clearTimeout(this.renewals.get(drive));
    this.renewals.delete(drive);
    if (ms !== undefined && !this.closed) {
      this.renewals.set(drive, this.timers.setTimeout(() => void this.renew(drive), ms));
    }
  }

  // Another tab signed in, renewed the token or signed out, or the site's data was cleared. A
  // sign-in taken off the device as its remember was turned off stays in the tabs that have it
  private changedElsewhere({ key, newValue }: { key: string | null; newValue: string | null }): void {
    const drives = key === null ? this.providers : this.providers.filter((drive) => key === this.key + drive);
    for (const drive of drives) {
      if (key !== null && newValue === null && !this.remembers(drive)) {
        continue;
      }
      try {
        if (newValue === null) {
          this.stores()?.session.removeItem(this.key + drive);
        } else {
          this.stores()?.session.setItem(this.key + drive, newValue);
        }
      } catch {
        // As in keep
      }
      void this.renew(drive);
    }
  }

  // This tab's sign-in, or else the device's, which this tab then keeps for its session: none where
  // the provider's remember is off, which takes away a copy the device kept from before
  private read(drive: P): Session | undefined {
    const storage = this.stores();
    try {
      const kept = storage?.session.getItem(this.key + drive) ?? null;
      const found = kept ?? this.onDeviceItem(drive);
      const session = found === null ? undefined : sessionOf(JSON.parse(found));
      if (kept === null && session !== undefined) {
        storage?.session.setItem(this.key + drive, found!);
      }
      return session;
    } catch {
      return undefined;
    }
  }

  // The device's sign-in, which another tab may have renewed before this tab heard of it
  private onDevice(drive: P): Session | undefined {
    try {
      const found = this.onDeviceItem(drive);
      return found === null ? undefined : sessionOf(JSON.parse(found));
    } catch {
      return undefined;
    }
  }

  // The device's copy of the sign-in, as kept, where the provider's remember is on
  private onDeviceItem(drive: P): string | null {
    const local = this.stores()?.local;
    if (this.remembers(drive)) {
      return local?.getItem(this.key + drive) ?? null;
    }
    if (local !== undefined && local.getItem(this.key + drive) !== null) {
      local.removeItem(this.key + drive);
    }
    return null;
  }

  private expiry(seconds: unknown): number {
    const lasts = Number(seconds);
    return this.now() + (Number.isFinite(lasts) && lasts > 0 ? lasts : 3600) * 1000;
  }

  private stores(): KeyStorage | undefined {
    return this.storage ?? windowStorage();
  }
}

/** The user's sign-ins to the cloud drives. */
export class WindowDriveSignIn extends WindowSignIn<DriveProvider> {
  constructor({ drives, ...options }: DriveSignInOptions) {
    super({ ...options, providers: drives, names: DRIVE_NAMES, key: KEY, window: WINDOW });
  }

  /** The drives the app offers. */
  get drives(): DriveProvider[] {
    return this.providers;
  }
}

// A sign-in as it was kept, or undefined when it isn't one
function sessionOf(kept: unknown): Session | undefined {
  const { access, expires, refresh, scope } = (kept ?? {}) as Partial<Record<keyof Session, unknown>>;
  if (typeof access !== 'string' || access === '' || typeof expires !== 'number') {
    return undefined;
  }
  return { access, expires, ...(typeof refresh === 'string' && refresh !== '' && { refresh }), ...scopeOf(scope) };
}

// The scopes to keep, where there are any
const scopeOf = (scope: unknown): Pick<Session, 'scope'> => (typeof scope === 'string' && scope !== '' ? { scope } : {});

// The window's storage, looked up at each use: a browser that blocks the site's storage throws
function windowStorage(): KeyStorage | undefined {
  try {
    const { sessionStorage, localStorage } = globalThis;
    return sessionStorage && localStorage ? { session: sessionStorage, local: localStorage } : undefined;
  } catch {
    return undefined;
  }
}

function windowEvents(): KeyStorage['events'] {
  return typeof globalThis.addEventListener === 'function' ? globalThis : undefined;
}

const base64url = (bytes: Uint8Array): string => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');

/** `bytes` random bytes, in base64url. */
const random = (bytes: number): string => base64url(crypto.getRandomValues(new Uint8Array(bytes)));

/** PKCE's S256 challenge for `verifier`. */
async function challenge(verifier: string): Promise<string> {
  return base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
}

const failure = (code: number, message: string) => errorResponse({ code, message, details: [] });
