// What the checks of code from outside the workspace take, as
// @microquant/contracts/code-review declares it. Written out, since studio, which loads api-core,
// doesn't load that entry; backend-worker's tests check that the two agree.

export const CODE_REVIEW_LIMITS = {
  /** The most text `scan` takes, in characters, the files' together. */
  maxScanCharacters: 20 * 1024 * 1024,
  /**
   * The most text `review` sends the vendor, in characters: the files', the description, the
   * findings', and an update's diff and commit messages together.
   */
  maxReviewCharacters: 400_000,
} as const;

/** Whether `scan` reads a file as a widget's code rather than Python: a script or a stylesheet, by its extension. */
export const isWidgetCode = (path: string): boolean => /\.(?:m?js|cjs|css)$/i.test(path);
