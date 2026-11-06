// The assistant's AI: where it comes from, a subscriber's AI credits or the user's own key,
// and one model choice, whose list follows the source and which is kept per source. The own key is
// a provider, a model from the contracts' list, and the key, which backend-worker's AssistantKey
// keeps in the window and the form never shows back. The credits need sign-in and a plan:
// their model is one of the plan's on the rate card, which the managed AI's calls
// name. The chosen source is used, and the other stays saved; without a choice, the key once it's
// set, else the credits. Settings → AI shows the form in its "Use AI in dagboard.ai" tab, which
// saves in place; the conversion's modal, Make and the prompt's Go show it as a dialog, which then
// goes on. The assistant's panel shows a card that opens Settings there until an AI is set
// up. The form says how a change went itself, since ui-kit's notifications load their icons from
// Iconify.
import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import {
  Anchor, Box, Button, Checkbox, Group, Paper, Radio, Select, Stack, Text, TextInput, ThemeIcon, Title, VisuallyHidden,
} from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { modals } from '@mantine/modals';
import { statusOfRejection, type AiSource, type AssistantCredits, type AssistantKey, type AssistantKeyStatus } from '@microquant/api-core';
import { AI_PROVIDERS, AI_VENDORS, aiModelLabel, type AiVendor } from '@microquant/contracts/assistant';
import { PLANS } from '@microquant/contracts/plans';
import { t } from '@microquant/model/core/i18n/locale';
import { creditsText, formatCredits, planModels, type PlanModel } from '@microquant/ui-core/core/ai-assistant/credits/credits.ts';
import {
  assistantCreditsKey, useAssistantCredits, useAssistantCreditsStore,
} from '@microquant/ui-core/core/ai-assistant/credits/useAssistantCredits.ts';
import { useBackend } from '@microquant/ui-core/core/backend/BackendProvider.tsx';
import { useShellSlotsIfAny, type AssistantSetup, type AssistantSetupFormProps } from '@microquant/ui-core/core/layouts/main-layout/ShellSlots.tsx';
import { useScopeIfAny } from '@microquant/ui-core/core/tenant/TenantProvider.tsx';
import { openSettings } from '@microquant/ui-core/core/user-settings/openSettings.ts';
import CustomIconWrapper from '@microquant/ui-kit/core/custom/CustomIcon.tsx';
import { useLocaleChoice } from '@microquant/ui-kit/core/i18n/useT.ts';
import { useQuery, useQueryClient } from '@tanstack/react-query';

const PROVIDERS = AI_VENDORS.map((value) => ({ value, label: AI_PROVIDERS[value].label }));

const AI_ICON = 'tabler:cpu';

const STATUS_KEY = ['assistant-key'];

/** The part of Settings → AI that this form is, which `openSettings()` takes. */
export const AI_SOURCE_PART = 'dagboard-to-ai';

/** The settings section with the account, where credits are bought. */
const ACCOUNT_SECTION = 'account';

function useAssistantKey(): AssistantKey {
  const { assistantKey } = useBackend();
  if (assistantKey === undefined) {
    throw new Error('The backend keeps no AI key');
  }
  return assistantKey;
}

/**
 * The key's status, without the key: whether one is set, the vendor, the model, Remember, the
 * source and the credits' model. A backend that keeps no key has no status.
 */
function useAssistantKeyStatus() {
  const { assistantKey } = useBackend();
  const queryClient = useQueryClient();
  useEffect(() => {
    // Another tab changed the key or the settings
    const refetch = () => void queryClient.invalidateQueries({ queryKey: STATUS_KEY });
    window.addEventListener('storage', refetch);
    return () => window.removeEventListener('storage', refetch);
  }, [queryClient]);
  return useQuery({ queryKey: STATUS_KEY, queryFn: () => assistantKey!.status(), enabled: assistantKey !== undefined, staleTime: Infinity });
}

