// The conversion's browser test: a sales report notebook and its data, and the
// vendor's answers that convert it, recorded as the Messages API gives them. They mirror the
// monoserver's conversion test on Pyodide: the specialist analyses and reads the notebook, writes
// two bricks and runs one, and the coordinator saves and computes a dagboard of their total, then
// hands it over with its report. fakeVendor answers with them, for this test, with
// REPO_CONVERSION's for a GitHub repo's folder that holds the notebook, and with CSV_CONVERSION's
// for bridge-core's CSV sample of regional sales, alone.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SPECIALIST_TOOL } from '@microquant/contracts/ai';
import type { Page, Route } from '@playwright/test';
import { VENDOR } from './fixtures.ts';

const SAMPLES = new URL('../../../../common/workers/py/tests/analysis/notebooks/', import.meta.url);
/** The notebook, and the data file it reads. */
export const NOTEBOOK = fileURLToPath(new URL('sales_report.ipynb', SAMPLES));
export const SALES = fileURLToPath(new URL('sales.csv', SAMPLES));
/** The dagboard the conversion makes. */
export const DAGBOARD = 'Weekly sales report';
/** The revenue of week 10, in the brick's run, and the units the dagboard adds up. */
export const WEEK_REVENUE = '1791.5';
export const UNITS = '545';

/** A block of the Messages API's content: text, or a call of a tool. */
export type Block = { type: 'text'; text: string } | { type: 'tool_use'; id: string; name: string; input: unknown };

// The notebook's load and summary cells, as one brick with the data copied in
const WEEKLY = `"""The weekly units and revenue of one region's sales between two dates."""
import io

import pandas as pd

SALES = """${readFileSync(SALES, 'utf8').trimEnd()}
"""


def handle(region: str, start: str, end: str) -> pd.DataFrame:
    """Sums the units sold and their revenue by ISO week.

    Args:
        region: The region, such as north.
        start: The first day, as YYYY-MM-DD.
        end: The last day, as YYYY-MM-DD.

    Returns:
        One row per week, with its week number, units and revenue.
    """
    sales = pd.read_csv(io.StringIO(SALES), parse_dates=["date"])
    sales = sales[(sales["region"] == region) & sales["date"].between(start, end)]
    sales["revenue"] = sales["units"] * sales["price"]
    weekly = sales.groupby(sales["date"].dt.isocalendar().week)[["units", "revenue"]].sum()
    weekly.index = weekly.index.astype(int)
    return weekly.reset_index()


input_fixtures = {"region": "north", "start": "2024-03-01", "end": "2024-03-24"}
`;
const TOTAL = `"""The units of a weekly report, in total."""
import pandas as pd


def handle(weekly: pd.DataFrame) -> int:
    """Adds up the units.

    Args:
        weekly: The weekly report, with a units column.

    Returns:
        The units sold.
    """
    return int(weekly["units"].sum())


input_fixtures = {"weekly": pd.DataFrame({"units": [1, 2]})}
`;

const RUNTIME = '_root.lib/pyodide';
const str = (s: string) => ({ scalar: { string: s } });
const DATAFRAME = { dataframe: { arrays: [], colsIndex: [], rowsIndex: [] } };
const PARAMETERS = { region: 'north', start: '2024-03-01', end: '2024-03-24' };

