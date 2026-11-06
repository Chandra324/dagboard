"""What a module's source imports, read from its syntax tree without running it: its import
statements, each with whether the code guards it, and the optional packages that pandas' features
in it import when they run."""

import ast
import importlib.util
from collections.abc import Iterator

# pandas' features that import an optional package of the environment when they run, by what
# names them in the code, so the worker loads the package before the call: pandas imports it inside
# the call, where the worker can't see it, and then fails with advice to pip install it.
# The engine that pd.read_excel names python-calamine by
_PANDAS_CALAMINE = {"calamine": "python_calamine"}
# The keyword that makes a rolling window weighted, by scipy.signal.windows
_PANDAS_WIN_TYPE = "win_type"
# The methods that hand interpolate, corr and corrwith to SciPy, as pandas lists them
_PANDAS_SCIPY_METHODS = {
    "interpolate": {
        "nearest", "zero", "slinear", "quadratic", "cubic", "barycentric", "krogh", "spline", "polynomial",
        "from_derivatives", "piecewise_polynomial", "pchip", "akima", "cubicspline",
    },
    "corr": {"kendall"},
    "corrwith": {"kendall"},
}

# What an except clause catches when it catches a failed import: ModuleNotFoundError and its bases
_IMPORT_ERRORS = {"ModuleNotFoundError", "ImportError", "Exception", "BaseException"}


def pandas_needs(tree: ast.AST) -> set[str]:
    """The optional packages that pandas' features in `tree` import when they run, by their
    top-level modules: python-calamine for read_excel's calamine engine, and scipy for weighted
    rolling windows and the methods of interpolate and corr that SciPy gives. Read from the
    keywords and the strings the code holds, so the same code always loads the same packages.
    pandas' pyarrow features aren't among them: pandas decides at its own import, before any
    brick runs, that pyarrow is missing, and loading it later doesn't change that."""
    needs = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Constant) and isinstance(node.value, str) and node.value in _PANDAS_CALAMINE:
            needs.add(_PANDAS_CALAMINE[node.value])
        elif isinstance(node, ast.Call):
            if any(keyword.arg == _PANDAS_WIN_TYPE for keyword in node.keywords):
                needs.add("scipy")
            methods = _PANDAS_SCIPY_METHODS.get(node.func.attr) if isinstance(node.func, ast.Attribute) else None
            if methods is not None:
                given = [keyword.value for keyword in node.keywords if keyword.arg == "method"] + node.args[:1]
                if any(isinstance(value, ast.Constant) and value.value in methods for value in given):
                    needs.add("scipy")
    return needs


def imported(source: str, package: str | None) -> list[tuple[str, bool]]:
    """The modules `source` imports, by full name, with relative imports resolved from `package`,
    each with whether the code guards it (guarded_imports). For `from m import a`, both m and m.a,
    since a may be a module. The packages that pandas' features in it import when they run
    (pandas_needs) come as guarded imports: they load where the environment lets the code import
    them, and never refuse it."""
    try:
        tree = ast.parse(source)
    except (SyntaxError, ValueError):
        return []
    names = [(module, True) for module in sorted(pandas_needs(tree))]
    for node, guarded in guarded_imports(tree, False):
        if isinstance(node, ast.Import):
            names.extend((alias.name, guarded) for alias in node.names)
        else:
            base = node.module or ""
            if node.level:
                try:
                    base = importlib.util.resolve_name("." * node.level + base, package)
                except (ImportError, ValueError):
                    continue
            names.append((base, guarded))
            names.extend((f"{base}.{alias.name}", guarded) for alias in node.names if alias.name != "*")
    return names


def guarded_imports(node: ast.AST, guarded: bool) -> Iterator[tuple[ast.Import | ast.ImportFrom, bool]]:
    """The import statements under `node`, each with whether the code guards it: in the body
    of a try whose handlers catch a failed import, or under `if TYPE_CHECKING:`, which never runs.
    Such an import doesn't fail the call when the environment refuses it: at run time, it raises
    ModuleNotFoundError for the code's own except, as in CPython."""
    if isinstance(node, (ast.Import, ast.ImportFrom)):
        yield node, guarded
        return
    if isinstance(node, (ast.Try, getattr(ast, "TryStar", ast.Try))):
        catches = any(_catches_import_error(handler.type) for handler in node.handlers)
        for child in node.body:
            yield from guarded_imports(child, guarded or catches)
        for child in [*node.handlers, *node.orelse, *node.finalbody]:
            yield from guarded_imports(child, guarded)
        return
    if isinstance(node, ast.If) and _is_type_checking(node.test):
        for child in node.body:
            yield from guarded_imports(child, True)
        for child in node.orelse:
            yield from guarded_imports(child, guarded)
        return
    for child in ast.iter_child_nodes(node):
        yield from guarded_imports(child, guarded)


def _catches_import_error(kind: ast.expr | None) -> bool:
    """Whether an except clause of `kind`, its expression or None for a bare except, catches
    ModuleNotFoundError."""
    if kind is None:
        return True
    if isinstance(kind, ast.Tuple):
        return any(_catches_import_error(element) for element in kind.elts)
    name = kind.attr if isinstance(kind, ast.Attribute) else getattr(kind, "id", None)
    return name in _IMPORT_ERRORS


def _is_type_checking(test: ast.expr) -> bool:
    """Whether an if's test is TYPE_CHECKING or typing.TYPE_CHECKING, which is False at run time."""
    return (isinstance(test, ast.Name) and test.id == "TYPE_CHECKING") or (
        isinstance(test, ast.Attribute) and test.attr == "TYPE_CHECKING"
    )
