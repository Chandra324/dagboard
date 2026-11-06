import { Suspense, type ReactNode } from 'react';
import { Box, Flex } from '@mantine/core';
import type { Source } from '@microquant/contracts/sources';

import { lazyPart } from '../../core/common/lazy-part.tsx';
import { PinnedBrickBanner } from '../../core/sources/PinnedBrickBanner.tsx';
import { ReadOnlySourceBanner } from '../../core/sources/ReadOnlySourceBanner.tsx';
import type { FunctionInfo } from '../utils/fn-utils.ts';

// The banner of a brick changed elsewhere under unsaved edits, which the first load leaves out
const ChangedElsewhereBanner = lazyPart(async () => ({
  default: (await import('./ChangedElsewhereBanner.tsx')).ChangedElsewhereBanner,
}));

/**
 * The brick page, under the banner its brick needs, if any. A read-only source's brick opens
 * read-only: its banner copies its code, to paste by hand, and so does a pinned brick, whose
 * banner names its commit. A brick whose stored code changed elsewhere under unsaved edits says
 * so over its page.
 */
export function WithBrickBanner({
  functionId,
  fnInfo,
  code,
  pinned,
  readOnlySource,
  changedElsewhere,
  onLoadChanged,
  onKeepEdits,
  children,
}: {
  functionId: string;
  fnInfo: FunctionInfo;
  /** The editor's code, which a read-only brick's banner copies */
  code: string;
  pinned: boolean;
  readOnlySource: Source | undefined;
  changedElsewhere: boolean;
  /** Replaces the edits with the stored brick */
  onLoadChanged: () => void;
  /** Keeps the edits, which a save writes over the stored brick */
  onKeepEdits: () => void;
  children: ReactNode;
}) {
  if (pinned) {
    return (
      <UnderBanner banner={<PinnedBrickBanner brick={functionId} code={code} />}>
        {children}
      </UnderBanner>
    );
  }
  if (readOnlySource) {
    return (
      <UnderBanner
        banner={
          <ReadOnlySourceBanner
            source={readOnlySource}
            org={fnInfo.org}
            copied={{ kind: 'brick', name: fnInfo.name, code }}
          />
        }
      >
        {children}
      </UnderBanner>
    );
  }
  if (changedElsewhere) {
    return (
      <UnderBanner
        banner={
          <Suspense>
            <ChangedElsewhereBanner onLoad={onLoadChanged} onKeep={onKeepEdits} />
          </Suspense>
        }
      >
        {children}
      </UnderBanner>
    );
  }
  return children;
}

/** The page under a banner, which takes the height it needs and leaves the page the rest. */
function UnderBanner({
  banner,
  children,
}: {
  banner: ReactNode;
  children: ReactNode;
}) {
  return (
    <Flex direction="column" h="100%">
      {banner}
      <Box flex={1} mih={0}>
        {children}
      </Box>
    </Flex>
  );
}
