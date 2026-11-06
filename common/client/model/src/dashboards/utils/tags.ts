// A dagboard's tags as typed may carry spaces around them, and a dagboard saved before the Tags
// field trimmed them keeps them, so "finance" and "finance " would be two tags. Letter
// case stays as typed: "Finance" and "finance" are two tags.

/** `tags` trimmed, without the blank ones, and each once, in the order first seen. */
export function tidyTags(tags: readonly string[]): string[] {
  return [...new Set(tags.map((tag) => tag.trim()).filter((tag) => tag !== ''))];
}
