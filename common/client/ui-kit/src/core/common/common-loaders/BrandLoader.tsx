import { useMemo, type CSSProperties } from 'react';
import { brandLoaderCss, brandLoaderSvg, type BrandMark } from './brand-loader.ts';

interface BrandLoaderProps {
  /** The edition's wordmark and colours. */
  mark: BrandMark;
  /** Shows at once, rather than after APPEAR_DELAY_MS: for a loader that takes over the page's splash. */
  immediate?: boolean;
  /** How far into its loop it starts, in ms: the splash's, when it takes it over. */
  phase?: number;
}

/**
 * The branded loader: the same markup and styles as the page's splash, which brand-loader.ts
 * builds, so the two look the same and one can take over from the other mid-loop.
 */
export function BrandLoader({ mark, immediate = false, phase = 0 }: BrandLoaderProps) {
  const css = useMemo(() => brandLoaderCss(mark), [mark]);
  const svg = useMemo(() => ({ __html: brandLoaderSvg(mark) }), [mark]);
  return (
    <>
      <style>{css}</style>
      <div
        className={immediate ? 'mq-brand-box' : 'mq-brand-box mq-brand-delayed'}
        style={{ '--mq-brand-phase': `${-phase}ms` } as CSSProperties}
        dangerouslySetInnerHTML={svg}
      />
    </>
  );
}
