"""Reads a project uploaded as a zip, with the standard library only and
without running or importing any of it.

analyze(filename, data) gives the project's overview, valid against
common/contracts/ai/project-analysis.json: each file with its kind, size and title, whether it's an
entry point or a test, the project's modules it imports, the packages it imports and the files its
code names, then the packages the requirements files list and what was left out. An Excel workbook
whose cells hold formulas is a workbook to convert, as one uploaded alone is, and one with
none a data file. Each file the code reads, other than code, is named where the import puts it in
the workspace's data files. member(filename, data, path) gives one of its files, to analyse
or read as a file uploaded alone.

It bounds what it unpacks, and leaves out what a project doesn't need, which is never read: hidden
files and folders, such as .git and .env, caches, virtual environments, compiled files and links.
"""
import ast
import hashlib
import io
import posixpath
import re
import sys
import tomllib
import zipfile
import zlib

from bridge_core.analysis import magics, module, notebook, sheet, xlsx

SCHEMA_VERSION = 1
# The largest zip, and the largest file in it that's read, as for a file uploaded alone
MAX_SIZE = notebook.MAX_SIZE
# The most files a project holds once what it doesn't need is left out, and the most they unpack to
MAX_FILES = 200
MAX_UNPACKED = 100 * 1024 * 1024
# The longest title kept, in characters, and the longest text literal read as a path
MAX_TITLE = 200
MAX_PATH = 260

DATA_EXTENSIONS = {
    ".csv", ".tsv", ".json", ".jsonl", ".ndjson", ".parquet", ".feather", ".arrow", ".xlsx", ".xlsm", ".xls",
    ".ods", ".h5", ".hdf5", ".pkl", ".pickle", ".npy", ".npz", ".sqlite", ".db", ".dat", ".xml", ".geojson",
}
TEXT_EXTENSIONS = {
    ".md", ".rst", ".txt", ".toml", ".cfg", ".ini", ".yaml", ".yml", ".sh", ".bat", ".sql", ".r", ".jl",
    ".js", ".ts", ".html", ".css", ".tex",
}
TEXT_NAMES = {"readme", "license", "licence", "makefile", "dockerfile", "procfile", "pipfile", "notice", "authors"}
# Folders of generated files, as an .egg-info folder is, and of installed packages, as a folder
# holding pyvenv.cfg is
GENERATED_FOLDERS = {"__pycache__", "__MACOSX", "node_modules"}
ENVIRONMENT_FOLDERS = {"venv", "virtualenv", "site-packages", "conda-meta"}
COMPILED_EXTENSIONS = {".pyc", ".pyo", ".pyd", ".so", ".dll", ".dylib", ".exe", ".o", ".a", ".class", ".whl", ".egg"}
# The reasons a file is left out, as project-analysis.json names them, with what each means
REASONS = {
    "hidden": "a hidden file or folder",
    "generated": "a generated file",
    "environment": "an installed package or virtual environment",
    "compiled": "a compiled file",
    "link": "a symbolic link",
    "encrypted": "encrypted",
    "unsafe-path": "a path outside the project",
    "duplicate": "a second file with the same path",
}
REQUIREMENTS = re.compile(r"(?:^|/)requirements[\w.-]*\.txt$|(?:^|/)requirements/[\w.-]+\.txt$", re.IGNORECASE)
REQUIREMENT_NAME = re.compile(r"[A-Za-z0-9](?:[A-Za-z0-9._-]*[A-Za-z0-9])?")
# A requirement given as a URL (https://…, git+https://…, file:///…), the name its #egg= gives, and a wheel's or sdist's name
REQUIREMENT_URL = re.compile(r"[A-Za-z][A-Za-z0-9+.-]*://")
EGG = re.compile(r"[#&]egg=([A-Za-z0-9](?:[A-Za-z0-9._-]*[A-Za-z0-9])?)")
ARCHIVE_NAME = re.compile(r"([A-Za-z0-9][A-Za-z0-9._-]*?)-[0-9][^/]*\.(?:whl|tar\.gz|tar\.bz2|zip)")
DRIVE = re.compile(r"^[A-Za-z]:")
TEST = re.compile(r"(?:^|/)(?:tests?/|test_[^/]*\.py$|[^/]*_test\.py$|conftest\.py$)")
# A symbolic link's mode, in a zip entry's external attributes made on Unix
LINK = 0o120000
# The kinds of the project's code, and the compressions a data file is unpacked from in the browser too
CODE = ("notebook", "module")
UNPACKED = (zipfile.ZIP_STORED, zipfile.ZIP_DEFLATED)


