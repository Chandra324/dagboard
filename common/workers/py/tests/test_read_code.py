"""bridge_core.analysis.read_code gives the source of a file's steps, by the analysis's ids.

- The samples of test_analysis.py are read back step by step, and match their analyses.
- The other cases build their files here, among them those that analyze refuses.
"""
import json

import pytest

from bridge_core.analysis import FILE_STEP, MAX_SOURCE, AnalysisError, analyze, notebook, read_code
from test_analysis import SAMPLES, nb


def lines_of(found):
    return [(s["id"], s["kind"], s["lines"]["start"], s["lines"]["end"]) for s in found["steps"]]


@pytest.mark.parametrize("path", SAMPLES, ids=lambda p: p.stem)
def test_a_sample_reads_back_with_its_analysis_steps(path):
    data = path.read_bytes()
    analysis = analyze(path.name, data)
    found = read_code(path.name, data)
    assert found["file"] == path.name
    assert found["omitted"] == []
    assert lines_of(found) == [(s["id"], s["kind"], s["lines"]["start"], s["lines"]["end"]) for s in analysis["steps"]]
    assert not any(s["truncated"] for s in found["steps"])
    if path.suffix == ".ipynb":
        cells = json.loads(data)["cells"]
        assert [s["source"] for s in found["steps"]] == [notebook.text(c["source"]) for c in cells]
    else:
        lines = data.decode().split("\n")
        assert [s["source"] for s in found["steps"]] == [
            "\n".join(lines[s["lines"]["start"] - 1 : s["lines"]["end"]]) for s in found["steps"]
        ]


@pytest.mark.parametrize("path", SAMPLES, ids=lambda p: p.stem)
def test_a_sample_reads_one_step_at_a_time(path):
    data = path.read_bytes()
    every = read_code(path.name, data)["steps"]
    for step in every:
        assert read_code(path.name, data, [step["id"]]) == {"file": path.name, "steps": [step], "omitted": []}
    # In the file's order, whatever the order asked
    ids = [s["id"] for s in every]
    assert [s["id"] for s in read_code(path.name, data, ids[::-1])["steps"]] == ids
    assert read_code(path.name, data, []) == {"file": path.name, "steps": [], "omitted": []}


def test_a_step_that_isn_t_there_is_refused():
    with pytest.raises(AnalysisError, match=r"^test.ipynb has no step c9, cell-1$"):
        read_code("test.ipynb", nb("x = 1"), ["c1", "c9", "cell-1"])


def test_a_lone_surrogate_is_kept():
    assert read_code("test.ipynb", nb("s = '\ud800'"))["steps"][0]["source"] == "s = '\ud800'"


def test_a_module_s_steps_are_its_lines():
    source = "import os\n\n\ndef f():\n    return 1\n\n\nif __name__ == '__main__':\n    f()\n"
    found = read_code("tool.py", source.encode())
    assert [(s["id"], s["source"]) for s in found["steps"]] == [
        ("lines-1-1", "import os"),
        ("function-f", "def f():\n    return 1"),
        ("main", "if __name__ == '__main__':\n    f()"),
    ]
    # One that doesn't parse is one step, as in its analysis
    assert lines_of(read_code("broken.py", b"def f(:\n    pass\n")) == [("module", "code", 1, 2)]


def test_a_notebook_in_nbformat_3_is_read_by_its_cells():
    data = json.dumps({
        "nbformat": 3,
        "nbformat_minor": 0,
        "metadata": {"name": "old"},
        "worksheets": [
            {"cells": [
                {"cell_type": "heading", "level": 2, "source": ["Prices"], "metadata": {}},
                {"cell_type": "code", "input": ["import pandas as pd\n", "prices = pd.read_csv('p.csv')"], "language": "python", "outputs": []},
            ]},
            {"cells": [{"cell_type": "markdown", "source": "Done.", "metadata": {}}, "not a cell", {"cell_type": "pyout"}]},
        ],
    }).encode()
    with pytest.raises(AnalysisError, match="nbformat 3"):
        analyze("old.ipynb", data)
    assert read_code("old.ipynb", data)["steps"] == [
        {"id": "cell-1", "kind": "markdown", "lines": {"start": 1, "end": 1}, "source": "## Prices", "truncated": False},
        {"id": "cell-2", "kind": "code", "lines": {"start": 1, "end": 2}, "source": "import pandas as pd\nprices = pd.read_csv('p.csv')", "truncated": False},
        {"id": "cell-3", "kind": "markdown", "lines": {"start": 1, "end": 1}, "source": "Done.", "truncated": False},
        {"id": "cell-5", "kind": "raw", "lines": {"start": 1, "end": 1}, "source": "", "truncated": False},
    ]


