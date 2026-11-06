// What checks of code from outside found, for the trust dialog: at once, the static
// findings of a scan that reads the Logic Bricks without running them, and, when an AI key is set
// and the user agrees to send the code, the AI vendor's review, shown as its opinion. It names the
// files it checks as Logic Bricks, as files once a widget's script or stylesheet is among them, or as
// a widget package's files, before it's installed. Neither
// enables or blocks trusting: the user decides. Only a backend with CodeReview has them. Like the
// dialog, it shows no Iconify icon.
import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Badge,
  Button,
  Group,
  Loader,
  Stack,
  Text,
  Title,
} from '@mantine/core';
import {
  isWidgetCode,
  type CodeReview,
  type CodeReviewConcern,
  type CodeReviewFile,
  type CodeReviewResult,
  type CodeReviewUpdate,
  type CodeScan,
  type CodeScanRule,
} from '@microquant/api-core';
import { AI_VENDOR_NAMES } from '@microquant/contracts/assistant';
import { formatList, t } from '@microquant/model/core/i18n/locale';
import { useQuery } from '@tanstack/react-query';

import { useBackend } from '../../backend/BackendProvider.tsx';
import { rejectionMessage } from '../../backend/errors.ts';

/** A Logic Brick to check: its path and code, and the name the dialog lists it by, when another. */
export type CheckedFile = CodeReviewFile & { label?: string };

interface CodeFindingsProps {
  /** What the user trusts, which the review gets as the source's title. */
  name: string;
  /** What its dagboards say they do, which the review compares the code with. */
  description: string;
  files: CheckedFile[];
  /** The top-level modules the files may import besides the runtime's and their own, such as the rest of a repo's. */
  modules?: string[];
  /** An update's diff and commit messages, which the review reads too. */
  update?: CodeReviewUpdate;
  /**
   * What the files are, as the findings name them, and what `description` is, as the review offer
   * names it. Default: Logic Bricks, or files once a widget's code is among them, and the
   * dagboards' descriptions.
   */
  words?: FindingsWords;
}

/** How the findings name what they check, as their messages select it. */
export interface FindingsWords {
  /** Logic Bricks, or files. */
  file: 'brick' | 'file';
  /** What the review gets as `description`: the dagboards' descriptions, or a package's own. */
  described: 'dagboards' | 'package';
}

const BRICKS: FindingsWords = { file: 'brick', described: 'dagboards' };

// Logic Bricks with a widget's script or stylesheet among them
const FILES: FindingsWords = { ...BRICKS, file: 'file' };

/** The description the review gets for dagboards: each one's id and its description, if it has one. */
export const dagboardsDescription = (
  dagboards: { id: string; description?: string }[]
): string =>
  dagboards
    .map(({ id, description }) => (description ? `${id}: ${description}` : id))
    .join('\n');

export function CodeFindings(props: CodeFindingsProps) {
  const { codeReview } = useBackend();
  if (!codeReview || props.files.length === 0) return null;
  return <Findings codeReview={codeReview} {...props} />;
}

const RULES: Record<CodeScanRule, { readonly label: string; color: string }> = {
  network: {
    get label() {
      return t('Network');
    },
    color: 'orange',
  },
  browser: {
    get label() {
      return t('Browser');
    },
    color: 'orange',
  },
  'dynamic-code': {
    get label() {
      return t('Dynamic code');
    },
    color: 'red',
  },
  system: {
    get label() {
      return t('System');
    },
    color: 'red',
  },
  'unlisted-import': {
    get label() {
      return t('Unlisted import');
    },
    color: 'yellow',
  },
  unreadable: {
    get label() {
      return t('Not checked');
    },
    color: 'gray',
  },
};

const SEVERITIES: Record<CodeReviewConcern['severity'], string> = {
  high: 'red',
  medium: 'orange',
  low: 'yellow',
};

type Review =
  | { step: 'idle' }
  | { step: 'reviewing' }
  | { step: 'reviewed'; review: CodeReviewResult }
  | { step: 'failed'; message: string };

