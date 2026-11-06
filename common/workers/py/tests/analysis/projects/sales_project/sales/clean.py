"""Cleaning the orders."""
import pandas as pd


def tidy(orders: pd.DataFrame) -> pd.DataFrame:
    """The orders with units, with their dates parsed and their revenue."""
    orders = orders.dropna(subset=["units"]).copy()
    orders["date"] = pd.to_datetime(orders["date"])
    orders["revenue"] = orders["units"] * orders["price"]
    return orders
