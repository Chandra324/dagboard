import { Group, Text } from '@mantine/core';

import useFunctionInfo from '../../../functions/hooks/useFunctionInfo.ts';

/**
 * A docstring as it reads: without the blank lines at its ends, and without the indent its lines
 * after the first share, as Python's inspect.cleandoc gives it, so a docstring indented in its
 * function's body reads as one written at the margin.
 */
export function docText(doc: string | undefined): string {
  const lines = (doc ?? '').replace(/\r\n?/g, '\n').split('\n');
  const indents = lines
    .slice(1)
    .filter((line) => line.trim() !== '')
    .map((line) => line.length - line.trimStart().length);
  const indent = indents.length > 0 ? Math.min(...indents) : 0;
  return [lines[0]!.trim(), ...lines.slice(1).map((line) => line.slice(indent).trimEnd())]
    .join('\n')
    .replace(/^\n+|\n+$/g, '');
}

/**
 * A Logic Brick's docstring, under its name in the node editor. It's the function catalogue's,
 * which is the brick's current one: a dagboard doesn't store its bricks' docstrings, so the node
 * has its own only while the brick was just picked. Its line breaks stay, so its paragraphs, its
 * Args and Returns and its lists each read on their own lines.
 */
export function BrickDoc({ functionId, doc }: { functionId: string; doc?: string }) {
  const { data } = useFunctionInfo(functionId);
  const text = docText(data?.metadata?.doc || doc);
  if (text === '') {
    return null;
  }
  return (
    <Group justify="center">
      <Text size="sm" style={{ whiteSpace: 'pre-wrap' }} data-testid="brick-doc">
        {text}
      </Text>
    </Group>
  );
}
