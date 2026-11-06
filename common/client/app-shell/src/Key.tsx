// The tagline's key word, "intelligible", in the Welcome's subtitle and the Pro page's title:
// set apart in the logo's teal, in the scheme's shade that reads on the page (theme.css), and in
// weight 600 unless the line is already bolder. A plain span, so the sentence reads the same.
import type { CSSProperties, ReactNode } from 'react';

export function Key({ children, weight = 600 }: { children: ReactNode; weight?: CSSProperties['fontWeight'] }) {
  return (
    <span className="app-key" style={{ color: 'var(--app-key)', fontWeight: weight }}>
      {children}
    </span>
  );
}
