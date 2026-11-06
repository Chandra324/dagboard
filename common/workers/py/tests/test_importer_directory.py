"""The importer loads a library's bricks from a folder, as faasd-worker loads one when it starts and
as the Pyodide workers will: each brick by its module path, after the bricks it imports, which
modulefinder finds."""

import sys

import pytest

import bridge_core.importer as importer

AREA = "def handle(w: float, h: float) -> float:\n    return w * h\n"
# os.walk lists shapes/ before shapes/flat/, so only the dependency puts area first
VOLUME = (
    "from shapes.flat.area import handle as area\n\n\n"
    "def handle(w: float, h: float, d: float) -> float:\n    return area(w, h) * d\n"
)
LIBRARY = {
    "shapes/__init__.py": "",
    "shapes/volume.py": VOLUME,
    "shapes/flat/__init__.py": "",
    "shapes/flat/area.py": AREA,
}


@pytest.fixture
def library(tmp_path):
    for path, source in LIBRARY.items():
        (tmp_path / path).parent.mkdir(parents=True, exist_ok=True)
        (tmp_path / path).write_text(source)
    yield tmp_path
    for name in [n for n in sys.modules if n == "shapes" or n.startswith("shapes.")]:
        del sys.modules[name]
    for name in [n for n in importer._modules_store if n.startswith("shapes.")]:
        del importer._modules_store[name]


def test_finds_the_bricks_a_brick_imports(library):
    deps = importer.find_module_deps("shapes.volume", str(library / "shapes" / "volume.py"))
    assert "shapes.flat.area" in deps


def test_imports_a_library_from_a_folder(library):
    modules = importer.import_modules_from_directory(str(library), include_code=True)
    assert sorted(modules) == ["shapes.flat.area", "shapes.volume"]

    volume, meta, code = importer.find_function("shapes.volume")
    assert volume(2.0, 3.0, 4.0) == 24.0
    assert [i.name for i in meta.inputs] == ["w", "h", "d"]
    assert code == VOLUME
    # area was imported first, so volume calls the brick the importer saved, not a second copy
    area, _, _ = importer.find_function("shapes.flat.area")
    assert sys.modules["shapes.volume"].area is area
