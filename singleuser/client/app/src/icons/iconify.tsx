// What `@iconify/react` resolves to in the app (vite/aliases.ts): Iconify's offline Icon,
// which draws the icons in its storage (store.ts) and has no code that fetches any. ui-kit's
// CustomIcon renders it unchanged.
import { forwardRef, useEffect, useSyncExternalStore } from 'react';
import { Icon as OfflineIcon, type IconProps } from '@iconify/react/offline';
import { FALLBACK_ICON, hasIcon, iconsVersion, isTablerName, loadTabler, subscribe, tablerLoadState } from './store.ts';

export { addCollection, addIcon, InlineIcon } from '@iconify/react/offline';
export type { IconifyIcon, IconifyIconProps, IconifyJSON, IconProps } from '@iconify/react/offline';

/**
 * Iconify's Icon, by name or by icon object. A name the app lacks draws FALLBACK_ICON, except a
 * Tabler name, which loads all of Tabler's icons first and draws nothing until they're in.
 */
export const Icon = forwardRef<SVGSVGElement, Omit<IconProps, 'ref'>>(function Icon(props, forwardedRef) {
  useSyncExternalStore(subscribe, iconsVersion);
  const ref = forwardedRef as IconProps['ref'];
  const { icon } = props;
  const missing = typeof icon === 'string' && !hasIcon(icon);
  const waitForTabler = missing && isTablerName(icon) && (tablerLoadState() === 'not loaded' || tablerLoadState() === 'loading');

  useEffect(() => {
    if (waitForTabler && tablerLoadState() === 'not loaded') loadTabler().catch(() => undefined);
  }, [waitForTabler]);

  // Iconify's Icon is memoized and reads its storage only when its props change, so it's drawn
  // afresh once the icon it waited for is in
  if (waitForTabler) return <OfflineIcon {...props} key="waiting" ref={ref} />;
  if (!missing) return <OfflineIcon {...props} key="drawn" ref={ref} />;
  return <OfflineIcon {...props} icon={FALLBACK_ICON} key="drawn" ref={ref} />;
});
