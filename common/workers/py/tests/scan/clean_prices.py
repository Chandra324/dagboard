"""Daily returns of a price series, read from the repo's data, as a brick that raises nothing.

The prices come from https://www.example.org/prices, saved in data/prices.csv.
"""
import io
import json
import math
import zipfile
from urllib.parse import urlsplit

import numpy as np
import pandas as pd

from .helpers import clean

COLUMNS = ["date", "close"]


def handle(path: str = "data/prices.csv", window: int = 20) -> pd.DataFrame:
    """Returns over a rolling window. Its source is named in https://www.example.org/about."""
    with open(path) as f:
        frame = pd.read_csv(f, usecols=COLUMNS)
    frame = clean(frame)
    frame["return"] = np.log(frame["close"]).diff().rolling(window).mean() * math.sqrt(252)
    # A literal expression evaluated, and a CSV and a zip written in memory
    scale = eval("252 ** 0.5")
    text = frame.to_csv(index=False)
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w") as archive:
        archive.writestr("prices.csv", text)
    frame.attrs["source"] = urlsplit("https://www.example.org/prices").netloc
    frame.attrs["meta"] = json.dumps({"scale": scale})
    return frame
