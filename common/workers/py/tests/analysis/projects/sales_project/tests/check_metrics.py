import pandas as pd

from sales.metrics import weekly_totals


def check_the_weekly_totals_add_up():
    orders = pd.DataFrame(
        {"date": ["2024-01-01", "2024-01-02"], "region": ["North", "North"], "units": [1, 2], "price": [10.0, 10.0]}
    )
    assert weekly_totals(orders).sum() == 30.0