class ProjectError(ValueError):
    """The zip can't be read as a project, or a file of it can't be read. The message says why, for the user."""


class Project:
    """A project's zip: the files it keeps, by path, in order, and the ones it leaves out, by path, with why."""

    def __init__(self, filename, data):
        self.filename = filename
        if len(data) > MAX_SIZE:
            raise ProjectError(f"{filename} is {len(data) / 2**20:.1f} MB, over the {MAX_SIZE // 2**20} MB a zip can be")
        try:
            self.zip = zipfile.ZipFile(io.BytesIO(data))
            infos = self.zip.infolist()
        except (zipfile.BadZipFile, zipfile.LargeZipFile, ValueError, EOFError, OSError):
            raise ProjectError(f"{filename} isn't a zip that can be read") from None
        entries = []
        self.left_out = {}
        for info in infos:
            if info.is_dir():
                continue
            raw = info.filename.replace("\\", "/")
            parts = [p for p in raw.split("/") if p not in ("", ".")]
            if raw.startswith("/") or DRIVE.match(raw) or ".." in parts:
                self.left_out[raw] = ("unsafe-path", raw)
            elif parts:
                entries.append(("/".join(parts), parts, info))
        environments = {posixpath.dirname(path) for path, parts, _ in entries if parts[-1] == "pyvenv.cfg"}
        files = {}
        for path, parts, info in entries:
            reason, where = left_out(path, parts, info, environments)
            if reason is None and path in files:
                reason, where = "duplicate", path
            if reason is None:
                files[path] = info
            else:
                self.left_out[path] = (reason, where)
        self.files = dict(sorted(files.items()))
        if len(self.files) > MAX_FILES:
            raise ProjectError(
                f"{filename} holds {len(self.files)} files, leaving out hidden, generated and compiled ones, over the "
                f"{MAX_FILES} a project can hold: zip only the project's code and the data it reads"
            )
        self.unpacked = sum(info.file_size for info in self.files.values())
        if self.unpacked > MAX_UNPACKED:
            raise ProjectError(
                f"{filename} unpacks to {self.unpacked / 2**20:.1f} MB, over the {MAX_UNPACKED // 2**20} MB a project can: "
                "zip only the project's code and the data it reads"
            )

    def read(self, path):
        """A kept file's bytes. Raises ProjectError for one the project doesn't keep, over MAX_SIZE, or that can't be unpacked."""
        name = f"{self.filename}/{path}"
        info = self.files.get(path)
        if info is None:
            if path in self.left_out:
                raise ProjectError(f"{name} is left out of the project, as {REASONS[self.left_out[path][0]]}, so it isn't read")
            raise ProjectError(f"{self.filename} has no file {path}")
        if info.file_size > MAX_SIZE:
            raise ProjectError(f"{name} is {info.file_size / 2**20:.1f} MB, over the {MAX_SIZE // 2**20} MB a file can be")
        try:
            return self.zip.read(info)
        except (NotImplementedError, RuntimeError):
            # Such as LZMA, whose module Pyodide doesn't load
            raise ProjectError(f"{name} is compressed in a way that can't be read here: zip it again with the usual compression") from None
        except (zipfile.BadZipFile, EOFError, OSError, zlib.error):
            raise ProjectError(f"{name} can't be unpacked: the zip is damaged") from None


def left_out(path, parts, info, environments):
    """Why a file is left out, and the file or folder that is, or (None, None) when it's kept."""
    for i, part in enumerate(parts):
        folder = "/".join(parts[: i + 1])
        where = folder if i == len(parts) - 1 else folder + "/"
        if part.startswith("."):
            return "hidden", where
        if i < len(parts) - 1 and (part in GENERATED_FOLDERS or part.endswith(".egg-info")):
            return "generated", where
        if i < len(parts) - 1 and (part in ENVIRONMENT_FOLDERS or folder in environments):
            return "environment", where
    if (info.external_attr >> 16) & 0o170000 == LINK:
        return "link", path
    if posixpath.splitext(path)[1].lower() in COMPILED_EXTENSIONS:
        return "compiled", path
    if info.flag_bits & 0x1:
        return "encrypted", path
    return None, None


def member(filename, data, path):
    """One of a project's files: its name, `<zip>/<path>`, and its bytes, to analyse or read as a
    file uploaded alone. Raises ProjectError for a file the project doesn't keep, or that can't be read."""
    path = "/".join(p for p in path.replace("\\", "/").split("/") if p not in ("", "."))
    return f"{filename}/{path}", Project(filename, bytes(data)).read(path)


