import type { ReactNode } from 'react';
import {
  Tooltip,
  type TooltipFloatingProps,
  type TooltipProps,
} from '@mantine/core';

interface Props extends Omit<TooltipProps, 'label'> {
  label?: ReactNode;
}

export default function CustomTooltip({ label, children, ...props }: Props) {
  return label == undefined ? (
    <>{children}</>
  ) : (
    <Tooltip label={label} {...props}>
      {children}
    </Tooltip>
  );
}

interface FloatingProps extends Omit<TooltipFloatingProps, 'label'> {
  label?: ReactNode;
}

export function CustomFloatingTooltip({
  label,
  children,
  ...props
}: FloatingProps) {
  return label == undefined ? (
    <>{children}</>
  ) : (
    <Tooltip.Floating label={label} {...props}>
      {children}
    </Tooltip.Floating>
  );
}
