// What the site's build plugins share to write HTML.

/** The text, with HTML's special characters as entities, for an element's text or an attribute's value. */
export const escape = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
