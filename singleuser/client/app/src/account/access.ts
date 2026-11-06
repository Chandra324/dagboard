// The subscriber's sign-in as backend-worker takes it, so that a signed-in
// subscriber with no AI key of their own asks on their managed AI credits. Free use loads nothing
// for it: the lazy sign-in module loads only while this browser remembers a session, and the token
// is only a verified email's, which the account service accepts. Signing in or out reads the
// credits again, so the assistant's panel and Link AI follow. The session's email is also the
// account the cloud drives' sign-ins preselect.
import type { AccountAccess } from '@microquant/backend-worker';
import { assistantCreditsKey } from '@microquant/ui-core/core/ai-assistant/credits/useAssistantCredits.ts';
import { queryClient } from '@microquant/ui-core/core/utils/queryClient.tsx';
import { ACCOUNT, onRememberedSignIn, rememberedSignIn, type AccountConfig } from './config.ts';
import type { AccountAuth } from './types.ts';

// The lazy sign-in module, imported once for the calls that start together, and again after a failed import
let signInModule: Promise<typeof import('./firebase.ts')> | undefined;

/** Loads the lazy sign-in module, which starts Firebase Auth once: the only way the app's page gets Firebase. */
export function loadAccountAuth(config: AccountConfig): Promise<AccountAuth> {
  signInModule ??= import('./firebase.ts').catch((error: unknown) => {
    signInModule = undefined;
    throw error;
  });
  return signInModule.then(({ accountAuth }) => accountAuth(config));
}

// The assistant's credits, in every org, since they're the one subscriber's
const CREDITS_KEY = assistantCreditsKey('').slice(0, 1);

/** Reads the assistant's credits again, such as once a credit pack's are added. */
export function refreshAssistantCredits(): Promise<void> {
  return queryClient.invalidateQueries({ queryKey: CREDITS_KEY });
}

/** The subscriber's sign-in, where the build offers one. */
export function subscriberAccess(config: AccountConfig | null = ACCOUNT): AccountAccess | undefined {
  if (config === null) {
    return undefined;
  }
  onRememberedSignIn(() => void refreshAssistantCredits());
  return {
    service: config.service,
    idToken: async () => {
      if (!rememberedSignIn()) {
        return null;
      }
      try {
        const session = await (await loadAccountAuth(config)).current();
        return session?.verified ? await session.idToken() : null;
      } catch {
        // A sign-in that can't be read now counts as none: the assistant then asks for a key
        return null;
      }
    },
  };
}

/**
 * The verified email of the subscriber's session, where the build offers one and the browser
 * remembers a session: the account a cloud drive's sign-in preselects. Free use loads
 * nothing for it.
 */
export function subscriberEmail(config: AccountConfig | null = ACCOUNT): (() => Promise<string | undefined>) | undefined {
  if (config === null) {
    return undefined;
  }
  return async () => {
    if (!rememberedSignIn()) {
      return undefined;
    }
    try {
      const session = await (await loadAccountAuth(config)).current();
      return session?.verified ? session.email : undefined;
    } catch {
      return undefined;
    }
  };
}
