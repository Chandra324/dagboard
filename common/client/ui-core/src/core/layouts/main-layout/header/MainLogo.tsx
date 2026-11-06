import { Image, useComputedColorScheme, type ImageProps } from '@mantine/core';
import type { Any } from '@microquant/model/dashboards/types/LatestWidgetConfig';

import { useDefaultAppearance } from '../../../appearance/AppearanceProvider.tsx';
import { useAppearance } from '../../../appearance/hooks/useAppearance.ts';

export default function MainLogo({
  h,
  w,
}: {
  h?: ImageProps['h'];
  w?: ImageProps['w'];
}) {
  const { logo, name } = useAppearance('branding');
  const { branding } = useDefaultAppearance();
  const colorScheme = useComputedColorScheme();
  const defaultLogo = branding.logo[colorScheme];

  const logoSetting = logo as { light?: Any; dark?: Any } | undefined;
  const currentLogo: Any | undefined = logoSetting
    ? logoSetting[colorScheme]
      ? logoSetting[colorScheme]
      : undefined
    : undefined;
  const logoSrc =
    currentLogo === undefined
      ? defaultLogo
      : `data:${currentLogo.typeRef};base64,${currentLogo.value}`;
  // The logo is sized by its height, the header's when none is given, and its width comes from its
  // proportions unless one is given; it doesn't flex, so it keeps that width. WebKit takes
  // min-width: fit-content for the image's natural width, which spilled a logo drawn smaller than
  // that out of its link, and out of studio's header.
  return (
    <Image
      src={logoSrc}
      alt={(name as string) || branding.name}
      h={
        h ||
        'calc(var(--app-shell-header-height, 0rem) - (var(--mantine-spacing-xs) * 2))'
      }
      w={w ?? 'auto'}
      style={{ flex: 'none' }}
    />
  );
}