def analyze(filename, data):
    """A project's overview, from its zip's name and bytes. Raises ProjectError for a zip it can't read."""
    data = bytes(data)
    project = Project(filename, data)
    paths = set(project.files)
    found = {}
    requirements = []
    for path, info in project.files.items():
        kind = kind_of(path)
        entry = {
            "path": path, "kind": kind, "size": info.file_size, "title": None, "entry": False, "test": bool(TEST.search(path)),
            "imports": [], "importedBy": [], "packages": [], "reads": [], "dataFile": None, "issue": None,
        }
        found[path] = entry
        if sheet.is_workbook(path):
            read_workbook(entry, f"{filename}/{path}", project)
            continue
        extension = posixpath.splitext(path)[1].lower()
        described = extension in (".md", ".rst") or posixpath.basename(path).lower().startswith("readme")
        lists = REQUIREMENTS.search(path) or posixpath.basename(path) == "pyproject.toml"
        if kind not in ("notebook", "module") and not described and not lists:
            continue
        try:
            content = project.read(path)
        except ProjectError as err:
            entry["issue"] = str(err)
            continue
        if kind == "notebook":
            read_notebook(entry, f"{filename}/{path}", content)
        elif kind == "module":
            read_module(entry, f"{filename}/{path}", content)
        elif described:
            entry["title"] = title_of(next(iter(notebook.headings(text_of(content))), None))
        else:
            requirements += requirements_of(path, text_of(content))
    for entry in found.values():
        imported, packages = set(), set()
        for name, names, level in entry.pop("_imports", []):
            targets, package = resolve(entry["path"], name, names, level, paths)
            imported.update(targets)
            if package:
                packages.add(package)
        for target in entry.pop("_runs", []):
            imported.update(t for t in (target, f"{target}.py") if t in paths)
        imported.discard(entry["path"])
        entry["imports"] = sorted(imported)
        entry["packages"] = sorted(packages)
        entry["reads"] = sorted(reads(entry["path"], entry.pop("_literals", ()), paths) - imported)
        for target in imported:
            found[target]["importedBy"].append(entry["path"])
    files = list(found.values())
    for entry in files:
        entry["importedBy"].sort()
    tops = {path.split("/")[0] for path in paths}
    root = f"{next(iter(tops))}/" if len(tops) == 1 and all("/" in path for path in paths) else ""
    name_data_files(files, filename, root, project)
    skipped = {}
    for reason, where in project.left_out.values():
        skipped[where, reason] = skipped.get((where, reason), 0) + 1
    return {
        "schemaVersion": SCHEMA_VERSION,
        "source": {
            "name": filename,
            "size": len(data),
            "sha256": hashlib.sha256(data).hexdigest(),
            "files": len(files),
            "unpacked": project.unpacked,
        },
        "root": root,
        "files": files,
        "packages": sorted({p for entry in files for p in entry["packages"]}),
        "requirements": requirements,
        "skipped": [{"path": where, "reason": reason, "files": count} for (where, reason), count in sorted(skipped.items())],
    }


def name_data_files(files, filename, root, project):
    """Names each file that the project's code reads, other than its code, where the import puts it
    in the workspace's data files, for its bricks to read: under the zip's name, at its path
    in the project without the project's own folder, such as sales_project/data/orders.csv, as a
    workbook's tables go under the workbook's name. A file over MAX_SIZE, one compressed in a way
    that can't be unpacked everywhere, or one whose name is another's once made safe, gets none."""
    read = {path for entry in files if entry["kind"] in CODE for path in entry["reads"]}
    stem = safe(posixpath.basename(filename).rsplit(".", 1)[0], "project")
    used = set()
    for entry in files:
        path = entry["path"]
        if path not in read or entry["kind"] in CODE or entry["size"] > MAX_SIZE or project.files[path].compress_type not in UNPACKED:
            continue
        data_file = "/".join([stem, *(safe(part, "data") for part in path[len(root):].split("/"))])
        if data_file.upper() not in used:
            used.add(data_file.upper())
            entry["dataFile"] = data_file


def safe(name, otherwise):
    """A part of a data file's path, with the characters a workbook's table names keep."""
    return sheet.SAFE_NAME.sub("_", name).strip(" .") or otherwise


def kind_of(path):
    """A file's kind, from its name: notebook, module, data, text or other. A workbook is data
    until read_workbook finds formulas in it."""
    name = posixpath.basename(path).lower()
    extension = posixpath.splitext(name)[1]
    if extension == ".ipynb":
        return "notebook"
    if extension == ".py":
        return "module"
    if extension in DATA_EXTENSIONS:
        return "data"
    if extension in TEXT_EXTENSIONS or (extension == "" and name in TEXT_NAMES) or name.split(".")[0] in TEXT_NAMES:
        return "text"
    return "other"


