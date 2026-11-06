"""Imports the runtime's lock doesn't list, and those it does."""
import json
from sklearn.linear_model import LinearRegression

import numpy as np
import yfinance as yf

from geo.shapes import area
from . import helpers


def handle(ticker: str) -> float:
    model = LinearRegression()
    np.ones(3)
    torch = __import__("torch")
    return json.dumps([yf.Ticker(ticker), model, torch, area, helpers])
