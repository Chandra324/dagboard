/** What went wrong, from an error or any other value thrown. */
export const messageOf = (err: unknown): string => (err instanceof Error ? err.message : String(err));
