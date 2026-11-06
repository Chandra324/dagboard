"""Prints a region's weekly revenue and its growth."""
import argparse

import pandas as pd

from sales.metrics import growth, weekly_totals


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--orders", default="data/orders.csv", help="a CSV of orders")
    parser.add_argument("--region", default=None, help="the region, or every region")
    args = parser.parse_args()
    totals = weekly_totals(pd.read_csv(args.orders), args.region)
    print(pd.DataFrame({"revenue": totals, "growth": growth(totals)}))


if __name__ == "__main__":
    main()
