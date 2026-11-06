// The fake cloud drives that the browser tests' release offers, since global-setup.ts builds
// it with APP_DRIVES=fake: served on the release's own origin, under fake-drives/<drive>/, where the
// app calls them (src/drive-apis.ts, src/drives.ts), so the page's and its workers' requests reach
// them in all three browsers, and the CSP names no other host. Each drive's API is the monoserver's
// fake of it (@microquant/monoserver/drive-fakes), and its sign-in is a user who signs in at once:
// the authorize page sends the window straight back to the app's sign-in page, with a code or, for
// Google, the token, and the token endpoint checks the code's PKCE verifier, and renews a refresh
// token it gave. Google Drive's Picker is a user who picks at once the folder a test names, or the
// item the picker was opened at, and sends the window back to the app's sign-in page with it, once
// the drive lets the app see it and what it holds. The release's Service Worker answers a navigation
// to a path it doesn't list, such as the fake sign-in's, with the app's page, so a test that signs
// in or picks does so in a context of FAKE_DRIVES_CONTEXT, which has none; the real sign-ins are on
// the drives' own origins.
import { createHash, randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { BrowserContextOptions } from '@playwright/test';
import { DRIVE_PROVIDERS, DRIVE_SIGN_IN_PAGE, type DriveProvider } from '@microquant/contracts/storage';
import { FakeDrive } from '@microquant/monoserver/drive-fakes';
import { FAKE_DRIVES, fakeDriveRoots, fakeDriveUrl } from '../src/drive-apis.ts';

/** The options of a context whose pages sign in to the fake drives: one without the release's Service Worker. */
export const FAKE_DRIVES_CONTEXT: BrowserContextOptions = { serviceWorkers: 'block' };

const base64url = (bytes: Buffer): string => bytes.toString('base64').replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');

/** The three fake drives, on the app's origin at `base`, as the release server answers them. */
export class FakeDrives {
  /** Each drive, with its files. */
  readonly drives: Record<DriveProvider, FakeDrive>;
  /** Each sign-in's and token request, as `<drive> authorize|code|refresh`, in order. */
  readonly signIns: string[] = [];
  /** The account each drive's last sign-in asked to preselect, its `login_hint`, or null without one. */
  readonly hints = new Map<DriveProvider, string | null>();
  /** The answer a user gives each sign-in: none to sign in, or the drive's error, such as `access_denied`. */
  refuse?: string;
  /** The folder a user picks in Google Drive's Picker, by its id: by default, the item it was opened at, or none, closing it. */
  picks?: string;
  private readonly base: string;
  // The codes the sign-ins gave, with the PKCE challenge each was asked with
  private readonly codes = new Map<string, { drive: DriveProvider; challenge: string; redirect: string }>();
  private readonly refreshes = new Map<string, DriveProvider>();

  constructor(base: string) {
    this.base = base;
    const roots = fakeDriveRoots(base);
    const at = { ...roots, graphUploads: fakeDriveUrl(base, 'onedrive', 'uploads') };
    this.drives = Object.fromEntries(DRIVE_PROVIDERS.map((drive) => [drive, new FakeDrive(drive, { roots: at })])) as Record<DriveProvider, FakeDrive>;
  }

  /** Answers a request under fake-drives/, and resolves with whether it was one. */
  async handle(req: IncomingMessage, res: ServerResponse): Promise<boolean> {
    const url = new URL(req.url ?? '/', this.base);
    const under = new URL(FAKE_DRIVES, this.base).pathname;
    if (!url.pathname.startsWith(under)) {
      return false;
    }
    const drive = DRIVE_PROVIDERS.find((name) => url.pathname.startsWith(`${under}${name}/`));
    const path = drive === undefined ? '' : url.pathname.slice(`${under}${drive}/`.length);
    const body = await new Promise<Buffer>((done, failed) => {
      const chunks: Buffer[] = [];
      req.on('data', (chunk: Buffer) => chunks.push(chunk)).on('end', () => done(Buffer.concat(chunks))).on('error', failed);
    });
    let answer: Response;
    if (drive === undefined) {
      answer = new Response('No such drive', { status: 404 });
    } else if (path === 'authorize') {
      answer = this.authorize(drive, url);
    } else if (path === 'token' && req.method === 'POST') {
      answer = this.token(drive, new URLSearchParams(body.toString()));
    } else if (path === 'picker' && drive === 'google-drive') {
      answer = this.picker(drive, url);
    } else {
      const headers = new Headers();
      for (const [name, value] of Object.entries(req.headers)) {
        if (typeof value === 'string') {
          headers.set(name, value);
        }
      }
      answer = await this.drives[drive].fetch(url.href, {
        method: req.method, headers, ...(req.method !== 'GET' && req.method !== 'HEAD' && { body: new Uint8Array(body) }),
      });
    }
    res.writeHead(answer.status, Object.fromEntries(answer.headers));
    res.end(Buffer.from(await answer.arrayBuffer()));
    return true;
  }

  // The user signs in at once, or refuses, and the drive sends the window back to the app's sign-in page
  private authorize(drive: DriveProvider, url: URL): Response {
    const ask = url.searchParams;
    const redirect = ask.get('redirect_uri') ?? '';
    if (ask.get('client_id') !== `fake-${drive}` || redirect !== new URL(DRIVE_SIGN_IN_PAGE, this.base).href) {
      return new Response(`The fake ${drive} doesn't know the client ${ask.get('client_id')} at ${redirect}`, { status: 400 });
    }
    this.signIns.push(`${drive} authorize`);
    this.hints.set(drive, ask.get('login_hint'));
    const back = new URL(redirect);
    const answer = new URLSearchParams({ state: ask.get('state') ?? '' });
    if (this.refuse !== undefined) {
      answer.set('error', this.refuse);
    } else if (ask.get('response_type') === 'token') {
      answer.set('access_token', this.drives[drive].token ?? '');
      answer.set('token_type', 'Bearer');
      answer.set('expires_in', '3600');
    } else {
      const code = randomUUID();
      this.codes.set(code, { drive, challenge: ask.get('code_challenge') ?? '', redirect });
      answer.set('code', code);
    }
    if (ask.get('response_type') === 'token') {
      back.hash = answer.toString();
    } else {
      back.search = answer.toString();
    }
    return new Response(null, { status: 302, headers: { Location: back.href } });
  }

  // The user picks a folder in the drive's Picker, or closes it, and the Picker sends the window back to the app's sign-in page
  private picker(drive: DriveProvider, url: URL): Response {
    const ask = url.searchParams;
    const redirect = ask.get('redirect_uri') ?? '';
    if (redirect !== new URL(DRIVE_SIGN_IN_PAGE, this.base).href) {
      return new Response(`The fake ${drive}'s picker doesn't answer ${redirect}`, { status: 400 });
    }
    this.signIns.push(`${drive} picker`);
    const id = this.picks ?? ask.get('item');
    const item = id === null ? undefined : this.drives[drive].item(id);
    const answer = new URLSearchParams({ state: ask.get('state') ?? '' });
    if (item === undefined) {
      answer.set('error', 'cancel');
    } else {
      this.drives[drive].pick(item.id);
      answer.set('picked', item.id);
      answer.set('name', item.name);
    }
    const back = new URL(redirect);
    back.search = answer.toString();
    return new Response(null, { status: 302, headers: { Location: back.href } });
  }

  // The tokens for a code, whose verifier must be the sign-in's, or for a refresh token the drive gave
  private token(drive: DriveProvider, fields: URLSearchParams): Response {
    const refused = (error: string) => Response.json({ error, error_description: `The fake ${drive} refused the request` }, { status: 400 });
    const grant = fields.get('grant_type');
    if (grant === 'authorization_code') {
      const code = this.codes.get(fields.get('code') ?? '');
      this.codes.delete(fields.get('code') ?? '');
      const verified = base64url(createHash('sha256').update(fields.get('code_verifier') ?? '').digest());
      if (code === undefined || code.drive !== drive || code.challenge !== verified || code.redirect !== fields.get('redirect_uri')) {
        return refused('invalid_grant');
      }
      this.signIns.push(`${drive} code`);
    } else if (grant === 'refresh_token' && this.refreshes.get(fields.get('refresh_token') ?? '') === drive) {
      this.signIns.push(`${drive} refresh`);
    } else {
      return refused(grant === 'refresh_token' ? 'invalid_grant' : 'unsupported_grant_type');
    }
    const refresh = randomUUID();
    this.refreshes.set(refresh, drive);
    return Response.json({ access_token: this.drives[drive].token, token_type: 'Bearer', expires_in: 3600, refresh_token: refresh });
  }
}
