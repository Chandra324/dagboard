import type { CSSProperties } from 'react';
import { useState } from 'react';
import { Center, Image, Text } from '@mantine/core';
import { t } from '@microquant/model/core/i18n/locale';

import type { ImageVizWidgetProps } from './config.ts';

export default function ImageWidget({
  label,
  inputs: { '': anybytes },
  settings: {
    'Image Fit': objectFit,
    'Image Height': height,
    'Image Width': width,
  },
}: ImageVizWidgetProps) {
  const src = anybytes
    ? `data:${anybytes.typeRef};base64,${anybytes.value}`
    : undefined;
  // The source that didn't load, so a new value tries again
  const [failedSrc, setFailedSrc] = useState<string>();

  return (
    <Center w="100%" h="100%">
      {src !== undefined && failedSrc === src ? (
        <Text c="dimmed" size="sm" ta="center">
          {t("Couldn't load the image")}
        </Text>
      ) : (
        <Image
          src={src}
          h={height!}
          w={width!}
          fit={objectFit! as CSSProperties['objectFit']}
          // What a screen reader says for the picture: its label, or a neutral word
          alt={label?.trim() || t('Image')}
          onError={() => setFailedSrc(src)}
          radius="md"
        />
      )}
    </Center>
  );
}
