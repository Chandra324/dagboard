import { t } from '@microquant/model/core/i18n/locale';
import { useState, type KeyboardEvent } from 'react';
import { VisuallyHidden } from '@mantine/core';
import { Spotlight } from '@mantine/spotlight';
import CustomIcon from '@microquant/ui-kit/core/custom/CustomIcon.tsx';

/**
 * The spotlight's search box, and the result that ↑/↓ select, as a screen reader hears it: the
 * focus stays in the search box while ↑/↓ move through the results, which Mantine marks only with
 * data-selected, so a screen reader hears the selected one from a live region under it.
 */
export const SearchBox = () => {
  const [selectedSaid, setSelectedSaid] = useState('');
  return (
    <>
      <Spotlight.Search
        aria-label={t('Search dagboards and bricks')}
        placeholder={t('Search...')}
        leftSection={<CustomIcon icon="tabler:search" />}
        onKeyDown={(event) => sayTheSelected(event, setSelectedSaid)}
      />
      <VisuallyHidden role="status" aria-live="polite" aria-atomic>
        {selectedSaid}
      </VisuallyHidden>
    </>
  );
};

/**
 * After ↑ or ↓ in the search box, once Spotlight has moved its selection, says the selected
 * result: its first line, its name, and where it is among the results.
 */
function sayTheSelected(
  event: KeyboardEvent<HTMLInputElement>,
  say: (text: string) => void
) {
  if (event.nativeEvent.isComposing) return;
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
  const dialog = event.currentTarget.closest('[role="dialog"]');
  // Spotlight moves it in its own handler, after this one
  queueMicrotask(() => {
    const actions = [
      ...(dialog?.querySelectorAll<HTMLElement>('[data-action]') ?? []),
    ];
    const selected = actions.find((action) =>
      action.hasAttribute('data-selected')
    );
    if (!selected) return;
    const name = (
      selected.querySelector('p')?.textContent ??
      selected.textContent ??
      ''
    ).trim();
    say(
      t('{name}, {position} of {count}', {
        name,
        position: actions.indexOf(selected) + 1,
        count: actions.length,
      })
    );
  });
}
