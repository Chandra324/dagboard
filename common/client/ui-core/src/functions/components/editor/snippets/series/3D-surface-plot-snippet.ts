export const threeDsurfacePlotSnippet = `import pandas as pd
import random

def handle(length: int) -> pd.Series:
    """
    Returns a pandas Series with a MultiIndex (x, y),
    of size length x length, filled with random floats between 0 and 1.
    """
    # create 1D coordinate arrays
    x_vals = list(range(length))
    y_vals = list(range(length))
    # build a MultiIndex grid
    index = pd.MultiIndex.from_product(
        [x_vals, y_vals],
        names=["x", "y"]
    )
    # generate random surface heights
    values = [random.random() for _ in range(len(index))]
    return pd.Series(values, index=index)

# example fixtures for testing
input_fixtures = {"length": 10}
`;
