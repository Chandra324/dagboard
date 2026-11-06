"""Weekly totals of the orders, and their growth."""
import numpy as np
import pandas as pd

from .clean import tidy


def weekly_totals(orders: pd.DataFrame, region: str | None = None) -> pd.Series:
    """Each week's revenue, for one region or all of them."""
    orders = tidy(orders)
    if region is not None:
        orders = orders[orders["region"] == region]
    return orders.resample("W", on="date")["revenue"].sum()


def growth(totals: pd.Series) -> pd.Series:
    """The log growth from each week to the next."""
    return np.log(totals).diff()
