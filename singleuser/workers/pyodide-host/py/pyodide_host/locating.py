"""Modules found on sys.path without importing them, and the imports that a brick's code reaches
through them: the modules it imports, and those they import from their own package, such as a
library brick's helpers. A library and its dependencies are Pyodide packages, loaded when a brick
first imports them, so their modules import packages that the brick's own code doesn't name."""

import importlib.machinery
import sys
from importlib.machinery import ModuleSpec

from pyodide_host.parsing import imported

# The most modules reached() reads for one call: a library's, which is far fewer
MAX_MODULES = 1000


def source_of(spec: ModuleSpec) -> str | None:
    """A module's source, or None when it has none, such as a precompiled one."""
    try:
        return spec.loader.get_source(spec.name)
    except (AttributeError, ImportError, OSError):
        return None


def locate(name: str, found: dict[str, ModuleSpec | None]) -> ModuleSpec | None:
    """The spec of module `name` on sys.path, found without importing it or its packages, or None.
    `found` remembers the specs located so far."""
    if name not in found:
        parent = name.rpartition(".")[0]
        path = None
        if parent in sys.modules:
            path = getattr(sys.modules[parent], "__path__", None)
        elif parent:
            spec = locate(parent, found)
            path = None if spec is None else spec.submodule_search_locations
        try:
            found[name] = None if parent and path is None else importlib.machinery.PathFinder.find_spec(name, path)
        except (ImportError, ValueError):
            found[name] = None
    return found[name]


def reached(code: str) -> dict[tuple[str, str | None], bool]:
    """The top-level names that `code` imports, and that the modules it reaches import, read from
    their sources: the modules `code` imports, and those they import from their own package, such
    as a library brick's helpers. A module that is imported already, in the standard library, or
    with no source, such as a precompiled Pyodide package, isn't read. Each name comes with the
    top-level package whose module imports it, or None for `code`, and maps to whether every import
    of it is guarded: by the code itself, or by a guarded import of the module that imports it."""
    names: dict[tuple[str, str | None], bool] = {}
    read: set[str] = set()
    found: dict[str, ModuleSpec | None] = {}
    todo: list[tuple[str, str | None, str | None, bool]] = [(code, None, None, False)]
    while todo and len(read) < MAX_MODULES:
        source, package, within, outer = todo.pop()
        for module, guarded in imported(source, package):
            guarded = guarded or outer
            top = module.partition(".")[0]
            names[(top, within)] = names.get((top, within), True) and guarded
            if top in sys.stdlib_module_names or within not in (None, top):
                continue
            parts = module.split(".")
            for name in (".".join(parts[: i + 1]) for i in range(len(parts))):
                if name in read or name in sys.modules:
                    continue
                read.add(name)
                spec = locate(name, found)
                text = None if spec is None else source_of(spec)
                if text:
                    is_package = spec.submodule_search_locations is not None
                    todo.append((text, name if is_package else name.rpartition(".")[0], top, guarded))
    return names