def test_a_notebook_for_another_kernel_is_read_by_its_cells():
    r = {"kernelspec": {"name": "ir", "display_name": "R", "language": "R"}}
    data = nb("library(dplyr)\n", {"cell_type": "markdown", "source": "# Notes"}, {"source": "x <- 1", "id": "c1"}, metadata=r)
    with pytest.raises(AnalysisError, match="the R kernel"):
        analyze("r.ipynb", data)
    assert lines_of(read_code("r.ipynb", data)) == [("c1", "code", 1, 1), ("c2", "markdown", 1, 1), ("cell-3", "code", 1, 1)]
    assert read_code("r.ipynb", data, ["cell-3"])["steps"][0]["source"] == "x <- 1"


def test_a_latin_1_module_is_read_whole():
    data = "# Prix en €\nPRIX = 'café'\r\nprint(PRIX)\r\n".encode("cp1252")
    with pytest.raises(AnalysisError, match="isn't Python source"):
        analyze("prix.py", data)
    assert read_code("prix.py", data)["steps"] == [
        {"id": FILE_STEP, "kind": "code", "lines": {"start": 1, "end": 3}, "source": "# Prix en €\nPRIX = 'café'\nprint(PRIX)\n", "truncated": False},
    ]
    # A byte Windows' encoding lacks is read as Latin-1
    assert read_code("x.py", b"s = '\x81\xe9'\n")["steps"][0]["source"] == "s = '\x81\xe9'\n"


@pytest.mark.parametrize("data", [
    b"date,close\r\n2024-01-02,101.5\r\n2024-01-03,102.25\r\n",
    "date,close\n2024-01-02,101.5\n2024-01-03,102.25\n".encode("utf-16"),
    b"\xef\xbb\xbfdate,close\n2024-01-02,101.5\n2024-01-03,102.25",
], ids=["crlf", "utf-16", "utf-8-bom"])
def test_any_other_text_is_one_step(data):
    with pytest.raises(AnalysisError, match="isn't a Jupyter notebook"):
        analyze("prices.csv", data)
    (step,) = read_code("prices.csv", data)["steps"]
    assert step == {**step, "id": "file", "kind": "raw", "lines": {"start": 1, "end": 3}, "truncated": False}
    assert step["source"].startswith("date,close\n2024-01-02,101.5\n2024-01-03,102.25")
    # A notebook that isn't JSON is text too
    assert lines_of(read_code("notes.ipynb", b"not json\n")) == [("file", "raw", 1, 1)]


@pytest.mark.parametrize("filename, data, message", [
    ("chart.png", b"\x89PNG\r\n\x1a\n\0\0\0\rIHDR", "chart.png isn't text, so it has no code to read"),
    ("big.csv", b"a\n" * (10 * 2**20 + 1), "big.csv is 20.0 MB, over the 20 MB a file can be"),
])
def test_refuses(filename, data, message):
    with pytest.raises(AnalysisError, match=f"^{message}$"):
        read_code(filename, data)


def test_the_source_given_stops_at_100_kib_at_a_line_end():
    # Functions of about 30 KiB each: three fit, and the fourth is cut
    body = "    x = 1\n" * 3000
    source = "".join(f"def f{n}():\n{body}\n\n" for n in range(6))
    found = read_code("long.py", source.encode())
    given = found["steps"]
    assert [s["id"] for s in given] == ["function-f0", "function-f1", "function-f2", "function-f3"]
    assert [s["truncated"] for s in given] == [False, False, False, True]
    assert found["omitted"] == ["function-f4", "function-f5"]
    assert sum(len(s["source"].encode()) for s in given) <= MAX_SOURCE
    cut = given[-1]
    assert cut["source"].count("\n") == cut["lines"]["end"] - cut["lines"]["start"]
    assert cut["source"] == "\n".join(source.split("\n")[cut["lines"]["start"] - 1 : cut["lines"]["end"]])
    # The steps left out can be asked for
    assert [s["id"] for s in read_code("long.py", source.encode(), found["omitted"])["steps"]] == found["omitted"]


def test_a_first_line_over_100_kib_is_omitted():
    data = ("x = '" + "a" * MAX_SOURCE + "'\n").encode()
    assert read_code("one.py", data) == {"file": "one.py", "steps": [], "omitted": ["lines-1-1"]}
