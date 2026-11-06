import type { MantineSize } from '@mantine/core';

export interface CustomLayoutComponentProps {
  clamped?: boolean;
  clampOffset?: number | ClampOffsetObject;
}

export interface ClampOffsetObject {
  spacing?: number;
  p?: number;
  px?: number;
  py?: number;
  pb?: number;
  pt?: number;
  pl?: number;
  pr?: number;
  w?: number;
  h?: number;
  m?: number;
  mx?: number;
  my?: number;
  mb?: number;
  mt?: number;
  ml?: number;
  mr?: number;
}

export interface CustomSpacing {
  spacing?: MantineSize;
}

export interface CustomPaddings {
  p?: MantineSize;
  px?: MantineSize;
  py?: MantineSize;
  pb?: MantineSize;
  pt?: MantineSize;
  pl?: MantineSize;
  pr?: MantineSize;
}
