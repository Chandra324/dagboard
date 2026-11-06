import { memo, useLayoutEffect, useState } from 'react';
import { useComputedColorScheme, type DefaultMantineColor } from '@mantine/core';
import { BrandLoader } from '@microquant/ui-kit/core/common/common-loaders/BrandLoader.tsx';
import { removeSplash, splashPhase } from '@microquant/ui-kit/core/common/common-loaders/brand-loader.ts';
import { CommonLoader } from '@microquant/ui-kit/core/common/common-loaders/CommonLoader.tsx';

import { RendererLogger } from '../../logging/utils/logger.ts';
import { useAppearanceStore } from '../../appearance/AppearanceProvider.tsx';
import { useShellSlotsIfAny } from '../../layouts/main-layout/ShellSlots.tsx';

/**
 * The page's pending screen: the edition's branded loader, or the bars without one. While the page's
 * splash still shows, the first one takes it over before it paints, at once and where its loop is,
 * so there's no blank frame and no second loader.
 */
export const CommonLoadingScreen = memo(() => {
  RendererLogger().info('CommonLoadingScreen');
  // The scheme the page shows: a page's or an AI client's forced theme, else the user's
  const colorScheme = useComputedColorScheme('light', { getInitialValueInEffect: false });
  const mergedVals = useAppearanceStore((s) => s.state);
  const { primaryColor, darkBgColor, whiteColor } = mergedVals;
  const { loaderMark } = useShellSlotsIfAny();
  const [splash] = useState(() => (loaderMark ? splashPhase() : undefined));
  useLayoutEffect(() => {
    if (loaderMark) {
      removeSplash();
    }
  }, [loaderMark]);

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        backgroundColor: colorScheme === 'dark' ? (darkBgColor as string) : (whiteColor as string),
      }}
    >
      {loaderMark ? (
        <BrandLoader mark={loaderMark} immediate={splash !== undefined} phase={splash} />
      ) : (
        <CommonLoader size="100px" color={primaryColor as DefaultMantineColor} />
      )}
    </div>
  );
});
CommonLoadingScreen.displayName = 'CommonLoadingScreen';
