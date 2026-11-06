export const timeseriesHeatmapSnippet = `import pandas as pd
import datetime
import random


def handle(length: int) -> pd.Series:
    """
    Returns a pandas Series with a MultiIndex (timestamp, id),
    simulating hourly values over 'length' days for a heatmap (hours × days).
    """
    # generate hourly timestamps for 'length' days starting from now
    periods = length * 24
    timestamps = pd.date_range(
        start=datetime.datetime.now(),
        periods=periods,
        freq="h",
    )
    # ohlc ids
    ids = ["AAPL.open", "AAPL.close", "AAPL.high", "AAPL.low"]
    # build a MultiIndex of shape (periods)
    index = pd.MultiIndex.from_product(
        (timestamps, ids),
        names=("timestamp", "id")
    )
    # generate random values for heatmap intensity
    values = [random.random() for _ in range(len(index))]
    return pd.Series(values, index=index)

# example fixtures for testing
input_fixtures = {
    "length": 10
}
`;