def read_workbook(entry, name, project):
    """Makes a workbook whose cells hold formulas one to convert, an entry point unless it's a
    test's, and leaves one with none a data file."""
    try:
        if xlsx.has_formulas(name, project.read(entry["path"])):
            entry["kind"] = "workbook"
            entry["entry"] = not entry["test"]
    except (ProjectError, xlsx.WorkbookError) as err:
        entry["issue"] = str(err)


def read_notebook(entry, name, data):
    """Reads a notebook's title, imports, the files its %run magics run and its text literals into its entry."""
    entry["entry"] = not entry["test"]
    try:
        cells = notebook.read(name, data)[1]
    except notebook.NotebookError as err:
        entry["issue"] = str(err)
        return
    code = Code()
    for cell in cells:
        if cell.kind == "markdown" and entry["title"] is None:
            entry["title"] = title_of(next(iter(notebook.headings(cell.source)), None))
        if cell.kind != "code":
            continue
        blanked = magics.blank(cell.source)
        for found in blanked.magics:
            if found["kind"] == "line-magic" and found["name"] == "run":
                words = [w for w in found["text"].split()[1:] if not w.startswith("-")]
                if words:
                    code.runs.append(posixpath.normpath(posixpath.join(posixpath.dirname(entry["path"]), words[0].strip("'\""))))
        if blanked.unsupported is None:
            code.read(blanked.code)
    if code.unparsed:
        entry["issue"] = f"{code.unparsed} of its cells don't parse as Python, so what they import isn't known"
    code.into(entry)


def read_module(entry, name, data):
    """Reads a module's title, imports, text literals and whether it runs as a script into its entry."""
    try:
        text = module.read(name, data)[1]
    except module.ModuleError as err:
        entry["issue"] = str(err)
        return
    code = Code()
    tree = code.read(text)
    if tree is None:
        entry["issue"] = "It doesn't parse as Python, so what it imports isn't known"
        return
    entry["title"] = title_of((ast.get_docstring(tree) or "").strip().split("\n")[0] or None)
    entry["entry"] = not entry["test"] and (posixpath.basename(entry["path"]) == "__main__.py" or any(map(runs, tree.body)))
    code.into(entry)


def runs(statement):
    """Whether a top-level statement runs something when the module runs, as a script's do: its
    main block, a call, or a loop or a with block."""
    if module.is_main(statement):
        return True
    if isinstance(statement, ast.Expr):
        return isinstance(statement.value, (ast.Call, ast.Await))
    return isinstance(statement, (ast.For, ast.AsyncFor, ast.While, ast.With, ast.AsyncWith))


class Code:
    """What a file's code imports, as (module, names, level), the files it runs, its text literals,
    and how many of its parts didn't parse."""

    def __init__(self):
        self.imports = []
        self.runs = []
        self.literals = set()
        self.unparsed = 0

    def read(self, source):
        """Reads one part of the code, and gives its syntax tree, or None when it doesn't parse."""
        # Imported here, since the package imports this module first
        from bridge_core.analysis import parse

        tree = parse(source)
        if tree is None:
            self.unparsed += 1
            return None
        for node in ast.walk(tree):
            if isinstance(node, ast.Import):
                self.imports += [(alias.name, [], 0) for alias in node.names]
            elif isinstance(node, ast.ImportFrom):
                self.imports.append((node.module or "", [alias.name for alias in node.names if alias.name != "*"], node.level))
            elif isinstance(node, ast.Constant) and isinstance(node.value, str) and 0 < len(node.value) <= MAX_PATH:
                self.literals.add(node.value)
        return tree

    def into(self, entry):
        entry["_imports"], entry["_runs"], entry["_literals"] = self.imports, self.runs, self.literals


def resolve(importer, name, names, level, paths):
    """The project's files an import reaches, and the top-level module it names when that is neither
    the project's nor the standard library's, or None. A relative import is resolved from the
    importer's package. An absolute one is looked for from the importer's folder up, as running it
    from there would find it, and in a src folder on the way."""
    here = posixpath.dirname(importer)
    if level:
        for _ in range(level - 1):
            here = posixpath.dirname(here)
        targets = [t for t in (find(here, f"{name}.{n}" if name else n, paths) for n in names) if t]
        if not targets:
            targets = [t for t in [find(here, name, paths) if name else join(here, "__init__.py")] if t in paths]
        return targets, None
    for root in roots(here, paths):
        target = find(root, name, paths)
        if target is None and not is_package(join(root, name.replace(".", "/")), paths):
            continue
        subs = [t for t in (find(root, f"{name}.{n}", paths) for n in names) if t]
        return subs or ([target] if target else []), None
    top = name.split(".")[0]
    return [], None if top in sys.stdlib_module_names or top == "" else top


