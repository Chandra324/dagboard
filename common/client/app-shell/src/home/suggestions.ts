import { t } from '@microquant/model/core/i18n/locale';

// What the welcome's prompt suggests, typed out one after another while it's empty, across
// what the app does well. ↵, Tab or Enter puts the one shown in the prompt.
export const suggestions = (): readonly string[] => [
  t('Forecast next quarter’s revenue by region from my sales CSV, with a what-if slider for price changes'),
  t('Show the euro’s exchange rates from the ECB, with a picker for the currencies to compare'),
  t('Load my positions from a CSV and show their P&L in a table and a chart'),
  t('Chart the CO2 at Mauna Loa, with its yearly trend'),
  t('Turn my sales notebook into a dagboard, with a chart for each region'),
  t('Run a SQL query on the sample sales data and chart the revenue by month'),
  t('Track a stock’s daily prices, with their 20-day moving average'),
];
