export const cartesianProductSnippet = `import pandas as pd
import random


def handle(length: int) -> pd.DataFrame:
    """
    Returns a pandas DataFrame with a MultiIndex index ('level1','level2','level3')
    and a 'value' column. Index is the cartesian product of
    L1_0..L1_{length-1}, L2_0..L2_{length-1}, and L3_0..L3_{length-1}.
    Total rows = length ** 3.
    """
    # define each level's labels
    level1 = [f"L1_{i}" for i in range(length)]
    level2 = [f"L2_{i}" for i in range(length)]
    level3 = [f"L3_{i}" for i in range(length)]

    # build full cartesian-product MultiIndex
    index = pd.MultiIndex.from_product(
        [level1, level2, level3],
        names=["level1", "level2", "level3"]
    )

    # generate random values for each combination
    values = [random.random() for _ in range(len(index))]
    df = pd.DataFrame({"value": values}, index=index)
    return df

# example fixtures for testing
input_fixtures = {"length": 5}
`;
