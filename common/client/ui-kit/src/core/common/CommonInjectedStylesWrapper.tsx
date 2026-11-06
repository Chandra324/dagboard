import type { CSSProperties, ReactNode } from 'react';
import styled from '@emotion/styled';
import { Box, type BoxProps } from '@mantine/core';

type StyledBoxProps = BoxProps & {
  cssString: string;
  id: string;
  children: ReactNode;
};

// We need 100% height and width when using this in WidgetComponent (which is the only place its currently used) because
// without it, the widgets don't scale when resized.
const StyledBox = styled(Box, {
  shouldForwardProp: (prop) => prop !== 'cssString',
})<StyledBoxProps>`
  ${(props) => props.cssString}
`;

export const CommonInjectedStylesWrapper = ({
  cssString,
  children,
  style,
}: {
  cssString: string;
  children: ReactNode;
  style?: CSSProperties;
}) => {
  return (
    <StyledBox cssString={cssString} style={style} id="styled-box">
      {children}
    </StyledBox>
  );
};