function Findings({
  codeReview,
  name,
  description,
  files,
  modules,
  update,
  words = files.some(({ path }) => isWidgetCode(path)) ? FILES : BRICKS,
}: CodeFindingsProps & { codeReview: CodeReview }) {
  // ** global state ** //
  const { assistantKey } = useBackend();
  const sent = files.map(({ path, text }) => ({ path, text }));
  const scan = useQuery({
    queryKey: ['code-scan', sent, modules ?? []],
    queryFn: async ({ signal }) => {
      try {
        return await codeReview.scan(sent, modules, signal);
      } catch (error) {
        throw new Error(await rejectionMessage(error), { cause: error });
      }
    },
    staleTime: Infinity,
    retry: false,
  });
  // The edition's key form keeps the status under this key too
  const { data: key } = useQuery({
    queryKey: ['assistant-key'],
    queryFn: () => assistantKey!.status(),
    enabled: assistantKey !== undefined,
    staleTime: Infinity,
  });
  const vendor = key ? AI_VENDOR_NAMES[key.vendor] : t('The AI vendor');

  // ** local state ** //
  const [review, setReview] = useState<Review>({ step: 'idle' });
  // Each review starts a flow, and stopping ends it: an answer for an earlier flow is dropped
  const flow = useRef(0);
  const running = useRef<AbortController | undefined>(undefined);

  // ** handlers ** //
  const stop = () => {
    flow.current++;
    running.current?.abort(
      new DOMException('The review was stopped', 'AbortError')
    );
    running.current = undefined;
  };
  // Closing the dialog stops the review
  useEffect(() => {
    const reviews = running;
    return () =>
      reviews.current?.abort(
        new DOMException('The review was stopped', 'AbortError')
      );
  }, []);

  const ask = async (findings: CodeScan) => {
    stop();
    const current = flow.current;
    const controller = new AbortController();
    running.current = controller;
    setReview({ step: 'reviewing' });
    try {
      const answer = await codeReview.review(
        {
          title: name,
          description,
          files: sent,
          findings,
          ...(update && { update }),
        },
        controller.signal
      );
      if (flow.current === current) {
        setReview({ step: 'reviewed', review: answer });
      }
    } catch (error) {
      if (flow.current === current) {
        setReview({ step: 'failed', message: await rejectionMessage(error) });
      }
    } finally {
      if (running.current === controller) running.current = undefined;
    }
  };

  const label = (path: string) =>
    files.find((file) => file.path === path)?.label ?? path;

  return (
    <Stack gap="xs">
      <Stack gap={4} data-testid="code-findings">
        <Title order={6}>{t('Code check')}</Title>
        {scan.isPending ? (
          <Group gap="sm">
            <Loader size="sm" />
            <Text size="sm">{t('Checking its code…')}</Text>
          </Group>
        ) : scan.isError ? (
          <Text size="sm" c="red">
            {t("Couldn't check the code: {error}", {
              error: scan.error.message,
            })}
          </Text>
        ) : (
          <ScanFindings scan={scan.data} label={label} file={words.file} />
        )}
        <Text size="xs" c="dimmed">
          {t(
            "The check reads the code without running it. A flag isn't always harmful, and it can miss what is, so a clean check doesn't make the code safe."
          )}
        </Text>
      </Stack>
      {key && !key.set && (
        <Text size="sm" c="dimmed" data-testid="code-review-offer">
          {t(
            'Link an AI key for the assistant to have {vendor} review this code too.',
            { vendor }
          )}
        </Text>
      )}
      {key?.set && scan.isSuccess && review.step === 'idle' && (
        <Stack gap={4} data-testid="code-review-offer">
          <Text size="sm">
            {t(
              "{vendor} can review this code too. Asking it sends {vendor} the code of these {file, select, brick {Logic Bricks} other {files}}, {described, select, package {its description} other {the dagboards' descriptions}}{update, select, yes {, the update's changes and commit messages} other {}} and the findings above, with your AI key.",
              { vendor, ...words, update: update ? 'yes' : 'no' }
            )}
          </Text>
          <Group>
            <Button
              size="xs"
              variant="default"
              onClick={() => void ask(scan.data)}
            >
              {t('Ask {vendor} to review it', { vendor })}
            </Button>
          </Group>
        </Stack>
      )}
      {review.step === 'reviewing' && (
        <Group gap="sm">
          <Loader size="sm" />
          <Text size="sm">
            {t('{vendor} is reviewing the code…', { vendor })}
          </Text>
          <Button
            size="xs"
            variant="default"
            onClick={() => {
              stop();
              setReview({ step: 'idle' });
            }}
          >
            {t('Stop review')}
          </Button>
        </Group>
      )}
      {review.step === 'failed' && scan.isSuccess && (
        <Alert color="red" title={t('Review failed')}>
          <Stack gap="xs">
            <Text size="sm">{review.message}</Text>
            <Group>
              <Button
                size="xs"
                variant="default"
                onClick={() => void ask(scan.data)}
              >
                {t('Try again')}
              </Button>
            </Group>
          </Stack>
        </Alert>
      )}
      {review.step === 'reviewed' && (
        <ReviewAnswer review={review.review} vendor={vendor} label={label} />
      )}
    </Stack>
  );
}

