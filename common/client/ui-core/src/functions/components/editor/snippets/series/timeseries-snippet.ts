export const timeseriesSnippet = `import pandas as pd
import datetime
import random

def handle(length: int) -> pd.Series:
    """
    Returns a pandas Series with a MultiIndex (timestamp, id),
    of the given number of rows, filled with random floats between 0 and 1.
    A pandas series with a MultiIndex of 'timestamp' and 'id' is commonly 
    referred to as a timeseries throughout the app.
    """
    # generate 'length' daily timestamps starting from today
    timestamps = pd.date_range(
        start=datetime.datetime.now(),
        periods=length,
        freq="D",
    )
    # single default id, total rows == length * len(ids)
    ids = ["AAPL"]
    # build a MultiIndex
    index = pd.MultiIndex.from_product(
        (timestamps, ids),
        names=("timestamp", "id")
    )
    # generate random values
    values = [random.random() for _ in range(len(index))]
    return pd.Series(values, index=index)

# example fixtures for testing
input_fixtures = {
    "length": 10
}
`;
