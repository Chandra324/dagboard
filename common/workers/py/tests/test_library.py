"""The library command describes a library's bricks when an app is built: tests/library, whose
package is geo and which the app calls shapes, leaves out geo.web for the browser."""

import json
import shutil
import sys
from pathlib import Path

import pytest

import bridge_core.importer as importer
import bridge_core.library as library

LIBRARY = Path(__file__).parent / "library"


@pytest.fixture(autouse=True)
def unload():
    yield
    for name in [n for n in sys.modules if n == "geo" or n.startswith("geo.")]:
        del sys.modules[name]
    for name in [n for n in importer._modules_store if n.startswith("geo.")]:
        del importer._modules_store[name]


@pytest.fixture
def copy(tmp_path):
    shutil.copytree(LIBRARY, tmp_path / "library")
    return tmp_path / "library"


def test_leaves_out_and_never_imports_the_excluded_modules():
    described = library.describe(LIBRARY, browser=True)
    assert [b["path"] for b in described["bricks"]] == ["flat.area", "volume"]
    assert not [n for n in sys.modules if n.startswith("geo.web")]
    # and without --browser, every brick is there
    assert [b["path"] for b in library.describe(LIBRARY)["bricks"]] == ["flat.area", "volume", "web.download"]


def test_names_the_library_its_package_and_distribution():
    described = library.describe(LIBRARY, browser=True)
    assert {k: v for k, v in described.items() if k != "bricks"} == {
        "name": "shapes", "package": "geo", "distribution": "shapes-fixture", "version": "0.2.0",
    }


def test_writes_each_brick_with_its_fixtures_and_code():
    volume = library.describe(LIBRARY, browser=True)["bricks"][1]
    assert volume["info"]["code"] == (LIBRARY / "geo" / "volume.py").read_text()
    metadata = volume["info"]["metadata"]
    assert metadata["doc"] == "The volume of a box, w by h by d."
    assert [(i["name"], i["spec"].get("fixture")) for i in metadata["inputs"]] == [
        ("w", {"scalar": {"float": 2.0}}), ("h", {"scalar": {"float": 3.5}}), ("d", None),
    ]
    assert metadata["inputs"][2]["spec"]["defaultValue"] == {"scalar": {"float": 1.0}}
    # the one output, named "", which protobuf's JSON leaves out as a default
    assert metadata["outputs"] == [{"dataType": {"scalar": "FLOAT"}}]


def test_writes_a_link_bricks_kind_and_secrets():
    """A Link Brick's kind and the names of its secrets, which a Logic Brick leaves out as defaults"""
    bricks = {b["path"]: b["info"]["metadata"] for b in library.describe(LIBRARY)["bricks"]}
    assert (bricks["web.download"]["kind"], bricks["web.download"]["secrets"]) == ("link", ["GEO_API_KEY"])
    assert "kind" not in bricks["volume"] and "secrets" not in bricks["volume"]


def test_fails_when_a_kept_module_imports_an_excluded_one(copy):
    (copy / "geo" / "flat" / "fetched.py").write_text(
        "from geo.web.client import fetch\n\n\ndef handle(url: str) -> str:\n    return fetch(url)\n"
    )
    with pytest.raises(library.LibraryError, match=r"geo\.flat\.fetched imports geo\.web\.client"):
        library.describe(copy, browser=True)
    assert not [n for n in sys.modules if n.startswith("geo")]


def test_fails_when_browser_exclude_names_no_module(copy):
    pyproject = copy / "pyproject.toml"
    pyproject.write_text(pyproject.read_text().replace('["web"]', '["web", "solid"]'))
    with pytest.raises(library.LibraryError, match="browser-exclude names solid, which isn't a module of geo"):
        library.describe(copy, browser=True)


def test_fails_without_a_name_for_the_app(copy):
    pyproject = copy / "pyproject.toml"
    pyproject.write_text(pyproject.read_text().replace('name = "shapes"', ""))
    with pytest.raises(library.LibraryError, match=r"has no \[tool.bricks\] name"):
        library.describe(copy)


def test_two_runs_write_the_same_bytes_with_sorted_keys(tmp_path, capsys):
    for out in ("a.json", "b.json"):
        library.main([str(LIBRARY), "--browser", "-o", str(tmp_path / out)])
    text = (tmp_path / "a.json").read_text()
    assert text == (tmp_path / "b.json").read_text()
    assert text == json.dumps(json.loads(text), sort_keys=True, indent=2) + "\n"
    assert capsys.readouterr().err.splitlines() == ["shapes: 2 bricks", "shapes: 2 bricks"]


def test_describes_a_workspace_kept_as_a_repo_by_the_app(tmp_path):
    # The single-user app's workspace in a folder: its own library, named in pyproject.toml,
    # whose package holds its bricks, beside dagboards, data and the app's files, none of them bricks
    files = {
        "pyproject.toml": '[project]\nname = "notes"\nversion = "0.1.0"\n\n[tool.bricks]\nname = "notes"\nbrowser-exclude = []\n',
        "notes/__init__.py": "",
        "notes/double.py": "def handle(x: float = 2) -> float:\n    return 2 * x\n",
        "notes/rates/__init__.py": "",
        "notes/rates/spread.py": "from notes import _shared\n\n\ndef handle(a: float, b: float) -> float:\n    return _shared.gap(a, b)\n",
        "notes/_shared.py": "def gap(a, b):\n    return a - b\n",
        "dagboards/Rates.dgb": '{"format": "dgb/1", "title": "Rates"}\n',
        "data/handle.py": "def handle(x):\n    return x\n",
        ".dagboard/lock.json": '{"format": 2}\n',
        ".gitignore": ".dagboard/snapshots/\nconflicts/\n",
        "README.md": "# Dagboards\n",
    }
    for path, text in files.items():
        (tmp_path / path).parent.mkdir(parents=True, exist_ok=True)
        (tmp_path / path).write_text(text)
    try:
        described = library.describe(tmp_path, browser=True)
    finally:
        for name in [n for n in sys.modules if n == "notes" or n.startswith("notes.")]:
            del sys.modules[name]
        for name in [n for n in importer._modules_store if n.startswith("notes.")]:
            del importer._modules_store[name]
    assert {k: v for k, v in described.items() if k != "bricks"} == {
        "name": "notes", "package": "notes", "distribution": "notes", "version": "0.1.0",
    }
    assert [b["path"] for b in described["bricks"]] == ["double", "rates.spread"]
    assert described["bricks"][1]["info"]["code"] == files["notes/rates/spread.py"]
