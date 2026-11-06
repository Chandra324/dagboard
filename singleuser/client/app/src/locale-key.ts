// Where the app keeps the chosen language, formats and time zone (locale.ts). It imports nothing, so
// that the build's plugin for index.html's inline script can read it (vite/prerender-home.ts).

/** Where the choice is kept, as JSON. */
export const LOCALE_KEY = 'dagboard-locale';