function ScanFindings({
  scan,
  label,
  file: noun,
}: {
  scan: CodeScan;
  label: (path: string) => string;
  file: FindingsWords['file'];
}) {
  const flagged = scan.files.filter(({ findings }) => findings.length > 0);
  const count = flagged.reduce((sum, { findings }) => sum + findings.length, 0);
  return (
    <>
      <Text size="sm">
        {count === 0
          ? t(
              'It found nothing to flag in its {file, select, brick {Logic Bricks} other {files}}.',
              { file: noun }
            )
          : noun === 'brick'
            ? t(
                'It flagged {count, plural, one {# thing} other {# things}} in {flagged} of its {total, plural, one {# Logic Brick} other {# Logic Bricks}}.',
                { count, flagged: flagged.length, total: scan.files.length }
              )
            : t(
                'It flagged {count, plural, one {# thing} other {# things}} in {flagged} of its {total, plural, one {# file} other {# files}}.',
                { count, flagged: flagged.length, total: scan.files.length }
              )}
        {scan.hosts.length > 0 &&
          ` ${t('Their code names {count, plural, one {the host} other {the hosts}} {hosts}.', { count: scan.hosts.length, hosts: formatList(scan.hosts) })}`}
      </Text>
      {flagged.map(({ file, findings }) => (
        <Stack gap={2} key={file} data-testid="code-findings-file">
          <Text size="xs" c="dimmed" ff="monospace">
            {label(file)}
          </Text>
          {findings.map(({ rule, line, message }, i) => (
            <Group key={i} gap="xs" wrap="nowrap" align="baseline">
              <Badge
                size="xs"
                variant="light"
                color={RULES[rule].color}
                style={{ flex: '0 0 auto' }}
              >
                {RULES[rule].label}
              </Badge>
              <Text size="sm" data-testid="code-finding">
                {line !== null && `${t('Line {line}:', { line })} `}
                {message}
              </Text>
            </Group>
          ))}
        </Stack>
      ))}
    </>
  );
}

function ReviewAnswer({
  review,
  vendor,
  label,
}: {
  review: CodeReviewResult;
  vendor: string;
  label: (path: string) => string;
}) {
  return (
    <Stack gap={4} data-testid="code-review">
      <Title order={6}>{t("{vendor}'s review", { vendor })}</Title>
      <Text size="xs" c="dimmed">
        {t(
          "This is {vendor}'s opinion, from an AI model that read the code. It can be wrong, and it doesn't make the code safe.",
          { vendor }
        )}
      </Text>
      <Text size="sm">{review.summary}</Text>
      {review.concerns.length === 0 ? (
        <Text size="sm">{t('It raised no concerns.')}</Text>
      ) : (
        review.concerns.map(({ severity, file, line, concern }, i) => (
          <Group key={i} gap="xs" wrap="nowrap" align="baseline">
            <Badge
              size="xs"
              variant="light"
              color={SEVERITIES[severity]}
              style={{ flex: '0 0 auto' }}
            >
              {t('{severity, select, high {high} medium {medium} other {low}}', {
                severity,
              })}
            </Badge>
            <Text size="sm" data-testid="code-review-concern">
              {file !== null && (
                <Text span size="xs" c="dimmed" ff="monospace">
                  {label(file)}
                  {line !== null && `:${line}`}{' '}
                </Text>
              )}
              {concern}
            </Text>
          </Group>
        ))
      )}
      {review.bricks.map(({ file, summary, hosts, mismatches }) => (
        <Stack key={file} gap={2} data-testid="code-review-brick">
          <Text size="xs" c="dimmed" ff="monospace">
            {label(file)}
          </Text>
          <Text size="sm">{summary}</Text>
          {hosts.map(({ host, why }) => (
            <Text size="sm" key={host}>
              {t('It contacts {host}: {why}', { host, why })}
            </Text>
          ))}
          {mismatches.map((mismatch, i) => (
            <Text size="sm" c="orange" key={i}>
              {t('Not as described: {mismatch}', { mismatch })}
            </Text>
          ))}
        </Stack>
      ))}
      {review.commits !== null && (
        <Text size="sm">
          <Text span fw={500}>
            {t('The commit messages:')}{' '}
          </Text>
          {review.commits}
        </Text>
      )}
    </Stack>
  );
}
