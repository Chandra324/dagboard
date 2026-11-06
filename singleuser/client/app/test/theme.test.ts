// The app's theme and its candles: the theme's tinted greys run from the panels'
// to the appearance's ink, through its border, and leave the settings to the appearance; and the
// appearance's charts draw rising candles teal and falling ones amber, which the stock chart reads
// over its green and red.
import { APP_GRAYS, APP_THEME } from '@microquant/app-shell/theme.ts';
import { defaultValuesOf } from '@microquant/ui-core/core/appearance/default-values.ts';
import { appearanceToParsedSection } from '@microquant/ui-core/core/appearance/hooks/converter/appearanceToParsedSection.ts';
import { describe, expect, it } from 'vitest';
import { APP_APPEARANCE } from '../src/appearance.ts';

const { fields } = APP_APPEARANCE;
const values = defaultValuesOf(fields);

describe("the app's theme", () => {
  it("tints the greys from the panels' to the appearance's ink, through its border", () => {
    expect(APP_THEME.colors?.gray).toEqual([...APP_GRAYS]);
    expect(APP_GRAYS).toHaveLength(10);
    expect(APP_GRAYS[9]).toBe(values.blackColor);
    expect(APP_GRAYS[3]).toBe(values.lightBorderColor);
    expect(APP_GRAYS[7]).toBe(values.lightSecondaryTextColor);
  });

  it("leaves the appearance's settings theirs: no colour, font or radius of its own", () => {
    expect(APP_THEME).not.toHaveProperty('primaryColor');
    expect(APP_THEME).not.toHaveProperty('fontFamily');
    expect(APP_THEME).not.toHaveProperty('radius');
    expect(APP_THEME).not.toHaveProperty('defaultRadius');
    expect(APP_THEME.components).not.toHaveProperty('Button');
  });
});

describe("the appearance's candles", () => {
  it('are teal when rising and amber when falling', () => {
    const charts = appearanceToParsedSection(fields, values, 'dashboard-theme') as {
      plotOptions: { candlestick: Record<string, string> };
    };
    expect(charts.plotOptions.candlestick).toEqual({
      upColor: '#1F7A7F',
      upLineColor: '#1F7A7F',
      color: '#D9822B',
      lineColor: '#D9822B',
    });
  });
});
