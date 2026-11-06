import { t } from '@microquant/model/core/i18n/locale';
import { Box, Skeleton } from '@mantine/core';

/**
 * Edit mode's placeholder, over the dagboard while the toolbar's Edit waits for its frame:
 * the editable canvas's outline, dashed, with its columns, and the + at its bottom right.
 */
export default function EditSkeleton() {
  return (
    <Box
      pos="absolute"
      inset={0}
      role="status"
      aria-busy
      aria-label={t('Opening edit mode')}
      data-tour="dagboard-edit-skeleton"
      className="display-none-during-browser-print"
      style={{
        zIndex: 200,
        pointerEvents: 'none',
        backgroundColor:
          'color-mix(in srgb, var(--mantine-color-body) 55%, transparent)',
      }}
    >
      <Box
        pos="absolute"
        inset="var(--mantine-spacing-xs)"
        style={{
          border: '1.5px dashed var(--mantine-color-default-border)',
          borderRadius: 'var(--mantine-radius-md)',
          // Twelve columns, as the grid has on a wide screen
          backgroundImage:
            'linear-gradient(90deg, var(--mantine-color-default-border) 1px, transparent 1px)',
          backgroundSize: 'calc(100% / 12) 100%',
          opacity: 0.8,
        }}
      />
      <Skeleton pos="absolute" right={24} bottom={24} w={44} h={44} circle />
    </Box>
  );
}
