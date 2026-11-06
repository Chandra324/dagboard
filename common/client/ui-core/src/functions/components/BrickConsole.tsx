import { t } from '@microquant/model/core/i18n/locale';
import { useCallback, useMemo, useState } from 'react';
import { Code, Stack, Text } from '@mantine/core';
import type { LogEntryJson } from '@microquant/contracts/shared/faasd';
import { CommonLoadingBar } from '@microquant/ui-kit/core/common/common-loaders/CommonLoadingBar.tsx';

/** A line of the brick page's console: what the page says, or what the brick's run printed. */
export interface ConsoleLog {
  msg: string;
  type: 'stdout' | 'stderr' | 'warn' | 'info';
  /** Where in the code an error was raised, which a click on the line goes to */
  line?: number;
  col?: number;
}

/**
 * The most lines the console keeps. A brick that prints a line per row can print hundreds of
 * thousands, and drawing each is what freezes the page; the newest lines are what tells how a run
 * ended, so the oldest go, as a dagboard's logs keep their newest too.
 */
export const MAX_CONSOLE_LINES = 5000;

/** The console's newest lines, and how many older ones it left out. */
export interface ConsoleLines {
  lines: ConsoleLog[];
  leftOut: number;
}

/** `kept` with `added` at its end, keeping the newest MAX_CONSOLE_LINES lines. */
export function withAdded(
  kept: ConsoleLines,
  added: readonly ConsoleLog[]
): ConsoleLines {
  // concat, not a spread into a call, whose arguments an engine caps at about 100,000
  const lines = kept.lines.concat(added);
  const over = Math.max(0, lines.length - MAX_CONSOLE_LINES);
  return over === 0
    ? { lines, leftOut: kept.leftOut }
    : { lines: lines.slice(over), leftOut: kept.leftOut + over };
}

const EMPTY: ConsoleLines = { lines: [], leftOut: 0 };

/**
 * The console's lines, with `log` to add lines at its end, one by one or as arrays, and `clear` to
 * empty it. Past MAX_CONSOLE_LINES, a first line says how many earlier ones it left out.
 */
export function useConsoleLogs() {
  const [kept, setKept] = useState<ConsoleLines>(EMPTY);
  const log = useCallback((...added: (ConsoleLog | readonly ConsoleLog[])[]) => {
    const lines = added.flat();
    if (lines.length > 0) setKept((old) => withAdded(old, lines));
  }, []);
  const clear = useCallback(() => setKept(EMPTY), []);
  const logs = useMemo(
    () =>
      kept.leftOut === 0
        ? kept.lines
        : [
            {
              msg: `${t('{count, plural, one {# earlier line left out} other {# earlier lines left out}}', { count: kept.leftOut })}\n`,
              type: 'info' as const,
            },
            ...kept.lines,
          ],
    [kept]
  );
  return { logs, log, clear };
}

/** The lines a run printed, each as stdout or stderr, leaving out those without a message or a type. */
export function runLogs(entries: LogEntryJson[]): ConsoleLog[] {
  return entries.flatMap(({ message, type }) =>
    message != undefined && type != undefined
      ? [
          {
            msg: `${message}\n`,
            type: type === 'STDOUT' ? ('stdout' as const) : ('stderr' as const),
          },
        ]
      : []
  );
}

// stdout keeps the text's own color
const LOG_COLORS: Partial<Record<ConsoleLog['type'], string>> = {
  stderr: 'var(--mantine-color-error)',
  info: 'var(--mantine-color-gray-6)',
  warn: 'var(--mantine-color-orange-filled)',
};

/**
 * The console's lines, under a loading bar while the brick runs. A line that names a place in the
 * code goes there on a click.
 */
export function BrickConsole({
  logs,
  isRunning,
  onGoTo,
}: {
  logs: ConsoleLog[];
  isRunning: boolean;
  onGoTo: (line: number, column: number) => void;
}) {
  return (
    <Stack h="100%" w="100%">
      <CommonLoadingBar
        isLoading={isRunning}
        position="fixed"
        location="top"
        size="xs"
      />

      <Code block bg="transparent" style={{ overflow: 'visible' }}>
        {logs.map(({ msg, type, line, col }, i) => {
          const color = LOG_COLORS[type];
          return line != undefined ? (
            <Text
              key={i}
              span
              fz="xs"
              style={{ color, cursor: 'pointer' }}
              onClick={() => onGoTo(line, col || 1)}
              sx={{ '&:hover': { textDecoration: 'underline' } }}
            >
              {msg}
            </Text>
          ) : (
            <Text key={i} span fz="xs" style={{ color }}>
              {msg}
            </Text>
          );
        })}
      </Code>
    </Stack>
  );
}