// The notebook's parameters as input widgets, 3 to 5, into the bricks, and the total in widget 6
const INPUTS = Object.entries(PARAMETERS).map(([name, value], i) => ({ id: i + 3, name, value }));
const DAGBOARD_JSON = JSON.stringify({
  dag: {
    nodes: {
      1: {
        function: {
          functionId: '_private/weekly_sales',
          inputs: INPUTS.map(({ name }) => ({ name, spec: { dataType: { scalar: 'STRING' } } })),
          outputs: [{ name: '', spec: { dataType: DATAFRAME } }],
        },
      },
      2: {
        function: {
          functionId: '_private/total_units',
          inputs: [{ name: 'weekly', spec: { dataType: DATAFRAME } }],
          outputs: [{ name: '', spec: { dataType: { scalar: 'INT' } } }],
        },
      },
      ...Object.fromEntries(INPUTS.map(({ id }) => [id, { widget: { inputs: [], outputs: [{ name: '', spec: { dataType: { scalar: 'STRING' } } }] } }])),
      6: { widget: { inputs: [{ name: '', spec: { dataType: { scalar: 'INT' } } }], outputs: [] } },
    },
    arcs: [
      ...INPUTS.map(({ id, name }) => ({ source: { nodeId: id, slotKey: '' }, target: { nodeId: 1, slotKey: name } })),
      { source: { nodeId: 1, slotKey: '' }, target: { nodeId: 2, slotKey: 'weekly' } },
      { source: { nodeId: 2, slotKey: '' }, target: { nodeId: 6, slotKey: '' } },
    ],
  },
  inputPanel: { inputWidgets: INPUTS.map(({ id, name }) => ({ widget: { id, widgetSubtype: 'Text Input', label: name } })) },
  defaultValues: Object.fromEntries(INPUTS.map(({ id, value }) => [id, { items: [{ name: '', value: str(value) }] }])),
  tabs: [
    {
      name: DAGBOARD,
      outputPanels: [{ title: 'Units sold', visualizationWidgets: [{ widget: { id: 6, widgetSubtype: 'Int Output', label: 'Units sold' } }] }],
    },
  ],
});

const REPORT = {
  resource_id: `mq.dagboard.Dagboard/_root/_private/${DAGBOARD}`,
  summary: 'The weekly totals of one region.',
  map: [{ file: 'sales_report.ipynb', step: 'summary', bricks: ['_private/weekly_sales', '_private/total_units'], widgets: ['region', 'start', 'end', 'Units sold'], note: null }],
  checks: [{ step: 'rolling', output: 0, node: '2', status: 'matched', expected: null, actual: null, note: null }],
  missing_packages: [],
};

let calls = 0;
/** The model calls these tools, `[name, input]`, in order. */
const call = (...tools: [name: string, input: unknown][]): Block[] =>
  tools.map(([name, input]) => ({ type: 'tool_use', id: `toolu_e2e_${++calls}`, name, input }));

/** The vendor's answers, in the order of the conversion's requests: the coordinator's first, then the specialist's, then the coordinator's again. */
export const CONVERSION: readonly Block[][] = [
  call([SPECIALIST_TOOL, { specialist: 'notebook', file: 'sales_report.ipynb', brief: 'Data: sales.csv' }]),
  call(['analyze_code', { file: 'sales_report.ipynb' }]),
  call(['read_code', { file: 'sales_report.ipynb', steps: ['parameters', 'summary'] }], ['read_code', { file: 'sales.csv', steps: null }]),
  call(['create_function', { name: 'weekly_sales', code: WEEKLY, runtime: RUNTIME }], ['create_function', { name: 'total_units', code: TOTAL, runtime: RUNTIME }]),
  call([
    'call_function',
    { function_id: '_private/weekly_sales', inputs_json: JSON.stringify({ items: Object.entries(PARAMETERS).map(([name, value]) => ({ name, value: str(value) })) }) },
  ]),
  [{ type: 'text', text: `## Bricks\n- _private/weekly_sales, and _private/total_units, which gives ${UNITS}.` }],
  call(['save_dagboard', { resource_id: REPORT.resource_id, dagboard_json: DAGBOARD_JSON }], ['compute_dag', { dagboard_json: DAGBOARD_JSON }]),
  call(['import_bundle', REPORT]),
];

/** The repo whose folder holds the notebook and its data, and the project's zip it converts as, which is named after the repo. */
export const REPO = { url: 'https://github.com/ada/reports/tree/main/sales', zip: 'reports.zip' };

/**
 * The vendor's answers for that folder: the coordinator hands the zip to the project specialist,
 * which reads the notebook from it and writes the bricks itself, then saves and hands over the
 * dagboard as CONVERSION does.
 */
