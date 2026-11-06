export type Size = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | 'report';

const SIZES_LOW_TO_HIGH: Size[] = [
  'xs',
  'sm',
  'md',
  'lg',
  'xl',
  'report',
];
export const SCREEN_SIZES: Record<
  Size,
  { width: number; col: number; maxWidth?: number }
> = {
  xs: { width: 480, col: 1, maxWidth: 767 },
  sm: { width: 768, col: 6, maxWidth: 995 },
  md: { width: 996, col: 8, maxWidth: 1199 },
  lg: { width: 1200, col: 12, maxWidth: 1799 },
  xl: { width: 1800, col: 16, maxWidth: undefined },
  report: { width: 1201, col: 16 },
};

export function getSize(width: number): Size {
  return (
    SIZES_LOW_TO_HIGH.find((size) => width <= SCREEN_SIZES[size]!.width) || 'xl'
  );
}

export function getColumnCount(gridWidth: number, forcedSize?: Size): number {
  return SCREEN_SIZES[forcedSize || getSize(gridWidth)]!.col;
}
