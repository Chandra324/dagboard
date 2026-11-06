"""Reports a portfolio's annualised rolling returns from a CSV of daily prices, and can save a chart.

    python portfolio_report.py --prices prices.csv --window 5 --assets ALPHA BETA --plot
"""
import argparse
import os
import sys
from pathlib import Path

import matplotlib
import matplotlib.pyplot as plt
import pandas as pd

DEFAULT_WINDOW = 10
TRADING_DAYS = 252
OUTPUT_DIR = Path(os.getenv("REPORT_DIR", "reports"))


def load_prices(path, start):
    prices = pd.read_csv(path, parse_dates=["date"], index_col="date")
    return prices.loc[start:]


def rolling_returns(prices, window):
    returns = prices.pct_change().dropna()
    return returns.rolling(window).mean().dropna() * TRADING_DAYS


class Report:
    def __init__(self, returns):
        self.returns = returns

    def summary(self):
        return self.returns.describe().T.round(3)

    def plot(self, path):
        ax = self.returns.plot(title="Annualised rolling return", figsize=(6, 3))
        ax.figure.savefig(path)
        plt.close(ax.figure)


def parse_args(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--prices", type=Path, default="prices.csv", help="a CSV of daily prices, with a date column")
    parser.add_argument("--window", type=int, default=DEFAULT_WINDOW, help="the rolling window, in days")
    parser.add_argument("--start", default="2024-01-02", help="the first day to read")
    parser.add_argument("--assets", nargs="+", choices=["ALPHA", "BETA", "GAMMA"], default=["ALPHA", "BETA"])
    parser.add_argument("--plot", action="store_true", help="save a chart of the returns")
    return parser.parse_args(argv)


def main(argv=None):
    args = parse_args(argv)
    prices = load_prices(args.prices, args.start)[args.assets]
    report = Report(rolling_returns(prices, args.window))
    print(report.summary().to_string())
    if args.plot:
        OUTPUT_DIR.mkdir(exist_ok=True)
        report.plot(OUTPUT_DIR / "returns.png")
    return 0


if __name__ == "__main__":
    matplotlib.use("Agg")
    sys.exit(main())