/**
 * Whether an AI is set up, and how: by the user's own key, by a subscriber's AI credits, or by the
 * edition, whose backend keeps no key, such as studio's, where the org's AI engine answers.
 */
export type AiLinked =
  | { linked: false }
  | {
      linked: true;
      way: 'key';
      vendor: AiVendor;
      model: string;
      /** What's in use, as Settings says it: "Claude Opus 5.5 · Own key". */
      label: string;
    }
  | {
      linked: true;
      way: 'credits';
      /** The model that answers, by its id on the rate card, if the plan offers one. */
      model?: string;
      /** As Settings says it: "Claude Sonnet 5.5 · AI credits · 100 left". */
      label: string;
    }
  | { linked: true; way: 'edition'; label: string };

/** The edition's own AI, for a backend that keeps no key. */
const editionLinked = (): AiLinked => ({ linked: true, way: 'edition', label: t('The assistant’s own AI') });

/**
 * The AI credits the assistant's questions are charged to, as its panel reads them:
 * null for none, as with the user's own key in use, no one signed in, or a backend without credits,
 * and undefined until they're read.
 */
function useLinkedCredits(): AssistantCredits | null | undefined {
  const { assistant } = useBackend();
  const scope = useScopeIfAny();
  const credits = useAssistantCredits(scope?.assistant ?? scope?.org ?? '');
  if (assistant.credits === undefined || credits.isError) {
    return null;
  }
  return credits.data;
}

/**
 * The signed-in subscriber's credits, whichever source is in use: null with no one signed in, and
 * undefined until they're read, or where the backend offers no credits. Signing in or out reads
 * them again, as it does the assistant's.
 */
function useAccountCredits() {
  const { assistant } = useBackend();
  return useQuery<AssistantCredits | null>({
    queryKey: [...assistantCreditsKey('').slice(0, 1), 'account'],
    queryFn: async () => (await assistant.accountCredits?.()) ?? null,
    enabled: assistant.accountCredits !== undefined,
    retry: false,
    staleTime: 0,
  });
}

/** Whether the credits can answer: some are left, or the plan offers a model. */
const creditsUsable = (credits: AssistantCredits) => credits.available || planModels(credits.plan).length > 0;

/** The model the credits answer with: the one chosen, if the plan offers it, else the plan's first. */
function creditsModelOf(plan: string, chosen: string | undefined): PlanModel | undefined {
  const models = planModels(plan);
  return models.find(({ id }) => id === chosen) ?? models[0];
}

/**
 * Whether an AI is set up, which the assistant needs to answer, and the sidebar and the
 * home's prompt read: undefined until the status is read. The source chosen answers, or without a
 * choice, the key once it's set; the credits once they can answer, or once chosen; else the key.
 */
export function useAiLinked(): AiLinked | undefined {
  const keeps = useBackend().assistantKey !== undefined;
  const { data: status } = useAssistantKeyStatus();
  const credits = useLinkedCredits();
  // The labels are in the chosen language
  const locale = useLocaleChoice();
  return useMemo(() => {
    if (!keeps) return editionLinked();
    if (status === undefined) return undefined;
    if (status.set && status.source !== 'credits') return linkedBy(status);
    if (credits === undefined) return undefined;
    // Chosen with a key set, credits that can't answer stay in use, and the panel offers the key
    if (credits !== null && (creditsUsable(credits) || status.set)) return linkedByCredits(credits, status.creditsModel);
    return status.set ? linkedBy(status) : { linked: false };
  }, [keeps, status, credits, locale]);
}

function linkedBy({ vendor, model }: AssistantKeyStatus): AiLinked {
  return { linked: true, way: 'key', vendor, model, label: t('{model} · Own key', { model: aiModelLabel(vendor, model) }) };
}

