import { Box } from '@mantine/core';
import type { CSSProperties } from 'react';

/** A ring round `rect`, `gap` outside it, which shows what to use: the anchor or the option */
export function Ring({
  of,
  rect,
  gap,
  zIndex,
}: {
  of: 'anchor' | 'option';
  rect: DOMRect;
  gap: number;
  zIndex: CSSProperties['zIndex'];
}) {
  return (
    <Box
      aria-hidden
      data-first-app-ring={of}
      style={{
        position: 'fixed',
        top: rect.top - gap,
        left: rect.left - gap,
        width: rect.width + 2 * gap,
        height: rect.height + 2 * gap,
        border: '2px solid var(--mantine-primary-color-filled)',
        borderRadius: 'var(--mantine-radius-md)',
        pointerEvents: 'none',
        zIndex,
      }}
    />
  );
}
