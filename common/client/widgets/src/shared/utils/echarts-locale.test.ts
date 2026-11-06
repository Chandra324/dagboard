// @vitest-environment jsdom
// ECharts' own text, such as the description it gives a chart with none of its own for screen
// readers, in the chosen language through its locale.
import { PSEUDO_LOCALE } from '@microquant/model/core/i18n/locale';
import { PieChart } from 'echarts/charts';
import { AriaComponent } from 'echarts/components';
import { init, use } from 'echarts/core';
import { SVGRenderer } from 'echarts/renderers';
import { describe, expect, it } from 'vitest';

import { echartsLocale } from './echarts-locale.ts';

use([PieChart, AriaComponent, SVGRenderer]);

/** The description ECharts gives a pie chart of its own in `locale`. */
function pieDescription(locale: string): string {
  const element = document.createElement('div');
  const chart = init(element, null, { renderer: 'svg', width: 200, height: 200, locale });
  chart.setOption({ aria: { enabled: true }, series: [{ type: 'pie', name: 'Anteile', data: [{ name: 'A', value: 1 }] }] });
  const description = element.getAttribute('aria-label') ?? '';
  chart.dispose();
  return description;
}

describe('echartsLocale', () => {
  it("names ECharts' locale for each of the app's languages, and English for the rest", () => {
    expect(['de', 'es', 'fr', 'it', 'pt', 'pt-BR', 'en', PSEUDO_LOCALE, 'ja'].map(echartsLocale)).toEqual([
      'DE', 'ES', 'FR', 'IT', 'PT-br', 'PT-br', 'EN', 'EN', 'EN',
    ]);
  });

  it("gives ECharts' own description of a chart in the language", () => {
    expect(pieDescription(echartsLocale('de'))).toContain('Dies ist ein Diagramm');
    expect(pieDescription(echartsLocale('en'))).toContain('This is a chart');
  });
});
