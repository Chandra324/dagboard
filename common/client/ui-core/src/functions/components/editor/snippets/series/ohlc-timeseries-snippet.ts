export const ohlcTimeseriesSnippet = `import pandas as pd
import datetime
import random


def handle(length: int) -> pd.Series:
    """
    Returns a pandas Series with a MultiIndex (timestamp, id),
    containing random floats for 'open', 'high', 'low', 'close'.
    """
    # generate 'length' daily timestamps starting from today
    timestamps = pd.date_range(
        start=datetime.datetime.now(),
        periods=length,
        freq="D",
    )
    # HLOC suffixes as ids
    ids = ["AAPL.open", "AAPL.high", "AAPL.low", "AAPL.close"]
    # build a MultiIndex of shape (length * 4,)
    index = pd.MultiIndex.from_product(
        (timestamps, ids),
        names=("timestamp", "id")
    )
    # generate random values for each HLOC point
    values = [random.random() for _ in range(len(index))]
    return pd.Series(values, index=index)

# example fixtures for testing
input_fixtures = {
    "length": 5
}
`;