export const REPO_CONVERSION: readonly Block[][] = [
  call([SPECIALIST_TOOL, { specialist: 'project', file: REPO.zip, brief: '' }]),
  call(['analyze_project', { file: REPO.zip }]),
  call(['read_code', { file: `${REPO.zip}/sales_report.ipynb`, steps: ['parameters', 'summary'] }]),
  call(['create_function', { name: 'weekly_sales', code: WEEKLY, runtime: RUNTIME }], ['create_function', { name: 'total_units', code: TOTAL, runtime: RUNTIME }]),
  [{ type: 'text', text: `## Bricks\n- _private/weekly_sales, and _private/total_units, for ${REPO.zip}/sales_report.ipynb.` }],
  call(['save_dagboard', { resource_id: REPORT.resource_id, dagboard_json: DAGBOARD_JSON }], ['compute_dag', { dagboard_json: DAGBOARD_JSON }]),
  call(['import_bundle', { ...REPORT, map: REPORT.map.map((step) => ({ ...step, file: `${REPO.zip}/sales_report.ipynb` })) }]),
];

/** bridge-core's CSV sample of 13 weeks of two regions' sales, which converts alone, with a prompt. */
export const REGIONAL = fileURLToPath(new URL('../workbooks/regional_sales.csv', SAMPLES));
/** The prompt it converts with, the home's first suggestion. */
export const CSV_PROMPT = "Forecast next quarter's revenue by region from my sales CSV, with a what-if slider for price changes";
/** The dagboard it makes, and the revenue it computes with the price as it is. */
export const CSV_DAGBOARD = 'Revenue forecast';
export const CSV_REVENUE = '3,451.25';

// A brick that reads the table's data file, where the conversion put it, with the price's change, and one that adds up its result
const BY_REGION = `"""Next quarter's revenue of each region, as last quarter's, with a change in price."""
import pandas as pd


def handle(price_change: float) -> pd.DataFrame:
    """Sums each region's units sold at their prices, changed by a percentage.

    Args:
        price_change: The change in price, in percent, such as 5 for 5% more.

    Returns:
        One row per region, with its revenue.
    """
    sales = pd.read_csv("data/regional_sales/regional_sales.csv", parse_dates=["Date"])
    sales["Revenue"] = sales["Units"] * sales["Price"] * (1 + price_change / 100)
    return sales.groupby("Region", as_index=False)["Revenue"].sum()


input_fixtures = {"price_change": 0.0}
`;
const TOTAL_REVENUE = `"""The revenue of every region, in total."""
import pandas as pd


def handle(by_region: pd.DataFrame) -> float:
    """Adds up the regions' revenue.

    Args:
        by_region: Each region's revenue, in a Revenue column.

    Returns:
        The revenue in total.
    """
    return float(by_region["Revenue"].sum())


input_fixtures = {"by_region": pd.DataFrame({"Revenue": [1.0, 2.0]})}
`;
const FLOAT = { scalar: 'FLOAT' };
// The price change as an input widget, 3, into the forecast, and its total in widget 4
const CSV_DAGBOARD_JSON = JSON.stringify({
  dag: {
    nodes: {
      1: {
        function: {
          functionId: '_private/revenue_by_region',
          inputs: [{ name: 'price_change', spec: { dataType: FLOAT } }],
          outputs: [{ name: '', spec: { dataType: DATAFRAME } }],
        },
      },
      2: {
        function: {
          functionId: '_private/total_revenue',
          inputs: [{ name: 'by_region', spec: { dataType: DATAFRAME } }],
          outputs: [{ name: '', spec: { dataType: FLOAT } }],
        },
      },
      3: { widget: { inputs: [], outputs: [{ name: '', spec: { dataType: FLOAT } }] } },
      4: { widget: { inputs: [{ name: '', spec: { dataType: FLOAT } }], outputs: [] } },
    },
    arcs: [
      { source: { nodeId: 3, slotKey: '' }, target: { nodeId: 1, slotKey: 'price_change' } },
      { source: { nodeId: 1, slotKey: '' }, target: { nodeId: 2, slotKey: 'by_region' } },
      { source: { nodeId: 2, slotKey: '' }, target: { nodeId: 4, slotKey: '' } },
    ],
  },
  inputPanel: { inputWidgets: [{ widget: { id: 3, widgetSubtype: 'Float Input', label: 'Price change (%)' } }] },
  defaultValues: { 3: { items: [{ name: '', value: { scalar: { float: 0 } } }] } },
  tabs: [
    {
      name: CSV_DAGBOARD,
      outputPanels: [{ title: 'Next quarter', visualizationWidgets: [{ widget: { id: 4, widgetSubtype: 'Float Output', label: 'Revenue' } }] }],
    },
  ],
});
const CSV_REPORT = {
  resource_id: `mq.dagboard.Dagboard/_root/_private/${CSV_DAGBOARD}`,
  summary: "Next quarter's revenue by region, with the price's change as an input.",
  map: [{ file: 'regional_sales.csv', step: 'regional_sales', bricks: ['_private/revenue_by_region', '_private/total_revenue'], widgets: ['Price change (%)', 'Revenue'], note: null }],
  checks: [],
  missing_packages: [],
};

