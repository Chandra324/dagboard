# ---
# jupyter:
#   jupytext:
#     text_representation:
#       extension: .py
#       format_name: percent
#   kernelspec:
#     display_name: Python 3
#     language: python
#     name: python3
# ---

# %% [markdown]
# # Rates explorer
#
# How the spread of a made-up yield curve moves, and when it inverts.

# %% tags=["parameters"]
SHORT_TENOR = "2Y"
LONG_TENOR = "10Y"
START = "2024-01-01"
DAYS = 30

# %%
import numpy as np
import pandas as pd
import plotly.express as px

# %% Build the curve
rng = np.random.default_rng(11)
dates = pd.bdate_range(START, periods=DAYS)
curve = pd.DataFrame(
    {"2Y": 4.2 + rng.normal(0, 0.05, DAYS).cumsum(), "10Y": 4.0 + rng.normal(0, 0.04, DAYS).cumsum()},
    index=dates,
)
curve.head()

# %% [markdown]
# ## The spread

# %%
curve["spread"] = curve[LONG_TENOR] - curve[SHORT_TENOR]
inverted = curve[curve["spread"] < 0]
print(f"{len(inverted)} of {len(curve)} days inverted")

# %%
fig = px.line(curve, y="spread", title=f"{LONG_TENOR} minus {SHORT_TENOR}")
fig

# %%
curve.round(4).to_csv("curve.csv")
