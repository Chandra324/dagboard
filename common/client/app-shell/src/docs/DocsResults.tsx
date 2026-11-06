// The docs' results in Search, as ui-core's SpotlightResults slot: the pages and headings of
// the edition's docs (its `docs` slot) that match what the user types, after the dagboards
// and bricks. Their headings load once the user types, so the home loads none of them.
import { Suspense } from 'react';
import { lazyPart } from '@microquant/ui-core/core/common/lazy-part.tsx';
import { useShellSlots } from '@microquant/ui-core/core/layouts/main-layout/ShellSlots.tsx';

const DocsSearch = lazyPart(() => import('./DocsSearch.tsx'));

export function DocsResults({ query }: { query: string }) {
  const { docs } = useShellSlots();
  if (docs === undefined || query.trim() === '') return null;
  return (
    <Suspense fallback={null}>
      <DocsSearch docs={docs} query={query} />
    </Suspense>
  );
}
