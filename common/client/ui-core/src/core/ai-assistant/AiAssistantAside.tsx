import { t } from '@microquant/model/core/i18n/locale';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActionIcon, AppShell, ScrollArea, Text } from '@mantine/core';
import type { ChatMessageJson, ChatOperationJson } from '@microquant/api-core';
import { numberToTimestamp } from '@microquant/model/core/utils/date-utils';
import CustomIconWrapper from '@microquant/ui-kit/core/custom/CustomIcon.tsx';
import { tNodes } from '@microquant/ui-kit/core/i18n/useT.ts';
import { ASSISTANT_ICON } from '@microquant/ui-kit/core/utils/constants.ts';
import { notifyError } from '@microquant/ui-kit/core/utils/notification-utils.tsx';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';

import { useRefreshInstalledWidgets } from '../../dashboards/widgets/installed/installedWidgets.tsx';
import { useBackend } from '../backend/BackendProvider.tsx';
import {
  assistantFailureMessage,
  CREDITS_EXHAUSTED,
  isAiChatRejection,
  isAiKeyRefused,
  MODEL_NOT_IN_PLAN,
  THREAD_TOO_LONG,
} from '../backend/errors.ts';
import { usePanelConversion } from '../code-import/usePanelConversion.ts';
import { MainAsideHeader } from '../layouts/main-layout/aside/MainAsideHeader.tsx';
import { useShellSlots } from '../layouts/main-layout/ShellSlots.tsx';
import { useScope } from '../tenant/TenantProvider.tsx';
import { refreshDagboards } from '../workspace-storage/storage-changes.ts';
import { AIAssistantInput } from './AIAssistantInput.tsx';
import { AssistantCreditsBar } from './credits/AssistantCreditsBar.tsx';
import { planModels } from './credits/credits.ts';
import { CreditsRanOut } from './credits/CreditsRanOut.tsx';
import {
  useAssistantCredits,
  useAssistantCreditsStore,
} from './credits/useAssistantCredits.ts';
import useAiAskQuestion from './hooks/useAiAskQuestion.ts';
import useAiChatHistory from './hooks/useAiChatHistory.ts';
import useAiChatThreadCreator from './hooks/useAiChatThreadCreator.ts';
import { useAssistantReady } from './hooks/useAskAssistant.ts';
import { operationLine, operationToOpen, savedDagboards } from './operations.ts';
import { ConversionInPanel } from './QuestionsAndAnswers/ConversionInPanel.tsx';
import { QuestionsAndAnswers } from './QuestionsAndAnswers/QuestionsAndAnswers.tsx';
import useAiChatStore from './store/useAiChatStore.ts';
import {
  useAssistantPageStore,
  withPage,
} from './store/useAssistantPageStore.ts';

const BOTTOM_THRESHOLD = 3;

/**
 * What the panel says it is, under its input in both editions, as the EU AI Act's Article 50 asks
 * of a system that talks with people.
 */
export const aiDisclosure = () =>
  t('The assistant is an AI, and its answers may be wrong. Check what it makes.');

/**
 * Why the assistant couldn't answer, as the backend says it for people, such as what the user must
 * do first, a vendor's rate limit or outage, or the tool that failed, else the generic message.
 * A refused AI key also opens the edition's AI setup, when it has one, to change it.
 */
const notifyAskFailed = async (error: unknown, openSetup?: () => void) => {
  const message = await assistantFailureMessage(error);
  notifyError(message ?? t("Couldn't answer. Try again."));
  if (openSetup && (await isAiKeyRefused(error))) openSetup();
};

