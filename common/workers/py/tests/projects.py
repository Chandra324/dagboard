"""Builds the zips of projects for test_project.py: a sample's, from its folder in analysis/projects,
with the files a project leaves out added, the sample of workbooks, from workbooks.py, and any
other from its files.

The samples' zips store their files uncompressed, in path order and stamped 1980-01-01, so the same
files give the same bytes in CPython and in Pyodide. Each zip is kept in analysis/projects, for the
Pyodide host's and the monoserver's tests, with its expected overview, which holds the zip's size
and SHA-256. After changing the overview or a sample, write them again from common/workers/py:
python tests/projects.py
"""
import datetime
import io
import pathlib
import sys
import zipfile

from workbooks import regions, sales

HERE = pathlib.Path(__file__).resolve().parent
PROJECTS = HERE / "analysis" / "projects"
SAMPLE = "sales_project"
# A project of workbooks: the sales workbook, whose formulas convert, and its regions' targets, which have none
BOOK = "sales_book"
# A project whose data is over the 16 KB a brick can hold as literal data: two years of
# orders, and the exchange rates its code names but its zip doesn't hold
HISTORY = "sales_history"
HISTORY_CODE = b'''"""Totals two years of orders' revenue."""
import pandas as pd

orders = pd.read_csv("data/orders.csv", parse_dates=["Date"])
rates = pd.read_csv("data/eur_rates.csv")
orders["Revenue"] = orders["Units"] * orders["Price"]
print(orders["Revenue"].sum())
'''
# Files that a zip made by a file manager or from a working copy holds, which a project leaves out
LEFT_OUT = {
    "sales_project/.env": b"REGION=North\n",
    "sales_project/.git/HEAD": b"ref: refs/heads/main\n",
    "sales_project/.git/config": b"[core]\n",
    "sales_project/.ipynb_checkpoints/report-checkpoint.ipynb": b"{}\n",
    "sales_project/sales/__pycache__/clean.cpython-313.pyc": b"\0\0\0\0",
    "sales_project/.venv/pyvenv.cfg": b"home = /usr/bin\n",
    "__MACOSX/sales_project/._report.ipynb": b"\0\x05\x16\x07",
}


def zip_of(files, compression=zipfile.ZIP_STORED, folders=()):
    """A zip of the files, a dict of each path to its bytes, in path order, with its folders' entries first."""
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w", compression) as archive:
        for folder in folders:
            archive.writestr(zipfile.ZipInfo(folder, (1980, 1, 1, 0, 0, 0)), b"")
        for path in sorted(files):
            info = zipfile.ZipInfo(path, (1980, 1, 1, 0, 0, 0))
            info.compress_type = compression
            info.external_attr = 0o100644 << 16
            archive.writestr(info, files[path])
    return out.getvalue()


def sample_files(name=SAMPLE):
    """A sample's files, by their paths in its zip, which start with its folder."""
    folder = PROJECTS / name
    return {f"{name}/{p.relative_to(folder).as_posix()}": p.read_bytes() for p in folder.rglob("*") if p.is_file()}


def sample(name=SAMPLE):
    """A sample's zip, with the files a project leaves out."""
    return zip_of({**sample_files(name), **LEFT_OUT})


def book_files():
    """The sample of workbooks' files, by their paths in its zip."""
    return {
        f"{BOOK}/README.md": b"# Sales book\n\nThe sales workbook, and the regions' targets it's measured against.\n",
        f"{BOOK}/sales.xlsx": sales(),
        f"{BOOK}/data/regions.xlsx": regions(),
    }


def book():
    """The sample of workbooks' zip."""
    return zip_of(book_files())


def history_orders():
    """The history's orders, as CSV: each day of 2023 and 2024, in each region, with 1 to 17 units at 2.5."""
    rows = ["Date,Region,Units,Price"]
    for day in range(731):
        date = datetime.date(2023, 1, 1) + datetime.timedelta(days=day)
        rows += [f"{date.isoformat()},{region},{1 + (3 * day + 5 * i) % 17},2.5" for i, region in enumerate(("North", "South"))]
    return ("\n".join(rows) + "\n").encode()


def history_files():
    """The sample of a large data file's files, by their paths in its zip."""
    return {
        f"{HISTORY}/README.md": b"# Sales history\n\nTwo years of daily orders, and the revenue they made.\n",
        f"{HISTORY}/history.py": HISTORY_CODE,
        f"{HISTORY}/data/orders.csv": history_orders(),
    }


def history():
    """The sample of a large data file's zip."""
    return zip_of(history_files())


if __name__ == "__main__":
    sys.path.insert(0, str(HERE.parent))
    from bridge_core.analysis import analyze_project, to_json

    for name, data in ((SAMPLE, sample()), (BOOK, book()), (HISTORY, history())):
        (PROJECTS / f"{name}.zip").write_bytes(data)
        (PROJECTS / f"{name}.analysis.json").write_text(to_json(analyze_project(f"{name}.zip", data)), encoding="utf-8")
