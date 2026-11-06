// A conversion's report, as both its reviews show it: the repo it read, the summary, what each step
// of the code became, the checks against the saved outputs, and the packages it does without.
import { Alert, Anchor, Badge, Group, Stack, Text } from '@mantine/core';
import type {
  CodeImportCheck,
  CodeImportReport,
  CodeImportSource,
  CodeImportStep,
} from '@microquant/api-core';
import { displayText } from '@microquant/contracts/names';
import { formatList, t } from '@microquant/model/core/i18n/locale';

import { Section } from '../bundles/PreviewParts.tsx';
import { sourceLine, sourceUrl } from './conversion.ts';

/** The report's parts, in the order the reviews show them. */
export function ConversionReport({
  report,
  source,
  sheet,
  lacking,
}: {
  report: CodeImportReport;
  source?: CodeImportSource;
  /** Whether the code was a workbook or a CSV file, whose parts and values the report names. */
  sheet: boolean;
  /** What lacks the packages the code imports: the browser, which can't install them, or every runtime. */
  lacking: 'browser' | 'runtime';
}) {
  return (
    <>
      <Source source={source} />
      <Text size="sm" data-testid="code-import-summary">
        {report.summary}
      </Text>
      <StepMap map={report.map} sheet={sheet} />
      <Checks checks={report.checks} sheet={sheet} />
      <MissingPackages packages={report.missingPackages} why={lacking} />
    </>
  );
}

/** The packages the code imports that the dagboard does without, and why. */
function MissingPackages({
  packages,
  why,
}: {
  packages: string[];
  why: 'browser' | 'runtime';
}) {
  if (packages.length === 0) return null;
  return (
    <Alert
      color="yellow"
      title={
        why === 'browser'
          ? t("Packages this app doesn't have")
          : t('Packages no runtime has')
      }
      data-testid="code-import-packages"
    >
      {t(
        "The code imports {packages}, which {why, select, browser {the browser can't install} other {no runtime environment has}}, so the Logic Bricks do without them or leave out what needs them.",
        { packages: formatList(packages), why }
      )}
    </Alert>
  );
}

/** The repo and the commit a repo's conversion read, with a link to its tree there. */
function Source({ source }: { source?: CodeImportSource }) {
  if (!source) return null;
  return (
    <Text size="sm" data-testid="code-import-source">
      {sourceLine(source)}{' '}
      <Anchor
        href={sourceUrl(source)}
        target="_blank"
        rel="noreferrer"
        size="sm"
      >
        {t('Open it on GitHub')}
      </Anchor>
    </Text>
  );
}

/** Each step of the code, or part of the workbook or the CSV file, and what it became. */
function StepMap({ map, sheet }: { map: CodeImportStep[]; sheet: boolean }) {
  return (
    <Section
      title={sheet ? t('What each part became') : t('What each step became')}
      empty={sheet ? t('No parts') : t('No steps')}
    >
      {map.map(({ file, step, bricks, widgets, note }, i) => (
        <Stack key={i} gap={2} data-testid="code-import-step">
          <Text size="sm">
            <Text span fw={500}>
              {step}
            </Text>{' '}
            {t('in {file}: {became}', {
              file,
              became: became(bricks, widgets),
            })}
          </Text>
          {note && (
            <Text size="xs" c="dimmed">
              {note}
            </Text>
          )}
        </Stack>
      ))}
    </Section>
  );
}

const STATUS_BADGES: Record<
  CodeImportCheck['status'],
  { readonly label: string; color: string }
> = {
  matched: {
    get label() {
      return t('matched');
    },
    color: 'green',
  },
  differed: {
    get label() {
      return t('differed');
    },
    color: 'red',
  },
  unchecked: {
    get label() {
      return t('not checked');
    },
    color: 'gray',
  },
};

/** The saved outputs, or a workbook's saved values, which a CSV file has none of, compared with the dagboard's. */
function Checks({
  checks,
  sheet,
}: {
  checks: CodeImportCheck[];
  sheet: boolean;
}) {
  return (
    <Section
      title={
        sheet
          ? t('Checks against the saved values')
          : t('Checks against the saved outputs')
      }
      empty={
        sheet
          ? t('There were no saved values to check')
          : t('There were no saved outputs to check')
      }
    >
      {checks.map((check, i) => {
        const { label, color } = STATUS_BADGES[check.status];
        return (
          <Group
            key={i}
            gap="xs"
            wrap="nowrap"
            align="flex-start"
            data-testid="code-import-check"
          >
            <Badge size="sm" variant="light" color={color}>
              {label}
            </Badge>
            <Text size="sm">{checkText(check, sheet)}</Text>
          </Group>
        );
      })}
    </Section>
  );
}

/** What a step became: its Logic Bricks and how many Input or Viz Bricks, or that it was left out. */
function became(bricks: string[], widgets: string[]): string {
  const parts = [
    ...(bricks.length > 0
      ? [formatList(bricks.map((id) => displayText(id)))]
      : []),
    ...(widgets.length > 0
      ? [
          t(
            '{count, plural, one {# Input or Viz Brick} other {# Input or Viz Bricks}}',
            { count: widgets.length }
          ),
        ]
      : []),
  ];
  return parts.length > 0 ? formatList(parts) : t('left out');
}

// A workbook's check is of one output, its step
function checkText(
  { step, output, status, expected, actual, note }: CodeImportCheck,
  sheet: boolean
): string {
  const what = sheet
    ? step
    : t('{step}, output {output}', { step, output: output + 1 });
  const values =
    status === 'differed' && expected !== null && actual !== null
      ? t(
          '{what}: the {saver, select, workbook {workbook} other {notebook}} saved {expected}, and the dagboard gives {actual}',
          {
            what,
            saver: sheet ? 'workbook' : 'notebook',
            expected,
            actual,
          }
        )
      : what;
  return note ? `${values}. ${note}` : values;
}