function linkedByCredits({ plan, unlimited, balance }: AssistantCredits, chosen: string | undefined): AiLinked {
  const model = creditsModelOf(plan, chosen);
  const left = unlimited ? t('Unlimited') : t('{credits} left', { credits: creditsText(Math.max(balance, 0)) });
  return {
    linked: true, way: 'credits', ...(model && { model: model.id }),
    label: [model?.title, t('AI credits'), left].filter(Boolean).join(' · '),
  };
}

/**
 * Keeps the assistant panel's model and the credits' model saved in Settings the same: the saved
 * one starts the panel's, and one picked in the panel is saved, once per backend however many
 * places ask. The plan's first, after the panel learns the plan dropped the model picked, clears it.
 */
const followers = new Map<AssistantKey, { count: number; stop: () => void }>();
function useCreditsModelFollowed(): void {
  const { assistantKey } = useBackend();
  const queryClient = useQueryClient();
  const { data: status } = useAssistantKeyStatus();
  const saved = status?.creditsModel;
  useEffect(() => {
    const { model, pick } = useAssistantCreditsStore.getState();
    if (saved !== undefined && model === undefined) pick(saved);
  }, [saved]);
  useEffect(() => {
    if (assistantKey === undefined) return;
    let follower = followers.get(assistantKey);
    if (follower === undefined) {
      const stop = useAssistantCreditsStore.subscribe(({ model }, before) => {
        if (model === before.model) return;
        void assistantKey.set({ creditsModel: model ?? null }).then((next) => queryClient.setQueryData(STATUS_KEY, next));
      });
      follower = { count: 0, stop };
      followers.set(assistantKey, follower);
    }
    follower.count += 1;
    const following = follower;
    return () => {
      following.count -= 1;
      if (following.count === 0) {
        following.stop();
        followers.delete(assistantKey);
      }
    };
  }, [assistantKey, queryClient]);
}

/** Whether the assistant can take questions: an AI is set up. */
function useAssistantReady(): boolean {
  useCreditsModelFollowed();
  return useAiLinked()?.linked ?? false;
}

