// Whether the user put off the review of a sync that stopped for their word. The review is known
// by its place and what it says, so a new one shows, as when the user chooses another place, and
// once the review is gone, as when the user goes back to the browser, the next one shows too.
import { useState } from 'react';
import type { WorkspaceFolder } from '@microquant/api-core';

export interface HiddenReview {
  /** Whether the folder's review is the one the user put off. */
  reviewHidden: boolean;
  /** Puts the folder's review off, or shows it again. */
  setReviewHidden: (hidden: boolean) => void;
}

export function useHiddenReview(
  folder: WorkspaceFolder | undefined
): HiddenReview {
  const [hiddenReview, setHiddenReview] = useState<string>();
  const reviewKey = folder?.review && JSON.stringify([folder.name, folder.review]);
  if (hiddenReview !== undefined && reviewKey === undefined) {
    setHiddenReview(undefined);
  }
  const reviewHidden = reviewKey !== undefined && hiddenReview === reviewKey;
  const setReviewHidden = (hidden: boolean) =>
    setHiddenReview(hidden ? reviewKey : undefined);
  return { reviewHidden, setReviewHidden };
}
