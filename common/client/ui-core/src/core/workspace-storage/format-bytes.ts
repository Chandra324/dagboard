// Sizes in bytes as the app writes them, in a module of its own, so a page that shows one, such as
// Settings → Account's storage, doesn't load the Storage section with it into the first load.
// A File input shows them too, so they live in the ui-kit.
export { formatBytes } from '@microquant/ui-kit/core/utils/format-bytes.ts';
