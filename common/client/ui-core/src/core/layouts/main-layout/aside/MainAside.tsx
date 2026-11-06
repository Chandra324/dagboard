import { Suspense } from 'react';

import { lazyPart } from '../../../common/lazy-part.tsx';

import { useDrawerShown } from '../drawers/drawer-store.ts';

const AiAssistantAside = lazyPart(() =>
  import('../../../ai-assistant/AiAssistantAside.tsx').then((m) => ({
    default: m.AiAssistantAside,
  }))
);

/** The right drawer's: the assistant, and only it, while the drawer shows. */
export const MainAside = () => {
  // ** global state ** //
  const shown = useDrawerShown('right');

  return <Suspense fallback={null}>{shown && <AiAssistantAside />}</Suspense>;
};