export const AiAssistantAside = () => {
  // ** global state ** //
  const { assistantSetup, assistantCreditsOwner = 'org' } = useShellSlots();
  const ready = useAssistantReady();
  const nav = useNavigate();
  const {
    thread,
    threadTooLong,
    pendingQuestion,
    pendingNote,
    setThread,
    clearPendingQuestion,
  } = useAiChatStore();
  const { mutateAsync: createNewThread } = useAiChatThreadCreator();
  const { data: threadHistory } = useAiChatHistory(thread?.id);
  const {
    mutateAsync: askQuestion,
    isPending,
    variables: asking,
  } = useAiAskQuestion();
  const scope = useScope();
  const refreshWidgets = useRefreshInstalledWidgets();
  const queryClient = useQueryClient();
  const org = scope.assistant ?? scope.org;
  const { codeImport } = useBackend();
  // The managed AI credits the questions are charged to, if any
  const { data: credits, refetch: refetchCredits } = useAssistantCredits(org);
  const {
    model: picked,
    costs,
    ranOutIn,
    pick,
    setCost,
    setRanOutIn,
  } = useAssistantCreditsStore();
  // A conversion asked from elsewhere, such as the single-user prompt with a file, shows in
  // place of the conversation until the next question
  const {
    conversion,
    run: runConversion,
    clear: clearConversion,
  } = usePanelConversion();
  // The dagboard or brick open beside the panel, which questions are about
  const page = useAssistantPageStore((state) => state.page);

  // ** local state ** //
  const scrollAreaViewport = useRef<HTMLDivElement>(null);
  const questionInput = useRef<HTMLInputElement>(null);
  const [hasUserScrolledUp, setHasUserScrolledUp] = useState(false);
  const isProgrammaticScroll = useRef(false);
  const [submittedMsg, setSubmittedMsg] = useState<string | undefined>(
    undefined
  );

  // ** local vars ** //
  // What the assistant needs first, such as an AI linked, in place of the input until it's ready
  const needsSetup = !ready && assistantSetup !== undefined;
  // A question asked from elsewhere, such as the app's prompt's, waits for that, shown as asked
  const waiting = ready ? undefined : pendingQuestion;
  // The input waits while a conversion runs, as it can't change what isn't saved
  const takesQuestions = !needsSetup && conversion?.status !== 'converting';
  // The next question starts a new conversation
  const startsThread = thread === undefined || threadTooLong;
  // A question of the conversation shown is being answered, or its new conversation is starting:
  // the next waits for it, so that it's asked after the answer, with it, and its answer lands
  // under it
  const answering =
    (isPending && asking?.threadId === thread?.id) ||
    (startsThread && submittedMsg !== undefined);
  // The plan's models, and the one that answers: the one picked, or else the plan's first
  const models = useMemo(
    () => (credits ? planModels(credits.plan) : []),
    [credits?.plan]
  );
  const model = models.find(({ id }) => id === picked) ?? models[0];
  // Once the assistant refused a question for the credits, and until they're read as available, or
  // as not charged, as with the user's own key, the org's admins can buy more, or set the org's own
  // engine, in place of asking
  const outOfCredits =
    ranOutIn === org && credits !== null && credits?.available !== true;
  const shownQuestion = waiting ?? (startsThread ? submittedMsg : undefined);
  const messages: ChatMessageJson[] = useMemo(() => {
    return shownQuestion !== undefined
      ? [
          {
            content: shownQuestion,
            createdAt: numberToTimestamp(new Date().getTime()),
            role: 'user',
            id: '',
          },
        ]
      : threadHistory?.messages || [];
  }, [shownQuestion, threadHistory]);

  // ** handlers ** //
  const handleAskError = async (error: unknown) => {
    if (await isAiChatRejection(error, THREAD_TOO_LONG)) {
      // The conversation stays shown until the next question starts a new one
      setSubmittedMsg(undefined);
      notifyError(
        t(
          'This conversation is too long to continue. Your next question starts a new one.'
        )
      );
    } else if (await isAiChatRejection(error, CREDITS_EXHAUSTED)) {
      // What's left to do shows in place of the input, until the credits are read as available. A
      // question can be refused while some are left, when they don't cover its most possible cost:
      // the input stays, for a question that costs less or a cheaper model. They're read first, since
      // the panel takes questions again while the credits it has read are available
      const { data } = await refetchCredits();
      if (data?.available)
        notifyError(
          t(
            '{owner, select, user {Your AI credits don’t cover this question. Pick a cheaper model, or get more credits.} other {Your org’s AI credits don’t cover this question. Pick a cheaper model, or get more credits.}}',
            { owner: assistantCreditsOwner }
          )
        );
      else setRanOutIn(org);
    } else if (await isAiChatRejection(error, MODEL_NOT_IN_PLAN)) {
      // The plan changed: its first model answers next
      pick(undefined);
      void refetchCredits();
      notifyError(
        t(
          '{owner, select, user {Your plan doesn’t include this AI model. Pick another and ask again.} other {Your org’s plan doesn’t include this AI model. Pick another and ask again.}}',
          { owner: assistantCreditsOwner }
        )
      );
    } else {
      void notifyAskFailed(error, assistantSetup?.open);
    }
  };

  // Opens what an answer made: the dagboard it saved, with the panel still open, else its last
  // brick, once the widgets it made, if any, are listed, so the dagboard draws them. The
  // dagboards it saved, and the Dagboards list, read again, so an open one shows what the answer
  // saved, unless it has unsaved changes. Run once, as the answer comes, though the panel was
  // closed while it was asked, or another conversation was started since: the router and the
  // query client outlive the panel.
  const handleMessageOperations = useCallback(
    (ops: ChatOperationJson[]) => {
      refreshDagboards(queryClient, savedDagboards(ops));
      const op = operationToOpen(ops);
      const madeWidgets = ops.some(({ type }) => type === 'create_widget');

      const open = () => {
        if (!op) return;
        const { to } = operationLine(op, scope);
        if (to) {
          nav({ to });
        } else {
          console.warn('Cannot open what the assistant made:', op.type, op.id);
        }
      };
      if (madeWidgets) {
        refreshWidgets().then(open, open);
      } else {
        open();
      }
    },
    [nav, scope, refreshWidgets, queryClient]
  );

  // Asks with the model picked, and notes what the answer cost: the org's credits used from the
  // balance shown as it was asked to just after. Reading the balance again as it's asked could land
  // after a quick answer was charged.
  const ask = (message: string, threadId: string) => {
    const asked = models.some(({ id }) => id === picked) ? picked : undefined;
    const start = credits;
    askQuestion({ message, threadId, org, model: asked })
      .then(async ({ response }) => {
        const made = response?.operations ?? [];
        if (made.length > 0) handleMessageOperations(made);
        if (!start || !response?.id) return;
        const { data: end } = await refetchCredits();
        // An answer that cost nothing came from the org's own engine
        if (end && end.used > start.used) {
          setCost(response.id, end.used - start.used);
        }
      })
      .catch((error: unknown) => void handleAskError(error));
  };

  // Asked with the page beside the panel as it's asked, which the conversation shows as a caption.
  // Resolves to false when the new conversation it starts can't start, so the input gets the
  // question back to try again.
  const submitQuestion = (question: string) => {
    const message = withPage(question, useAssistantPageStore.getState().page);
    clearConversion();
    if (startsThread) {
      // Shown, as asked, until its conversation is set: then the conversation shows it
      setSubmittedMsg(message);
      return createNewThread(message).then(
        (resp) => {
          setThread(resp!);
          setSubmittedMsg((shown) => (shown === message ? undefined : shown));
          ask(message, resp!.id!);
          return true;
        },
        (error: unknown) => {
          // No longer working on it, unless another question was asked since
          setSubmittedMsg((shown) => (shown === message ? undefined : shown));
          void notifyAskFailed(error, assistantSetup?.open);
          return false;
        }
      );
    }
    ask(message, thread.id!);
    return Promise.resolve(true);
  };

  const scrollToBottom = () => {
    if (scrollAreaViewport.current) {
      isProgrammaticScroll.current = true;

      scrollAreaViewport.current.scrollTo({
        top: scrollAreaViewport.current.scrollHeight,
        behavior: 'smooth',
      });
    }
  };

  const handleScrollPositionChange = () => {
    if (scrollAreaViewport.current) {
      const viewport = scrollAreaViewport.current;
      const { scrollTop, scrollHeight, clientHeight } = viewport;

      const isAtBottom =
        scrollTop + clientHeight >= scrollHeight - BOTTOM_THRESHOLD;

      if (isProgrammaticScroll.current) {
        if (isAtBottom) {
          isProgrammaticScroll.current = false;
        }
        return;
      }

      setHasUserScrolledUp(!isAtBottom);
    }
  };

  // ** Effects ** //
  // A question asked from elsewhere, such as "Explain this dagboard" or the app's prompt, once the
  // assistant can take it. The store's question is taken as it's asked, so that it's asked once,
  // and the input is focused for the next one.
  useEffect(() => {
    const question = useAiChatStore.getState().pendingQuestion;
    if (!ready || question === undefined) return;
    clearPendingQuestion();
    submitQuestion(question);
    questionInput.current?.focus();
  }, [ready, pendingQuestion]);

  // A conversion asked from elsewhere, once the assistant can take it, in the assistant's org
  const convert = () => {
    if (codeImport) runConversion(codeImport, scope.assistant);
  };
  useEffect(() => {
    if (ready && conversion?.status === 'waiting') convert();
  }, [ready, conversion?.status]);

  // Credits bought, the next period's allowance, or questions no longer charged take questions again
  const uncharged = credits === null;
  useEffect(() => {
    if ((uncharged || credits?.available) && ranOutIn === org)
      setRanOutIn(undefined);
  }, [uncharged, credits?.available, ranOutIn, org]);

  useEffect(() => {
    if (scrollAreaViewport.current) {
      const viewport = scrollAreaViewport.current;
      const { scrollTop, scrollHeight, clientHeight } = viewport;

      const isAtBottom =
        scrollTop + clientHeight >= scrollHeight - BOTTOM_THRESHOLD;

      if (isAtBottom) {
        return;
      }

      if (!hasUserScrolledUp) {
        isProgrammaticScroll.current = true;

        viewport.scrollTo({
          top: viewport.scrollHeight,
          behavior: 'smooth',
        });
      }
    }
  }, [messages, conversion, hasUserScrolledUp]);

  return (
    <>
      <MainAsideHeader title={t('Assistant')} icon={ASSISTANT_ICON} />
      <AppShell.Section
        component={ScrollArea}
        viewportRef={scrollAreaViewport}
        onScrollPositionChange={handleScrollPositionChange}
        grow
        scrollbars="y"
        offsetScrollbars
        styles={{
          viewport: {
            paddingTop: '12px',
            paddingLeft: '12px',
            position: 'relative',
          },
        }}
      >
        {conversion ? (
          <ConversionInPanel conversion={conversion} onRetry={convert}>
            {needsSetup && <assistantSetup.Setup />}
          </ConversionInPanel>
        ) : (
          <QuestionsAndAnswers
            messages={messages}
            isLoading={
              waiting === undefined &&
              (isPending || (startsThread && submittedMsg !== undefined))
            }
            note={waiting === undefined ? undefined : pendingNote}
            costs={costs}
          >
            {needsSetup && <assistantSetup.Setup />}
          </QuestionsAndAnswers>
        )}
        {hasUserScrolledUp && (
          <ActionIcon
            size="xl"
            style={{
              position: 'absolute',
              left: '50%',
              transform: 'translateX(-50%)',
              bottom: '0',
              zIndex: 400,
            }}
            onClick={scrollToBottom}
            aria-label={t('Scroll to bottom')}
          >
            <CustomIconWrapper icon="tabler:arrow-down" size="xl" />
          </ActionIcon>
        )}
      </AppShell.Section>
      <AppShell.Section
        px={14}
        py={12}
        style={{ borderTop: '1px solid var(--mantine-color-default-border)' }}
      >
        {outOfCredits && <CreditsRanOut />}
        {takesQuestions && !outOfCredits && (
          <>
            {page && (
              <Text
                size="xs"
                c="dimmed"
                mb={8}
                truncate
                data-testid="assistant-page"
              >
                {page.kind === 'brick'
                  ? tNodes('About this brick: {title}', {
                      title: <b>{page.title}</b>,
                    })
                  : tNodes('About this dagboard: {title}', {
                      title: <b>{page.title}</b>,
                    })}
              </Text>
            )}
            {credits && (
              <AssistantCreditsBar
                credits={credits}
                models={models}
                model={model}
                onPick={pick}
              />
            )}
            <AIAssistantInput
              onQuestionSubmit={submitQuestion}
              waits={answering}
              inputRef={questionInput}
              placeholder={
                messages.length || conversion
                  ? t('Ask for a change')
                  : t('Ask the assistant')
              }
            />
          </>
        )}
        {/* Without the input too, while a question waits for an AI */}
        <Text
          size="xs"
          c="dimmed"
          mt={takesQuestions || outOfCredits ? 8 : 0}
          data-testid="assistant-disclosure"
        >
          {aiDisclosure()}
        </Text>
      </AppShell.Section>
    </>
  );
};