def roots(here, paths):
    """The folders an absolute import is looked for from: the importer's folder and each one above
    it, nearest first, each followed by its src folder when it has one."""
    found = []
    while True:
        found.append(here)
        if any(p.startswith(join(here, "src") + "/") for p in paths):
            found.append(join(here, "src"))
        if here == "":
            return found
        here = posixpath.dirname(here)


def find(root, name, paths):
    """The file a dotted module name is, from a folder: its module or its package's __init__.py, or None."""
    relative = name.replace(".", "/")
    for candidate in (join(root, f"{relative}.py"), join(root, relative, "__init__.py")):
        if candidate in paths:
            return candidate
    return None


def is_package(folder, paths):
    """Whether a folder holds modules, as a namespace package with no __init__.py does."""
    return any(p.startswith(folder + "/") and p.endswith(".py") for p in paths)


def join(*parts):
    return posixpath.join(*[p for p in parts if p])


def reads(importer, literals, paths):
    """The project's files that a file's text literals name by their path, from the project's folder
    or the file's own, such as "data/orders.csv" for sales/data/orders.csv."""
    here = posixpath.dirname(importer)
    found = set()
    for literal in literals:
        text = literal.strip().replace("\\", "/")
        while text.startswith("./"):
            text = text[2:]
        if "\n" in text or "." not in posixpath.basename(text) or text.startswith("/") or "://" in text:
            continue
        near = posixpath.normpath(join(here, text))
        found.update(p for p in paths if p != importer and (p == text or p == near or p.endswith("/" + text)))
    return found


def requirements_of(path, text):
    """The packages a requirements file or a pyproject.toml lists: [{file, name, spec}], in its order."""
    specs = []
    if posixpath.basename(path) == "pyproject.toml":
        try:
            config = tomllib.loads(text)
        except (tomllib.TOMLDecodeError, ValueError):
            return []
        project = config.get("project") if isinstance(config.get("project"), dict) else {}
        specs += [s for s in project.get("dependencies", []) if isinstance(s, str)] if isinstance(project.get("dependencies"), list) else []
        optional = project.get("optional-dependencies") if isinstance(project.get("optional-dependencies"), dict) else {}
        specs += [s for group in optional.values() if isinstance(group, list) for s in group if isinstance(s, str)]
        tool = config.get("tool") if isinstance(config.get("tool"), dict) else {}
        poetry = tool.get("poetry") if isinstance(tool.get("poetry"), dict) else {}
        dependencies = poetry.get("dependencies") if isinstance(poetry.get("dependencies"), dict) else {}
        for name, version in dependencies.items():
            if name.lower() != "python":
                specs.append(f"{name}{version}" if isinstance(version, str) and version[:1] in "<>=!~" else name)
    elif REQUIREMENTS.search(path):
        for line in text.splitlines():
            line = line.split(" #")[0].strip()
            if line and not line.startswith(("#", "-")):
                specs.append(line)
    found = []
    for spec in specs:
        name = requirement_name(spec.strip())
        if name:
            found.append({"file": path, "name": name, "spec": spec.strip()})
    return found


def requirement_name(spec):
    """The package a requirement names, or None for a local path or a URL that names none.

    A URL names its package with #egg=<name>, or with its wheel's or sdist's file name; `name @ url` names name."""
    if REQUIREMENT_URL.match(spec):
        egg = EGG.search(spec)
        if egg:
            return egg.group(1)
        archive = ARCHIVE_NAME.fullmatch(spec.split("#")[0].split("?")[0].rstrip("/").rsplit("/", 1)[-1])
        return archive.group(1) if archive else None
    name = REQUIREMENT_NAME.match(spec)
    if not name or spec[name.end() : name.end() + 1] in ("/", "\\", ":"):
        return None
    return name.group(0)


def text_of(data):
    """A text file's text, with every line break a newline, whatever bytes it holds."""
    return data.decode("utf-8", "replace").replace("\r\n", "\n").replace("\r", "\n")


def title_of(text):
    """A title, on one line and at most MAX_TITLE characters, or None."""
    if not text:
        return None
    text = " ".join(text.split())
    return text if len(text) <= MAX_TITLE else text[: MAX_TITLE - 1].rstrip() + "…"