/**
 * The vendor's answers for the CSV file alone: the coordinator hands it to the spreadsheet
 * specialist with the prompt, which analyses it, writes a brick that reads its table's data file
 * and one that adds up its result, and runs the first, then the coordinator saves and computes
 * the dagboard, and hands it over.
 */
export const CSV_CONVERSION: readonly Block[][] = [
  call([SPECIALIST_TOOL, { specialist: 'spreadsheet', file: 'regional_sales.csv', brief: CSV_PROMPT }]),
  call(['analyze_sheet', { file: 'regional_sales.csv' }]),
  call(['create_function', { name: 'revenue_by_region', code: BY_REGION, runtime: RUNTIME }], ['create_function', { name: 'total_revenue', code: TOTAL_REVENUE, runtime: RUNTIME }]),
  call(['call_function', { function_id: '_private/revenue_by_region', inputs_json: JSON.stringify({ items: [{ name: 'price_change', value: { scalar: { float: 0 } } }] }) }]),
  [{ type: 'text', text: "## Bricks\n- _private/revenue_by_region, and _private/total_revenue. There were no saved values to compare with." }],
  call(['save_dagboard', { resource_id: CSV_REPORT.resource_id, dagboard_json: CSV_DAGBOARD_JSON }], ['compute_dag', { dagboard_json: CSV_DAGBOARD_JSON }]),
  call(['import_bundle', CSV_REPORT]),
];

/** What the fake vendor answers once it has nothing else to. */
export const ANSWER = 'Hello from the fake vendor';

/**
 * Answers the assistant's calls to the vendor as the Messages API would, with CORS: each with the
 * next of `script`'s contents, and with ANSWER once it has none. Keeps the keys and the bodies they send.
 */
export async function fakeVendor(page: Page, script: readonly Block[][] = []): Promise<{ keys: string[]; bodies: string[] }> {
  const keys: string[] = [];
  const bodies: string[] = [];
  const answers = [...script];
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST' };
  await page.context().route(`${VENDOR}/**`, async (route: Route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: cors });
      return;
    }
    keys.push(request.headers()['x-api-key'] ?? '');
    bodies.push(request.postData() ?? '');
    const content: Block[] = answers.shift() ?? [{ type: 'text', text: ANSWER }];
    await route.fulfill({
      status: 200,
      headers: cors,
      contentType: 'application/json',
      body: JSON.stringify({
        id: 'msg_e2e',
        type: 'message',
        role: 'assistant',
        model: JSON.parse(request.postData() ?? '{}').model,
        content,
        stop_reason: content.some(({ type }) => type === 'tool_use') ? 'tool_use' : 'end_turn',
        usage: { input_tokens: 1, output_tokens: 1 },
      }),
    });
  });
  return { keys, bodies };
}
