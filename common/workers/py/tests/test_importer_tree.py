"""The importer loads a library's bundle, a tree of modules unpacked in a folder, as faasd-worker runs it: folder first on sys.path, so that a brick imports its siblings, and each brick by its module path."""

import sys
import types

import pytest

import bridge_core.importer as importer

RATES = "RATE = 0.25\n"
GREET = (
    "import rates\n\n\n"
    'def handle(name: str) -> str:\n    """Says hello."""\n    return f"Hello, {name}, at {rates.RATE}"\n'
)
OPTIONS = (
    "from pricing import fees\n\n\n"
    "def handle(price: float) -> float:\n    return price + fees.FEE\n"
)
TREE = {
    "rates.py": RATES,
    "greet.py": GREET,
    "pricing/fees.py": "FEE = 2.0\n",
    "pricing/options.py": OPTIONS,
    # left out: tests, private modules and folders, and names that aren't module names
    "test_greet.py": GREET,
    "greet_test.py": GREET,
    "_private.py": GREET,
    "_internal/hidden.py": GREET,
    ".venv/site.py": GREET,
    "my-lib/greet.py": GREET,
    "greet.v2.py": GREET,
    "notes.txt": GREET,
}


def write(folder, files):
    for path, source in files.items():
        (folder / path).parent.mkdir(parents=True, exist_ok=True)
        (folder / path).write_text(source)
    return folder


@pytest.fixture(autouse=True)
def process_state():
    """Puts back the sys.path, sys.modules and library that a tree's import changes."""
    path, modules, store = list(sys.path), dict(sys.modules), dict(importer._modules_store)
    yield
    sys.path[:] = path
    for name in [name for name in sys.modules if name not in modules]:
        del sys.modules[name]
    sys.modules.update(modules)
    importer._modules_store.clear()
    importer._modules_store.update(store)


def test_imports_a_tree_whose_bricks_import_their_siblings(tmp_path):
    folder = write(tmp_path, TREE)

    bricks, failed = importer.import_tree(str(folder))

    assert failed == {}
    assert sorted(bricks) == ["greet", "pricing.options"]
    greet, meta = bricks["greet"]
    assert greet.handle("Ada") == "Hello, Ada, at 0.25"
    assert meta.doc == "Says hello."
    assert [i.name for i in meta.inputs] == ["name"]
    options, _ = bricks["pricing.options"]
    assert options.handle(1.0) == 3.0
    assert sys.path[0] == str(folder)
    assert sys.modules["rates"].__file__ == str(folder / "rates.py")


def test_lists_the_bricks_of_a_tree(tmp_path):
    folder = write(tmp_path, TREE)

    assert importer.list_tree_bricks(str(folder)) == ["greet", "pricing.options"]


def test_a_trees_modules_come_before_the_hosts_library(tmp_path):
    # the host imported its library, whose shapes package the tree has too
    library = types.ModuleType("shapes.volume")
    exec("def handle() -> str:\n    return 'the library'\n", library.__dict__)
    importer.save_module(library, None)
    sys.modules["shapes"] = types.ModuleType("shapes")
    sys.modules["shapes.helpers"] = types.ModuleType("shapes.helpers")
    folder = write(tmp_path, {
        "shapes/helpers.py": "WHOSE = 'the tree'\n",
        "shapes/volume.py": "from shapes import helpers\n\n\ndef handle() -> str:\n    return helpers.WHOSE\n",
    })

    bricks, failed = importer.import_tree(str(folder))

    assert failed == {}
    volume, _ = bricks["shapes.volume"]
    assert volume.handle() == "the tree"
    assert sys.modules["shapes.volume"] is volume


def test_leaves_other_modules_of_the_same_name_imported(tmp_path):
    # rates isn't the host library's, so the module imported under its name stays
    imported = types.ModuleType("rates")
    imported.RATE = "imported"
    sys.modules["rates"] = imported
    folder = write(tmp_path, {"rates.py": RATES, "greet.py": GREET})

    bricks, _ = importer.import_tree(str(folder))

    greet, _ = bricks["greet"]
    assert greet.handle("Ada") == "Hello, Ada, at imported"


def test_names_the_modules_that_fail_to_import(tmp_path):
    folder = write(tmp_path, {
        "greet.py": GREET,
        "rates.py": RATES,
        "missing.py": "import not_a_module_anywhere\n\n\ndef handle():\n    pass\n",
        "raising.py": "raise ValueError('no config')\n\n\ndef handle():\n    pass\n",
    })

    bricks, failed = importer.import_tree(str(folder))

    assert sorted(bricks) == ["greet"]
    assert failed == {
        "missing": "ModuleNotFoundError: No module named 'not_a_module_anywhere'",
        "raising": "ValueError: no config",
    }


def test_a_tree_without_bricks(tmp_path):
    folder = write(tmp_path, {"rates.py": RATES, "README.md": "# rates\n"})

    assert importer.import_tree(str(folder)) == ({}, {})
