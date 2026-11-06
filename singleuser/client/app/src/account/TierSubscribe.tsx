// Subscribe on the Pro & Enterprise page's Individual tier, where the build offers
// subscribing (subscribe.ts). Someone not signed in gets Sign in to subscribe, which opens Settings
// → Account, so the page loads no Firebase for them. A remembered session loads the lazy sign-in
// module, then the subscriber's plan, with Subscribe or Manage billing, and the credit packs beside
// a plan in use (Billing.tsx). Stripe sends the subscriber back here, where the plan shows once
// author has it, and a pack's credits once the account service has added them.
import { Button, Stack, Text } from '@mantine/core';
import { t } from '@microquant/model/core/i18n/locale';
import { openSettings } from '@microquant/ui-core/core/user-settings/openSettings.ts';
import { useEffect, useState } from 'react';
import { loadAccountAuth } from './access.ts';
import { useRememberedSignIn } from './AccountSettings.tsx';
import { PlanPanel } from './Billing.tsx';
import { BILLING, pendingCheckout } from './subscribe.ts';
import type { Session } from './types.ts';

type Billing = NonNullable<typeof BILLING>;

function TierSubscribeFor({ billing }: { billing: Billing }) {
  const remembered = useRememberedSignIn();
  const [session, setSession] = useState<Session | null>();
  // The checkout this page is the return from, as the page opened
  const [returning] = useState(pendingCheckout);

  useEffect(() => {
    if (!remembered) {
      setSession(null);
      return;
    }
    let live = true;
    loadAccountAuth(billing.config)
      .then((auth) => auth.current())
      .then((got) => live && setSession(got))
      .catch(() => live && setSession(null));
    return () => {
      live = false;
    };
  }, [remembered, billing]);

  if (session === undefined) {
    return (
      <Text size="sm" c="dimmed">
        {t('Checking sign-in…')}
      </Text>
    );
  }
  if (session === null || !session.verified) {
    return (
      <Stack gap={6} align="flex-start">
        {session !== null && (
          <Text size="xs" c="dimmed">
            {t('Verify {email} to subscribe.', { email: session.email })}
          </Text>
        )}
        <Button size="xs" onClick={() => openSettings('account')} data-testid="tier-sign-in">
          {session === null ? t('Sign in to subscribe') : t('Open your account')}
        </Button>
      </Stack>
    );
  }
  return <PlanPanel config={billing.config} session={session} documents={billing.documents} returning={returning} />;
}

/** Subscribe, where the build offers it: nothing otherwise. */
export function TierSubscribe() {
  return BILLING === null ? null : <TierSubscribeFor billing={BILLING} />;
}
