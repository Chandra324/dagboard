// The subscriber's account as a place to keep the workspace, for the window's account
// drive (backend-worker's account-drive.ts). Its sign-in is the account's: signing in from Your
// data opens Settings → Account where this browser has no session, or one whose email isn't
// verified, which the account service refuses. The ID token comes from the lazy sign-in module,
// which loads only where this browser remembers a session, so free use loads no Firebase.
import type { AccountSignIn } from '@microquant/backend-worker';
import { openSettings } from '@microquant/ui-core/core/user-settings/openSettings.ts';
import { loadAccountAuth } from './access.ts';
import { onRememberedSignIn, rememberedSignIn, rememberSignIn, SIGNED_IN_KEY, type AccountConfig } from './config.ts';

/** The account's sign-in, for the window's account drive. */
export function accountSignIn(config: AccountConfig): AccountSignIn {
  // Firebase's session, where this browser remembers one: one that ended is forgotten
  const session = async () => {
    if (!rememberedSignIn()) {
      return null;
    }
    const current = await (await loadAccountAuth(config)).current();
    if (current === null) {
      rememberSignIn(false);
    }
    return current;
  };
  return {
    signedIn: rememberedSignIn,
    async signIn() {
      if ((await session())?.verified) {
        return true;
      }
      openSettings('account');
      return false;
    },
    async signOut() {
      if (rememberedSignIn()) {
        await (await loadAccountAuth(config)).signOut();
      }
      rememberSignIn(false);
    },
    async token(force) {
      return (await session())?.idToken(force);
    },
    onChange(listener) {
      const stop = onRememberedSignIn(listener);
      // Another tab signed in or out
      const elsewhere = (event: StorageEvent) => {
        if (event.key === SIGNED_IN_KEY || event.key === null) {
          listener();
        }
      };
      addEventListener('storage', elsewhere);
      return () => {
        stop();
        removeEventListener('storage', elsewhere);
      };
    },
  };
}
