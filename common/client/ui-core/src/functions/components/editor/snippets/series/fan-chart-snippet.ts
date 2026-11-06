export const fanChartTimeseriesSnippet = `import pandas as pd
import datetime
import random

def handle(length: int) -> pd.Series:
    """
    Returns a pandas Series with a MultiIndex (timestamp, id),
    with 'main', 'up', and 'down' lines forming a fan chart.
    """
    # generate 'length' daily timestamps starting from today
    timestamps = pd.date_range(
        start=datetime.datetime.now(),
        periods=length,
        freq="D",
    )
    # fan chart ids: main line, upper bound, lower bound
    ids = ["AAPL.main", "AAPL.up", "AAPL.down"]

    # build a MultiIndex of shape (length * len(ids))
    index = pd.MultiIndex.from_product(
        (timestamps, ids),
        names=("timestamp", "id")
    )

    # generate base 'main' values
    main_vals = [random.random() for _ in range(length)]

    up_vals = []
    down_vals = []
    for i, m in enumerate(main_vals):
        if i < 3:
            # first 3 points: all equal
            up_vals.append(m)
            down_vals.append(m)
        else:
            # subsequent: small random offset
            offset = random.uniform(0.5, 1.95)
            up_vals.append(m + offset)
            down_vals.append(m - offset)

    # interleave values for main, up, down per timestamp
    values = [v for triple in zip(main_vals, up_vals, down_vals) for v in triple]
    return pd.Series(values, index=index)

# example fixtures for testing
input_fixtures = {
    "length": 10
}
`;