/** A change to the settings, and how it went. */
function useKeyChange() {
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<{ failed: boolean; text: string }>();

  const change = async (done: string, action: () => Promise<AssistantKeyStatus>) => {
    setBusy(true);
    setOutcome(undefined);
    try {
      queryClient.setQueryData(STATUS_KEY, await action());
      // The credits are charged only while the key isn't in use
      void queryClient.invalidateQueries({ queryKey: assistantCreditsKey('').slice(0, 1) });
      setOutcome({ failed: false, text: done });
      return true;
    } catch (error) {
      setOutcome({ failed: true, text: (await statusOfRejection(error))?.message ?? t('Something went wrong. Try again.') });
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, outcome, change };
}

function Outcome({ outcome }: { outcome?: { failed: boolean; text: string } }) {
  if (outcome === undefined) {
    return null;
  }
  return (
    <Text size="sm" c={outcome.failed ? 'red' : 'dimmed'} role={outcome.failed ? 'alert' : 'status'}>
      {outcome.text}
    </Text>
  );
}

/** A source, as a card with its radio, its name and its line. */
function Source({ value, title, line, checked, disabled, children }: {
  value: AiSource;
  title: string;
  line: ReactNode;
  checked: boolean;
  disabled?: boolean;
  children?: ReactNode;
}) {
  return (
    <Paper
      radius="lg"
      px={16}
      py={14}
      bg={checked ? 'var(--app-tint)' : undefined}
      style={{ border: checked ? '1.5px solid var(--mantine-primary-color-filled)' : '1px solid var(--app-control-border)' }}
    >
      <Radio
        value={value}
        disabled={disabled}
        label={<Text span fz={15} fw={650}>{title}</Text>}
        description={line}
        styles={{ description: { fontSize: 13.5, lineHeight: 1.5 } }}
      />
      {children}
    </Paper>
  );
}

/** "Pro", the plan's title, or its id. */
const planTitle = (plan: string) => PLANS.plans.find(({ id }) => id === plan)?.title ?? plan;

/** "390 in, 1,950 out": a model's credits per million tokens. */
const ratesText = ({ rates }: PlanModel) => t('{input} in, {output} out', { input: formatCredits(rates.input), output: formatCredits(rates.output) });

/** The credits' card: the plan and the balance, or what they need, with a way to the account. */
function CreditsSource({ credits, checked, onAccount }: { credits: AssistantCredits | null | undefined; checked: boolean; onAccount: () => void }) {
  const usable = credits != null && creditsUsable(credits);
  const account = (label: string) => (
    <Anchor component="button" type="button" size="sm" onClick={onAccount}>
      {label}
    </Anchor>
  );
  let line: ReactNode = t('Billed to the dagboard.ai plan.');
  let link: ReactNode = null;
  if (credits === null) {
    line = t('Needs a dagboard.ai account and plan.');
    link = account(t('Sign in'));
  } else if (credits !== undefined && !usable) {
    line = t('The {plan} plan has no AI credits.', { plan: planTitle(credits.plan) });
    link = account(t('Subscribe'));
  } else if (credits !== undefined) {
    line = credits.unlimited
      ? t('{plan} plan · Unlimited', { plan: planTitle(credits.plan) })
      : t('{plan} plan · {credits} left', { plan: planTitle(credits.plan), credits: creditsText(Math.max(credits.balance, 0)) });
    link = credits.unlimited ? null : account(t('Buy credits'));
  }
  return (
    <Source value="credits" title={t('AI credits')} line={line} checked={checked} disabled={!usable}>
      {link && <Box mt={6} pl={{ base: 0, xs: 32 }}>{link}</Box>}
    </Source>
  );
}

interface AiSourceFormProps {
  /** What it says above the sources. */
  intro?: ReactNode;
  /** The main action. */
  action: string;
  /** The other button, which Settings doesn't have. */
  dismiss?: string;
  /** The provider it shows first, rather than the one saved. */
  initialVendor?: AiVendor;
  onLinked?: () => void;
  onDismiss?: () => void;
  /** Called before it opens Settings' account, such as to close the dialog it's in. */
  onLeave?: () => void;
}

/**
 * The form, which the dialog and Settings both show: the sources, AI credits first, the
 * key's fields under its own, one model whose list follows the source, the main button and, in the
 * dialog, the other one. A build without AI credits has the key alone, with no radio.
 */
function AiSourceForm({ intro, action, dismiss, initialVendor, onLinked, onDismiss, onLeave }: AiSourceFormProps) {
  const assistantKey = useAssistantKey();
  const { assistant } = useBackend();
  const { data: status } = useAssistantKeyStatus();
  const linked = useAiLinked();
  const { data: credits } = useAccountCredits();
  const offersCredits = assistant.accountCredits !== undefined;
  const { busy, outcome, change } = useKeyChange();
  const [source, setSource] = useState<AiSource>();
  const [vendor, setVendor] = useState<AiVendor | undefined>(initialVendor);
  const [keyModel, setKeyModel] = useState<string>();
  const [creditsModel, setCreditsModel] = useState<string>();
  const [key, setKey] = useState('');
  const [remember, setRemember] = useState<boolean>();
  // The rest of the note on the key, a click away
  const [keyKept, { toggle: toggleKeyKept }] = useDisclosure(false);
  const { track } = useShellSlotsIfAny();

  if (status === undefined) {
    return null;
  }
  // Until the user picks one, the source in use, as In use says it; with none, the key, since the
  // credits can't answer then; and the saved choice only until the status of both is read
  const inUse = linked?.linked && linked.way !== 'edition' ? linked.way : undefined;
  const shownSource: AiSource = offersCredits ? source ?? inUse ?? (linked === undefined ? status.source ?? 'key' : 'key') : 'key';
  const shownVendor = vendor ?? status.vendor;
  const provider = AI_PROVIDERS[shownVendor];
  const shownKeyModel = keyModel ?? (shownVendor === status.vendor ? status.model : provider.models[0]!.id);
  const shownRemember = remember ?? status.remember;
  // The key set is the saved provider's: another provider needs its own, which replaces it
  const keySet = status.set && shownVendor === status.vendor;
  const keyModels = provider.models.map(({ id, label }) => ({ value: id, label }));
  // A model the user saved that the list doesn't have, shown by its id
  if (!keyModels.some(({ value }) => value === shownKeyModel)) {
    keyModels.push({ value: shownKeyModel, label: shownKeyModel });
  }
  const plan = credits ? planModels(credits.plan) : [];
  const shownCreditsModel = credits ? creditsModelOf(credits.plan, creditsModel ?? status.creditsModel) : undefined;
  const onCredits = shownSource === 'credits';
  const ready = onCredits ? credits != null && creditsUsable(credits) : keySet || key.trim() !== '';

  const save = async (event: FormEvent) => {
    event.preventDefault();
    const typed = key.trim() !== '';
    const saved = await change(t('Saved.'), () =>
      assistantKey.set({
        ...(typed && { key }),
        ...(offersCredits && { source: shownSource }),
        // The key's provider, model and Remember go with the key alone: saving the credits after
        // only looking at another provider would drop the saved key, which is the saved one's
        ...((!onCredits || typed) && { vendor: shownVendor, model: shownKeyModel, remember: shownRemember }),
        ...(onCredits && shownCreditsModel && { creditsModel: shownCreditsModel.id }),
      }),
    );
    if (saved) {
      setKey('');
      if (onCredits && !typed) {
        // Own key shows the saved key's again, not the provider only looked at
        setVendor(undefined);
        setKeyModel(undefined);
        setRemember(undefined);
      }
      if (onCredits && shownCreditsModel) {
        // The panel answers with it next
        useAssistantCreditsStore.getState().pick(shownCreditsModel.id);
      }
      track?.('AI linked', { provider: onCredits ? 'credits' : shownVendor });
      onLinked?.();
    }
  };

  const remove = () =>
    change(t('Key removed.'), async () => {
      await assistantKey.clear();
      return assistantKey.status();
    });

  const toAccount = () => {
    onLeave?.();
    openSettings(ACCOUNT_SECTION);
  };

  // The key's fields: under its own card beside the credits, else alone
  const keyFields = (
    <>
      <Select
        label={t('Provider')}
        data={PROVIDERS}
        value={shownVendor}
        onChange={(value) => {
          setVendor((value as AiVendor | null) ?? undefined);
          setKeyModel(undefined);
        }}
        allowDeselect={false}
        disabled={busy}
        maw={320}
      />
      <TextInput
        label={t('{provider} API key', { provider: provider.label })}
        size="md"
        radius={12}
        type="password"
        autoComplete="off"
        spellCheck={false}
        // The key is never shown back: the field only takes a new one
        placeholder={keySet ? t('Key set. Paste a new one to replace it.') : `${provider.keyPrefix}…`}
        value={key}
        onChange={(event) => setKey(event.currentTarget.value)}
        disabled={busy}
      />
      <Group justify="space-between" gap="xs">
        <Checkbox
          label={t('Remember on this device')}
          checked={shownRemember}
          onChange={(event) => setRemember(event.currentTarget.checked)}
          disabled={busy}
        />
        <Anchor href={provider.console} target="_blank" rel="noopener noreferrer" size="sm">
          <Group gap={4} wrap="nowrap" component="span">
            <span>{t('Get a key from {provider}', { provider: provider.label })}</span>
            <CustomIconWrapper icon="tabler:external-link" size="sm" />
          </Group>
        </Anchor>
      </Group>
      <Text size="xs" c="dimmed" lh={1.5}>
        {t('The key stays in this browser. Prompts, the files the assistant reads and brick results go only to {provider}.', {
          provider: provider.label,
        })}{' '}
        <Anchor component="button" type="button" size="xs" aria-expanded={keyKept} onClick={toggleKeyKept}>
          {t('How the key is stored')}
        </Anchor>
      </Text>
      {keyKept && (
        <Text size="xs" c="dimmed" lh={1.5}>
          {t(
            "Any script on this page, browser extensions included, can read the key. With Remember on, it stays unencrypted in this browser until removed or the site's data is cleared; with it off, until the tab closes.",
          )}
        </Text>
      )}
      {/* The shown provider's key alone: another provider's is the saved one's, which it would remove */}
      {keySet && (
        <Group>
          <Button variant="subtle" color="red" size="compact-sm" onClick={() => void remove()} disabled={busy}>
            {t('Remove key')}
          </Button>
        </Group>
      )}
    </>
  );

  return (
    <form onSubmit={(event) => void save(event)}>
      <Stack gap="md">
        {intro}
        {offersCredits ? (
          // The hidden label as a block, so its empty line doesn't push the sources down
          <Radio.Group
            value={shownSource}
            onChange={(value) => setSource(value as AiSource)}
            label={<VisuallyHidden>{t('Source')}</VisuallyHidden>}
            styles={{ label: { display: 'block' } }}
          >
            <Stack gap="sm">
              <CreditsSource credits={credits} checked={onCredits} onAccount={toAccount} />
              <Source value="key" title={t('Own key')} line={t('Billed by the provider.')} checked={!onCredits}>
                <Stack gap="sm" mt="sm" pl={{ base: 0, xs: 32 }}>
                  {keyFields}
                </Stack>
              </Source>
            </Stack>
          </Radio.Group>
        ) : (
          // The key is the one source, so it has no radio
          <Stack gap="sm">{keyFields}</Stack>
        )}
        {onCredits ? (
          <Select
            label={t('Model')}
            description={shownCreditsModel && t('{rates} credits per million tokens.', { rates: ratesText(shownCreditsModel) })}
            inputWrapperOrder={['label', 'input', 'description']}
            data={plan.map(({ id, title }) => ({ value: id, label: title }))}
            renderOption={({ option }) => {
              const model = plan.find(({ id }) => id === option.value)!;
              return (
                <Group justify="space-between" gap="md" wrap="nowrap" w="100%">
                  <span>{model.title}</span>
                  <Text span size="xs" c="dimmed">{ratesText(model)}</Text>
                </Group>
              );
            }}
            value={shownCreditsModel?.id ?? null}
            onChange={(value) => setCreditsModel(value ?? undefined)}
            allowDeselect={false}
            disabled={busy || plan.length === 0}
            maw={320}
          />
        ) : (
          <Select
            label={t('Model')}
            data={keyModels}
            value={shownKeyModel}
            onChange={(value) => setKeyModel(value ?? undefined)}
            allowDeselect={false}
            disabled={busy}
            maw={320}
          />
        )}
        <Outcome outcome={outcome} />
        <Group gap={10} mt={6}>
          <Button
            type="submit"
            size="md"
            h={48}
            radius={12}
            style={{ flex: '1 1 220px' }}
            rightSection={<CustomIconWrapper icon="tabler:arrow-right" size="sm" />}
            loading={busy}
            disabled={!ready}
          >
            {action}
          </Button>
          {dismiss !== undefined && (
            <Button variant="default" size="md" h={48} radius={12} fw={550} style={{ flex: '1 1 160px' }} onClick={onDismiss} disabled={busy}>
              {dismiss}
            </Button>
          )}
        </Group>
      </Stack>
    </form>
  );
}

/** The dialog's content: what to pick, then the form with its two buttons. */
function AiSetupDialogForm(props: AssistantSetupFormProps & Pick<AiSourceFormProps, 'initialVendor' | 'onLinked' | 'onLeave'>) {
  return (
    <AiSourceForm
      intro={
        <Text c="dimmed" lh={1.55}>
          {t('Choose where the AI comes from. Change it anytime in Settings → AI.')}
        </Text>
      }
      {...props}
    />
  );
}

interface LinkAiOptions {
  /** The heading: Set up AI, or Set up AI to start building when Go opens the dialog. */
  title?: string;
  /** The main action: Save, or Start building when Go opens the dialog. */
  action?: string;
  /** The other button: Not now, or Explore samples first. */
  dismiss?: string;
  /** The provider it shows first, such as the one picked on the dagboard.ai site. Default: the one saved. */
  vendor?: AiVendor;
  /** Called once an AI is set up, as the dialog closes. */
  onLinked?: () => void;
  /** Called when the user takes the other button. */
  onDismiss?: () => void;
}

/** The dialog's heading, beside the AI's icon on a tinted tile: Set up AI, unless `title` says otherwise. */
function AiSetupTitle({ title = t('Set up AI') }: { title?: string }) {
  return (
    <Group gap={14} wrap="nowrap" component="span">
      <ThemeIcon size={48} radius={14} variant="light" aria-hidden>
        <CustomIconWrapper icon={AI_ICON} size="md" />
      </ThemeIcon>
      <Title order={2} component="span" fz={23} fw={700}>
        {title}
      </Title>
    </Group>
  );
}

/** Opens the dialog that sets up the AI. */
export function openLinkAiDialog({ title = t('Set up AI'), action = t('Save'), dismiss = t('Not now'), vendor, onLinked, onDismiss }: LinkAiOptions = {}) {
  const modalId = modals.open({
    title: <AiSetupTitle title={title} />,
    size: 580,
    padding: 28,
    children: (
      <AiSetupDialogForm
        action={action}
        dismiss={dismiss}
        initialVendor={vendor}
        onLinked={() => {
          modals.close(modalId);
          onLinked?.();
        }}
        onDismiss={() => {
          modals.close(modalId);
          onDismiss?.();
        }}
        onLeave={() => modals.close(modalId)}
      />
    ),
  });
}

/** Opens Settings → AI at the part that sets up the assistant's AI. */
export const openAiSettings = () => openSettings(AI_SOURCE_PART);

/** What the assistant's panel shows until an AI is set up, under the question that waits for it. */
function AiSetupCard() {
  return (
    <Paper radius={12} px={14} py={12} bg="var(--app-tint)" style={{ border: '1px solid var(--app-tint-border)' }}>
      <Stack gap="sm">
        <Group gap={8} wrap="nowrap">
          <ThemeIcon size={28} radius={8} variant="light" aria-hidden>
            <CustomIconWrapper icon={AI_ICON} size="sm" />
          </ThemeIcon>
          <Title order={3} fz={15} fw={650}>
            {t('Set up AI')}
          </Title>
        </Group>
        <Text size="sm" lh={1.5}>
          {t('The assistant needs AI credits or an own key to answer.')}
        </Text>
        <Button radius={10} onClick={openAiSettings}>
          {t('Set up AI')}
        </Button>
      </Stack>
    </Paper>
  );
}

export const ASSISTANT_SETUP: AssistantSetup = {
  useReady: useAssistantReady,
  Setup: AiSetupCard,
  dialog: { title: <AiSetupTitle />, Form: AiSetupDialogForm },
  open: openAiSettings,
};

/** What's in use, as Settings' list and its part say it, such as "Claude Opus 5.5 · Own key". */
export function useAiStatus(): string | undefined {
  const linked = useAiLinked();
  if (linked === undefined) return undefined;
  return linked.linked ? linked.label : t('Not set up');
}

/** Settings → AI's "Use AI in dagboard.ai" part: what's in use, then the form, whose Save saves in place. */
export function AiSourceSettings() {
  const status = useAiStatus();
  if (status === undefined) {
    return null;
  }
  return (
    <AiSourceForm
      intro={
        <Text size="sm" data-testid="ai-in-use">
          {t('In use: {status}', { status })}
        </Text>
      }
      action={t('Save')}
    />
  );
}
