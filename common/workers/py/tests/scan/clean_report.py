"""A report written to the temporary folder, as a brick that raises nothing."""
import os
import tempfile
from dataclasses import dataclass
from pathlib import Path

import pandas as pd


@dataclass
class Report:
    title: str
    rows: int


def handle(frame: pd.DataFrame, title: str = "Report") -> str:
    folder = tempfile.mkdtemp()
    target = Path(folder) / "report.csv"
    frame.to_csv(target)
    with tempfile.TemporaryDirectory() as scratch:
        with open(f"{scratch}/notes.txt", "w") as f:
            f.write(title)
        os.remove(os.path.join(scratch, "notes.txt"))
    with open("/tmp/summary.json", "w") as f:
        f.write(str(Report(title, len(frame))))
    target.unlink()
    return title
