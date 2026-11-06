export const dataframeSnippet = `import pandas as pd
import random

def handle(length: int) -> pd.DataFrame:
    """
    Returns a pandas DataFrame with index 'id' and columns 'c1', 'c2', 'c3',
    of the given number of rows, filled with random floats between 0 and 1.
    """
    # generate id labels
    ids = [f"id_{i}" for i in range(length)]
    # build data for each column
    data = {
        "c1": [random.random() for _ in range(length)],
        "c2": [random.random() for _ in range(length)],
        "c3": [random.random() for _ in range(length)],
    }
    # create DataFrame and set index name
    df = pd.DataFrame(data, index=ids)
    df.index.name = "id"
    return df

# example fixtures for testing
input_fixtures = {"length": 5}
`;
