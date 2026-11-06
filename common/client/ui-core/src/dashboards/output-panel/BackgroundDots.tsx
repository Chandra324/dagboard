import {
  forwardRef,
  memo,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { useComputedColorScheme, useMantineTheme } from '@mantine/core';

import {
  getColumnCount,
  SCREEN_SIZES,
  type Size,
} from '../gridstack/gridsize-util.ts';

/** The fill between the dots, which what's drawn over them takes so that no dot crosses it */
export function useDotsFill() {
  const theme = useMantineTheme();
  const colorScheme = useComputedColorScheme();
  return colorScheme == 'dark' ? theme.colors.dark[6] : 'white';
}

const BackgroundDots = memo(({ forcedSize }: { forcedSize?: Size }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [dim, setDim] = useState({ width: 0, height: 0 });
  const { width } = dim;
  const colCount = forcedSize
    ? SCREEN_SIZES[forcedSize]!.col
    : getColumnCount(width);

  useEffect(() => {
    setDim({
      width: ref.current?.clientWidth || 0,
      height: ref.current?.clientHeight || 0,
    });
    const handleResize = () => {
      setDim({
        width: ref.current?.clientWidth || 0,
        height: ref.current?.clientHeight || 0,
      });
    };
    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  return <BackgroundDotsInner ref={ref} colCount={colCount} />;
});
BackgroundDots.displayName = 'Dots';

const BackgroundDotsInner = memo(
  forwardRef<HTMLDivElement, { colCount: number }>(({ colCount }, ref) => {
    const theme = useMantineTheme();
    const colorScheme = useComputedColorScheme();

    // A round dot at each crossing of the gaps between the widgets, which a drag or a
    // resize turns blue (react-gridstack.css)
    const dot =
      colorScheme == 'dark' ? theme.colors.dark[3] : theme.colors.gray[4];
    const widgetMarginX = 5;
    const widgetMarginX2 = 2 * widgetMarginX;
    const widgetMarginY = 5;
    const cellHeight = 94;

    return (
      <div
        ref={ref}
        className="grid-dots"
        style={
          {
            '--grid-dot-color': dot,
            width: `calc(100% + ${widgetMarginX2}px)`,
            height: '100%',
            position: 'absolute',
            backgroundImage: `radial-gradient(circle at ${widgetMarginX}px ${widgetMarginY}px, var(--grid-dot-color) 2px, transparent 2.5px)`,
            backgroundSize: `calc((100% - ${widgetMarginX2}px) / ${colCount}) ${cellHeight}px`,
            left: `-${widgetMarginX}px`,
            top: `-${widgetMarginY}px`,
          } as CSSProperties
        }
      ></div>
    );
  })
);
BackgroundDotsInner.displayName = 'BackgroundDotsInner';

export default BackgroundDots;
