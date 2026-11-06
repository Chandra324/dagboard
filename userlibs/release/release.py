"""Releases the default library: the libraries in py/, brickutils and
examples, which always carry one version in their pyproject.toml, the R libraries in r/,
rexamples, which carry it in their DESCRIPTION, and their samples.

    python userlibs/release/release.py build [--out <dir>] [--since <ref>] [--python <exe>] [--unbumped]
    python userlibs/release/release.py r-packages [--out <dir>]
    python userlibs/release/release.py bump [--app <dir>] [--python <exe>] [--node <exe>]
    python userlibs/release/release.py record [--out <file>]
    python userlibs/release/release.py status [--python <exe>] [--node <exe>]
    python userlibs/release/release.py check [--python <exe>] [--node <exe>]
    python userlibs/release/release.py notes [<manifest.json>]

The versions are semver, X.Y.Z, tagged library/vX.Y.Z, since 1.0.0, so that a
major means a brick's API changed. Before it, they were YYYY.M.N, tagged library/YYYY.M.N. Every
calendar release comes before the semver ones: versions are never compared as PEP 440 does, which
sorts 1.0.0 before 2026.10.1.

build writes a release into <dir>, dist/ beside this script by default, which it empties first:
- each Python library's wheel, as the Pyodide host's build makes it: pip wheel --no-deps of its
  folder;
- each R library's source package, <Package>_<Version>.tar.gz, laid out as R CMD build lays
  it out, which tarfile writes with fixed times, owners, modes and order, so that the same files
  always give the same bytes and no R is needed;
- the samples beside py/, as they are: dagboards/, each a .dgb file, and their index.json,
  and answers/, the web answers recorded for them;
- manifest.json: the version, the commit, the previous release, each library's wheel or source
  package with its SHA-256, each sample's file with its SHA-256, and the bricks added, changed and removed since
  the previous release, by brick id, <library>/<module.path>, from the diff.

The previous release is the newest release tag in HEAD's history whose version is older than the
libraries', or <ref> with --since. A brick changed when its module, or a module of its
library that it imports, changed; data files and tests change no brick. An R brick, a file in its
library's inst/bricks/, changed when its file did, or the package code in R/ that the hosts attach
before it runs. When the bricks changed since the release tagged with the libraries' own version,
build refuses and says how to bump it, unless --unbumped, which builds them under that version
anyway.

bump sets every library's version to the release after the newest tag, by what changed since it,
and records it: the next major when a brick was removed or its API broke; the next minor when one
was added or its API only grew; the next patch when only bricks' code changed; and none when no
brick changed, as when only samples or data did. The first after a calendar release, or none, is
1.0.0. A brick's API is its inputs and outputs, which the Pyodide host's build/release-api.ts
compares with brick-api.ts's releaseApiCheck, from bridge_core.library's description of
the library at the tag and now, or an R brick's roxygen tags, which release-api.ts reads. That
runs only when bricks' code changed since a semver release, in a venv of each Python library's
requirements that --python makes in .build/ here, and needs node, --node, and the workspace's
packages (npm ci). With --app, the Pyodide host's folder, it also sets the libraries'
versions in its src/packages.json and the R libraries' in the webR host's src/libraries.json, beside
it, and copies releases.json to its src/library-releases.json, the app's copies, so that the bump
is complete.

status prints, as JSON, what a release needs next: the libraries' version and its tag,
whether the tag exists, and if it does, the bricks changed since it and the version a bump gives,
which may need the API check, as bump does. An untagged version is a release to tag and publish,
once check passes; a tagged one with changed bricks needs a bump.

check refuses an untagged version smaller than what changed since the newest tag older than it
needs, as bump would choose it: so a minor or patch release removes no brick and changes
no brick's API, and only a major may. bump raises such a version to the one it needs.

r-packages writes only the R libraries' source packages into <dir>, dist/ beside this script by
default, as build does, for the webR host's build, which takes its R libraries from them.

notes prints a release's notes, in Markdown, from its manifest.json, dist/'s by default: the
bricks added, changed and removed since the previous release, the wheels and the samples.

record writes releases.json beside this script: the bricks added, changed and removed in every
release, from the first release tag in HEAD's history to the libraries' version, oldest first, which
the app ships, so that a dagboard built with an older library can say which of its bricks changed
since. It comes from the tags, which CI's shallow clones lack, so it's kept in the repo.

It needs Python 3.11 or later and git, and pip to build the wheels, which fetches hatchling.
"""
import argparse
import ast
import gzip
import hashlib
import io
import json
import os
import re
import shutil
import subprocess
import sys
import tarfile
import tempfile
import tomllib
from pathlib import Path

HERE = Path(__file__).resolve().parent
# The folder of the libraries, each with its pyproject.toml
LIBRARIES = HERE.parent / "py"
# The folder of the R libraries beside it, each an R package with its DESCRIPTION, whose
# bricks are the files in its inst/bricks/ (common/workers/r/src/read-library.ts)
R_LIBRARIES = "r"
# Each language's folder and the file that makes a folder a library of it. A library is in the
# language's folder, py/<name> or r/<name>, or in a folder of its own, beside them, that holds it in
# both languages, <name>/py and <name>/r, as userlibs/examples does with examples and rexamples
LANGUAGES = {"py": "pyproject.toml", R_LIBRARIES: "DESCRIPTION"}
# The time an R source package gives each of its files, 1980-01-01, as a wheel's zip does,
# so that its bytes don't depend on when the files were written
R_PACKAGE_TIME = 315532800
# The webR host's folder beside the Pyodide host's, whose src/libraries.json lists the R libraries
# the R runtime's lock pins
WEBR_HOST = "webr-host"
# The samples' folders beside it: dagboards/, each a .dgb file, with their index.json, and
# answers/, the web answers recorded for them. The release carries their .dgb and .json files.
SAMPLE_FOLDERS = ("dagboards", "answers")

# A release's tag: library/vX.Y.Z, or library/YYYY.M.N for a calendar release
TAG_PREFIX = "library/"
MANIFEST = "manifest.json"
FORMAT = "library-release/1"

# The releases' bricks, which the app ships
RELEASES = HERE / "releases.json"
RELEASES_FORMAT = "library-releases/1"
# Where a release's notes are, on its GitHub release, with {version} for its version as its tag spells it: v1.0.0 for a semver one
NOTES = "https://github.com/micro-quant/dagboard/releases/tag/library/{version}"

# A version as PEP 440 normalizes it, which is how a wheel's file name writes it: X.Y.Z, whose
# major has at most three digits, so that it can't read as a year, or a calendar one, YYYY.M.N, with
# no zero before the month or N, so March is 2026.3.1
SEMVER_VERSION = re.compile(r"^(0|[1-9]\d{0,2})\.(0|[1-9]\d*)\.(0|[1-9]\d*)$")
CALENDAR_VERSION = re.compile(r"^(\d{4})\.([1-9]|1[0-2])\.(0|[1-9]\d*)$")
# A version is (scheme, X, Y, Z), so that the calendar ones come first
CALENDAR, SEMVER = 0, 1
# The first semver release, after the calendar ones
FIRST_SEMVER = (SEMVER, 1, 0, 0)

# What a release changed, which decides its version: MAJOR, MINOR or PATCH
MAJOR, MINOR, PATCH = "major", "minor", "patch"
# How a brick's API changed, as release-api.ts says
BREAKING, COMPATIBLE, SAME = "breaking", "compatible", "same"

# The monorepo, which holds this folder
ROOT = HERE.parents[1]
# The API check, and bridge_core and its *_pb2 modules, which describe a library's bricks
RELEASE_API = ROOT / "singleuser" / "workers" / "pyodide-host" / "build" / "release-api.ts"
BRIDGE_CORE = ROOT / "common" / "workers" / "py"
BRIDGE_CORE_PATH = (BRIDGE_CORE, ROOT / "common" / "contracts" / "shared" / "py")
# Describes the bricks of the library in the folder argv[1] with bridge_core.library, as {<module path>:
# <metadata>}, the metadata with its unpopulated fields, as the API gateway's JSON has them for the
# app's model, whose converters release-api.ts runs. protobuf's JSON, which bridge_core.library
# writes, leaves out a field at its default, such as a Dict's MAP container, which they need.
DESCRIBE = """
import json, sys
from google.protobuf import json_format
import faasd_pb2
from bridge_core import library

def served(metadata):
    message = json_format.ParseDict(metadata, faasd_pb2.FunctionMetadata())
    return json_format.MessageToDict(message, always_print_fields_with_no_presence=True)

bricks = library.describe(sys.argv[1])["bricks"]
json.dump({brick["path"]: served(brick["info"].get("metadata", {})) for brick in bricks}, sys.stdout)
"""
# The venvs that describe the libraries, kept while their requirements are the same
VENVS = HERE / ".build"

# A brick's module defines handle, as bridge_core's importer finds it (common/workers/py)
ENTRYPOINT = re.compile(r"^def\s+handle\(.*\).*\:", re.MULTILINE | re.DOTALL)


class ReleaseError(Exception):
    pass


def parse_version(text):
    """A version as (scheme, X, Y, Z), or None when it's neither X.Y.Z nor YYYY.M.N."""
    for scheme, pattern in ((SEMVER, SEMVER_VERSION), (CALENDAR, CALENDAR_VERSION)):
        match = pattern.match(text)
        if match:
            return (scheme, *(int(part) for part in match.groups()))
    return None


def format_version(version):
    return "%d.%d.%d" % version[1:]


def tag_of(version):
    """A release's tag: library/vX.Y.Z, or library/YYYY.M.N for a calendar one."""
    return TAG_PREFIX + ("v" if version[0] == SEMVER else "") + format_version(version)


def tag_version(tag):
    """The version a release tag names, or None when it isn't one."""
    if not tag.startswith(TAG_PREFIX):
        return None
    name = tag[len(TAG_PREFIX):]
    version = parse_version(name[1:] if name.startswith("v") else name)
    return version if version and tag == tag_of(version) else None


def git(repo, *args, data=None):
    result = subprocess.run(["git", "-C", str(repo), *args], input=data, capture_output=True)
    if result.returncode != 0:
        raise ReleaseError(f"git {' '.join(args)} failed: {result.stderr.decode(errors='replace').strip()}")
    return result.stdout


def git_text(repo, *args):
    return git(repo, *args).decode().strip()


# The libraries


def library_folders(libraries=LIBRARIES):
    """Each library's folder in the folder that holds `libraries`: the Python ones, with a
    pyproject.toml, and then the R ones, with a DESCRIPTION, each by its name, from either
    layout: py/<name> and r/<name>, or <name>/py and <name>/r."""
    root = Path(libraries).parent
    folders = []
    for language, marker in LANGUAGES.items():
        found = [(folder.name, folder) for folder in (root / language).iterdir() if (folder / marker).is_file()] if (root / language).is_dir() else []
        found += [(folder.name, folder / language) for folder in root.iterdir() if folder.name not in LANGUAGES and (folder / language / marker).is_file()]
        folders += [folder for _, folder in sorted(found)]
    return folders


def is_r(folder):
    """Whether the library at `folder` is an R package, with its DESCRIPTION."""
    return (Path(folder) / "DESCRIPTION").is_file()


def python_folders(folders):
    """The Python libraries among `folders`, which have a wheel."""
    return [folder for folder in folders if not is_r(folder)]


def read_project(text, where):
    """pyproject.toml's [project] name and version, and its [tool.bricks] name."""
    pyproject = tomllib.loads(text)
    project = pyproject.get("project", {})
    name = pyproject.get("tool", {}).get("bricks", {}).get("name")
    for key, value in (("[project] name", project.get("name")), ("[project] version", project.get("version")), ("[tool.bricks] name", name)):
        if not isinstance(value, str):
            raise ReleaseError(f"{where} has no {key}")
    return {"name": name, "distribution": project["name"], "version": project["version"]}


def read_description(text):
    """An R package's DESCRIPTION's fields, with their continuation lines joined, as
    common/workers/r/src/read-library.ts reads them."""
    fields = {}
    last = None
    for line in text.splitlines():
        field = re.match(r"^([A-Za-z0-9/@._-]+):\s*(.*)$", line)
        if field:
            last = field.group(1)
            fields[last] = field.group(2).strip()
        elif last is not None and re.match(r"^\s+\S", line):
            fields[last] += " " + line.strip()
    return fields


def read_package(text, where):
    """A DESCRIPTION's Package, which names the library and its bricks, and its Version."""
    fields = read_description(text)
    for key in ("Package", "Version"):
        if not fields.get(key):
            raise ReleaseError(f"{where} has no {key}")
    return {"name": fields["Package"], "distribution": fields["Package"], "version": fields["Version"]}


def project_of(folder):
    """The library's name, distribution and version, from its pyproject.toml or its DESCRIPTION."""
    path = folder / ("DESCRIPTION" if is_r(folder) else "pyproject.toml")
    return (read_package if is_r(folder) else read_project)(path.read_text(), path)


def libraries_version(folders):
    """The version that every library carries, in its pyproject.toml or its DESCRIPTION, which must be one."""
    versions = {project_of(folder)["name"]: project_of(folder)["version"] for folder in folders}
    if not versions:
        raise ReleaseError("There is no library to release")
    found = sorted(set(versions.values()))
    if len(found) > 1:
        listed = ", ".join(f"{name} {version}" for name, version in sorted(versions.items()))
        raise ReleaseError(f"The libraries carry different versions ({listed}): give them one with release.py bump")
    version = parse_version(found[0])
    if version is None:
        raise ReleaseError(f"The libraries' version is {found[0]}, not X.Y.Z: give them one with release.py bump")
    return version


def set_version(path, version):
    """Writes `version` as the [project] version of the pyproject.toml at `path`, changing nothing else."""
    text = Path(path).read_text()
    table = re.search(r"^\[project\][ \t]*(#.*)?$", text, re.MULTILINE)
    if table is None:
        raise ReleaseError(f"{path} has no [project] table")
    end = re.search(r"^\[", text[table.end():], re.MULTILINE)
    body_end = table.end() + (end.start() if end else len(text) - table.end())
    body, count = re.subn(r'^(version[ \t]*=[ \t]*)"[^"\n]*"', rf'\g<1>"{version}"', text[table.end():body_end], count=1, flags=re.MULTILINE)
    if count != 1:
        raise ReleaseError(f"{path}'s [project] table has no version")
    Path(path).write_text(text[: table.end()] + body + text[body_end:])


def set_description_version(path, version):
    """Writes `version` as the Version of the DESCRIPTION at `path`, changing nothing else."""
    text = Path(path).read_text()
    text, count = re.subn(r"^(Version:[ \t]*)\S[^\n]*$", rf"\g<1>{version}", text, count=1, flags=re.MULTILINE)
    if count != 1:
        raise ReleaseError(f"{path} has no Version")
    Path(path).write_text(text)


def set_library_version(folder, version):
    """Writes `version` as the library's version, in its pyproject.toml or its DESCRIPTION."""
    if is_r(folder):
        set_description_version(folder / "DESCRIPTION", version)
    else:
        set_version(folder / "pyproject.toml", version)


# A library's modules, at a commit or as its folder holds them now


def module_name(path):
    """The module that a .py file is, by its path in the library's folder, such as stats.fit's
    examples/stats/fit.py, and a package's __init__.py, examples/stats/__init__.py, is examples.stats."""
    parts = path[: -len(".py")].split("/")
    return ".".join(parts[:-1] if parts[-1] == "__init__" else parts)


def modules_of(files):
    """The modules among a library's files, {path: bytes} by their path in its folder, by module
    name, with their path and source: each .py file in a package, a folder with an __init__.py in a
    package or at the top. So a build/ copy of the package, which has no __init__.py, holds none."""
    packages = {path.rpartition("/")[0] for path in files if path.endswith("/__init__.py")}

    def in_package(folder):
        parts = folder.split("/")
        return folder != "" and all("/".join(parts[:i]) in packages for i in range(1, len(parts) + 1))

    return {module_name(path): (path, source) for path, source in files.items() if path.endswith(".py") and in_package(path.rpartition("/")[0])}


def is_brick(path, source):
    """Whether the module at `path` is a brick, as bridge_core's importer lists them: its code defines
    handle, and its name starts with no _ and isn't a test's."""
    stem = path.rpartition("/")[2][: -len(".py")]
    lower = stem.lower()
    if stem.startswith("_") or lower.startswith("test_") or lower.endswith("_test"):
        return False
    return ENTRYPOINT.search(source.decode("utf-8", errors="replace")) is not None


def is_module(path):
    return path.endswith(".py")


def is_r_file(path):
    """Whether the file at `path` in an R library's folder is one the hosts read: its DESCRIPTION,
    its package code in R/, or a brick in inst/bricks/."""
    return path == "DESCRIPTION" or (path.startswith(("R/", "inst/bricks/")) and path.endswith(".R"))


def files_on_disk(folder, wanted=is_module):
    """The files in a library's folder now that `wanted` takes, by their path in the folder,
    {path: bytes}, outside hidden folders and __pycache__: its .py files by default."""
    found = {}
    for root, dirs, names in os.walk(folder):
        dirs[:] = sorted(d for d in dirs if not d.startswith(".") and d != "__pycache__")
        for name in names:
            path = Path(root, name)
            relative = path.relative_to(folder).as_posix()
            if wanted(relative):
                found[relative] = path.read_bytes()
    return found


def blobs_at(repo, ref, folder, wanted):
    """The files of a library's folder at `ref` that `wanted` takes, by their path in the folder, {path: bytes}."""
    prefix = Path(os.path.relpath(folder, repo)).as_posix() + "/"
    listing = git(repo, "ls-tree", "-r", "-z", ref, "--", prefix).decode().split("\0")
    blobs = []
    for entry in filter(None, listing):
        meta, path = entry.split("\t", 1)
        _, kind, sha = meta.split()
        if kind == "blob" and wanted(path[len(prefix):]):
            blobs.append((path[len(prefix):], sha))
    if not blobs:
        return {}
    out = git(repo, "cat-file", "--batch", data="".join(f"{sha}\n" for _, sha in blobs).encode())
    contents = {}
    at = 0
    for path, _sha in blobs:
        header_end = out.index(b"\n", at)
        size = int(out[at:header_end].split()[2])
        contents[path] = out[header_end + 1 : header_end + 1 + size]
        at = header_end + 1 + size + 1
    return contents


def files_at(repo, ref, folder):
    """The .py files of a library's folder at `ref`, {path: bytes}, by their path in the folder, and
    its pyproject.toml's text, or None when the folder isn't there."""
    contents = blobs_at(repo, ref, folder, lambda path: is_module(path) or path == "pyproject.toml")
    pyproject = contents.pop("pyproject.toml", None)
    return contents, pyproject.decode() if pyproject is not None else None


def imported(name, path, source, modules):
    """The modules of `modules` that the module `name` imports by name, absolutely or relatively."""
    try:
        tree = ast.parse(source, path)
    except SyntaxError:
        return set()
    package = name if path.endswith("/__init__.py") else name.rpartition(".")[0]
    names = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            names.update(alias.name for alias in node.names)
        elif isinstance(node, ast.ImportFrom):
            if node.level:
                parts = package.split(".")
                base = parts[: len(parts) - (node.level - 1)]
                prefix = ".".join(base + ([node.module] if node.module else []))
            else:
                prefix = node.module or ""
            names.add(prefix)
            names.update(f"{prefix}.{alias.name}" for alias in node.names)
    # Importing a.b.c imports a and a.b too
    found = set()
    for full in names:
        parts = full.split(".")
        found.update(".".join(parts[:i]) for i in range(1, len(parts) + 1) if ".".join(parts[:i]) in modules)
    return found


def closure(name, modules):
    """`name` and the modules of its library that importing it runs: its packages, what it imports,
    and theirs."""
    seen = set()
    todo = [name]
    while todo:
        current = todo.pop()
        if current in seen or current not in modules:
            continue
        seen.add(current)
        parts = current.split(".")
        todo.extend(".".join(parts[:i]) for i in range(1, len(parts)))
        path, source = modules[current]
        todo.extend(imported(current, path, source, modules))
    return seen


def brick_ids(library, modules):
    """The bricks among a library's modules, {brick id: module name}: <library>/<module.path>, the
    module's path in its package."""
    return {f"{library}/{name.partition('.')[2]}": name for name, (path, source) in modules.items() if is_brick(path, source)}


def r_library(files, where):
    """An R library from its files, {path: bytes} by their path in its folder, as the hosts read it
    (common/workers/r/src/read-library.ts): its DESCRIPTION's name and version, the package code in
    R/, [(path, bytes)] in the order its Collate field gives, or else by path, and its bricks,
    {module path: bytes}, each file in inst/bricks/ by its path there with dots, such as ts.stl."""
    description = files["DESCRIPTION"].decode()
    collate = read_description(description).get("Collate")
    names = [name.strip("'\"") for name in collate.split()] if collate else sorted(path[len("R/"):] for path in files if path.startswith("R/"))
    bricks = {path[len("inst/bricks/"):-len(".R")].replace("/", "."): source for path, source in files.items() if path.startswith("inst/bricks/")}
    return {**read_package(description, where), "language": "r", "sources": [(f"R/{name}", files.get(f"R/{name}")) for name in names], "bricks": bricks}


def changed_r_bricks(old, new):
    """changed_bricks of an R library, each as r_library gives it: a brick changed when its file did,
    or the package code in R/ that the hosts attach before it runs."""
    before = {f"{old['name']}/{path}": source for path, source in old["bricks"].items()} if old else {}
    after = {f"{new['name']}/{path}": source for path, source in new["bricks"].items()} if new else {}
    package = bool(old and new and old["sources"] != new["sources"])
    changed = [brick for brick, source in after.items() if brick in before and (package or before[brick] != source)]
    return {"added": sorted(after.keys() - before.keys()), "changed": sorted(changed), "removed": sorted(before.keys() - after.keys())}


def changed_bricks(old, new):
    """The bricks added, changed and removed from `old` to `new`, each a library as
    {"name": its [tool.bricks] name, "modules": modules_of(...)}, or an R library as r_library gives
    it, or None for a library that isn't there: {"added": [...], "changed": [...], "removed": [...]},
    by brick id, sorted."""
    if (old or new or {}).get("language") == "r":
        return changed_r_bricks(old, new)
    before = brick_ids(old["name"], old["modules"]) if old else {}
    after = brick_ids(new["name"], new["modules"]) if new else {}
    old_modules = old["modules"] if old else {}
    new_modules = new["modules"] if new else {}
    differ = {name for name in old_modules.keys() | new_modules.keys() if old_modules.get(name, (None, None))[1] != new_modules.get(name, (None, None))[1]}
    changed = [brick for brick, name in after.items() if brick in before and closure(name, new_modules) & differ]
    return {"added": sorted(after.keys() - before.keys()), "changed": sorted(changed), "removed": sorted(before.keys() - after.keys())}


def library_now(folder):
    if is_r(folder):
        return r_library(files_on_disk(folder, is_r_file), folder / "DESCRIPTION")
    return {**project_of(folder), "modules": modules_of(files_on_disk(folder))}


def library_at(repo, ref, folder):
    r = is_r(folder)
    folder = folder_at(repo, ref, folder)
    where = Path(os.path.relpath(folder, repo)).as_posix()
    if r:
        files = blobs_at(repo, ref, folder, is_r_file)
        return r_library(files, f"{ref}:{where}/DESCRIPTION") if "DESCRIPTION" in files else None
    files, pyproject = files_at(repo, ref, folder)
    if pyproject is None:
        return None
    return {**read_project(pyproject, f"{ref}:{where}/pyproject.toml"), "modules": modules_of(files)}


def folder_at(repo, ref, folder):
    """Where the library now at `folder` was at `ref`: the same folder, or, when it moved since, as
    examples and rexamples did into userlibs/examples, the folder of its language, in either
    layout, whose package had its name there. The same folder when it was nowhere."""
    language = R_LIBRARIES if is_r(folder) else "py"
    marker = LANGUAGES[language]
    relative = Path(os.path.relpath(folder, repo))
    if git(repo, "ls-tree", ref, "--", f"{relative.as_posix()}/{marker}").strip():
        return folder
    name = project_of(folder)["name"]
    for path in library_markers_at(repo, ref, relative.parent.parent.as_posix(), language):
        try:
            text = git(repo, "show", f"{ref}:{path}").decode()
            found = (read_package if language == R_LIBRARIES else read_project)(text, f"{ref}:{path}")["name"]
        except ReleaseError:
            continue
        if found == name:
            return Path(repo) / Path(path).parent
    return folder


def library_markers_at(repo, ref, root, language):
    """The paths, from the repository's root, of the files that make a folder a library of
    `language` at `ref`, in either layout, in the folder `root` that holds the languages' folders."""
    marker = re.escape(LANGUAGES[language])
    pattern = re.compile(rf"^(?:{language}/[^/]+|[^/]+/{language})/{marker}$")
    prefix = "" if root == "." else f"{root}/"
    listing = git(repo, "ls-tree", "-r", "-z", "--name-only", ref, "--", *([prefix] if prefix else [])).decode().split("\0")
    return [path for path in filter(None, listing) if path.startswith(prefix) and pattern.match(path[len(prefix):])]


def bricks_since(repo, ref, folders):
    """The bricks added, changed and removed since `ref`, or since nothing when it's None, in all the libraries."""
    return bricks_between(repo, ref, None, folders)


# The releases


def release_tags(repo):
    """The release tags in HEAD's history, newest version first, as {"tag", "version", "commit"}."""
    lines = git_text(repo, "for-each-ref", "--format=%(refname:short) %(objectname) %(*objectname)", f"refs/tags/{TAG_PREFIX}").splitlines()
    tags = []
    for line in lines:
        tag, target, *peeled = line.split()
        version = tag_version(tag)
        commit = peeled[0] if peeled else target
        if version is None:
            continue
        if subprocess.run(["git", "-C", str(repo), "merge-base", "--is-ancestor", commit, "HEAD"], capture_output=True).returncode == 0:
            tags.append({"tag": tag, "version": version, "commit": commit})
    return sorted(tags, key=lambda tag: tag["version"], reverse=True)


def next_version(newest, kind):
    """The release after `newest`, the newest release's version or None for none, for a change of
    `kind`: MAJOR, MINOR or PATCH of a semver one, and FIRST_SEMVER after a calendar one or none."""
    if newest is None or newest[0] != SEMVER:
        return FIRST_SEMVER
    _, major, minor, patch = newest
    return {MAJOR: (SEMVER, major + 1, 0, 0), MINOR: (SEMVER, major, minor + 1, 0), PATCH: (SEMVER, major, minor, patch + 1)}[kind]


def release_kind(changes, api):
    """The change a release makes, from `changes`, the bricks added, changed and removed since the
    previous one: MAJOR when a brick was removed or its API broke, MINOR when one was added or its
    API only grew, PATCH when only bricks' code changed, and None when no brick changed. `api` gives
    the changed bricks' API changes, {brick: BREAKING, COMPATIBLE or SAME}, and is called only when
    they decide it."""
    if changes["removed"]:
        return MAJOR
    apis = api(changes["changed"]) if changes["changed"] else {}
    if BREAKING in apis.values():
        return MAJOR
    if changes["added"] or COMPATIBLE in apis.values():
        return MINOR
    return PATCH if changes["changed"] else None


def release_needs(repo, folders, tags, api):
    """What the release after the newest of `tags` needs, by what changed since it, or None when no
    brick did: {"kind", "version", "bricks"}, its kind, MAJOR, MINOR or PATCH, the version it gives,
    and the bricks that decide that kind: those removed or whose API broke for a major, added or
    whose API grew for a minor, and changed for a patch. `api(repo, ref, folders, bricks)` gives the
    API changes of `bricks` since `ref`, as ApiCheck does, which a calendar release, or none,
    doesn't need: the next is FIRST_SEMVER."""
    newest = tags[0] if tags else None
    changes = bricks_since(repo, newest["commit"] if newest else None, folders)
    apis = {}

    def api_changes(bricks):
        if newest and newest["version"][0] == SEMVER:
            apis.update(api(repo, newest["commit"], folders, bricks))
        return apis

    kind = release_kind(changes, api_changes)
    if kind is None:
        return None
    changed = {BREAKING: [], COMPATIBLE: []}
    for brick, change in apis.items():
        changed.get(change, []).append(brick)
    bricks = {MAJOR: changes["removed"] + changed[BREAKING], MINOR: changes["added"] + changed[COMPATIBLE], PATCH: changes["changed"]}[kind]
    return {"kind": kind, "version": next_version(newest and newest["version"], kind), "bricks": sorted(bricks)}


def next_release(repo, folders, tags, api):
    """The version after the newest of `tags`, by what changed since it (release_needs), or None when
    no brick did."""
    needs = release_needs(repo, folders, tags, api)
    return needs and needs["version"]


BUMP_HINT = "run release.py bump, and commit it"


def previous_release(repo, folders, version, unbumped):
    """The release to list the bricks' changes since, as {"tag", "version", "commit"}, or None for the
    first, and those changes. Refuses when the bricks changed since the release tagged with the
    libraries' version, unless `unbumped`."""
    if git_text(repo, "rev-parse", "--is-shallow-repository") == "true":
        raise ReleaseError("This clone is shallow, so it may lack the release tags: git fetch --unshallow --tags, or give --since")
    tags = release_tags(repo)
    newer = [tag for tag in tags if tag["version"] > version]
    if newer:
        raise ReleaseError(f"{newer[0]['tag']} is newer than the libraries' version, {format_version(version)}: {BUMP_HINT}")
    same = [tag for tag in tags if tag["version"] == version]
    older = [tag for tag in tags if tag["version"] < version]
    if same:
        changes = bricks_since(repo, same[0]["commit"], folders)
        if any(changes.values()):
            if not unbumped:
                listed = ", ".join(sorted(sum(changes.values(), [])))
                raise ReleaseError(
                    f"The bricks changed since {same[0]['tag']} ({listed}), but the libraries still carry {format_version(version)}: {BUMP_HINT}"
                )
            return same[0], changes
    previous = older[0] if older else None
    return previous, bricks_since(repo, previous["commit"] if previous else None, folders)


def releases(libraries=LIBRARIES):
    """Every release's bricks, oldest first: each release tag in HEAD's history, with the
    bricks added, changed and removed since the tag before it, and then the libraries' version,
    since the newest tag older than it, unless a tag has it. Refuses in a shallow clone, which may
    lack the tags."""
    folders = library_folders(libraries)
    version = libraries_version(folders)
    repo = Path(git_text(libraries, "rev-parse", "--show-toplevel"))
    if git_text(repo, "rev-parse", "--is-shallow-repository") == "true":
        raise ReleaseError("This clone is shallow, so it may lack the release tags: git fetch --unshallow --tags")
    tags = sorted(release_tags(repo), key=lambda tag: tag["version"])
    listed = []
    previous = None
    for tag in tags:
        if tag["version"] > version:
            break
        listed.append(release_entry(tag["version"], previous, bricks_between(repo, previous and previous["commit"], tag["commit"], folders)))
        previous = tag
    if version not in {tag["version"] for tag in tags}:
        listed.append(release_entry(version, previous, bricks_between(repo, previous and previous["commit"], None, folders)))
    # The libraries' distributions, Python's and R's, which a bundle's runtime lock lists with their
    # versions
    distributions = [project_of(folder)["distribution"] for folder in folders]
    return {"format": RELEASES_FORMAT, "libraries": distributions, "notes": NOTES, "releases": listed}


def release_entry(version, previous, bricks):
    return {"version": format_version(version), "previous": format_version(previous["version"]) if previous else None, "bricks": bricks}


def bricks_between(repo, old, new, folders):
    """The bricks added, changed and removed from the commit `old`, or nothing when it's None, to the
    commit `new`, or the folders as they are now when it's None, in all the libraries."""
    total = {"added": [], "changed": [], "removed": []}
    for folder in folders:
        before = library_at(repo, old, folder) if old else None
        after = library_at(repo, new, folder) if new else library_now(folder)
        for key, bricks in changed_bricks(before, after).items():
            total[key] += bricks
    return {key: sorted(bricks) for key, bricks in total.items()}


def record(libraries=LIBRARIES, out=RELEASES):
    """Writes releases() to `out`, and gives it."""
    listed = releases(libraries)
    Path(out).write_text(json.dumps(listed, indent=2) + "\n")
    return listed


def build_wheel(python, folder, into):
    """Builds the library at `folder` into a wheel in `into`, as the Pyodide host's build does
    (singleuser/workers/pyodide-host/build/assets.ts), and gives its path."""
    project = read_project((folder / "pyproject.toml").read_text(), folder / "pyproject.toml")
    with tempfile.TemporaryDirectory(dir=into) as tmp:
        command = [python, "-m", "pip", "wheel", "--no-deps", "--quiet", "--disable-pip-version-check", "-w", tmp, str(folder)]
        if subprocess.run(command).returncode != 0:
            raise ReleaseError(f"pip wheel failed for {folder}")
        built = [name for name in os.listdir(tmp) if name.endswith(".whl")]
        # A wheel's file name starts with its name, with _ for -, and its version
        prefix = f"{re.sub(r'[-_.]+', '_', project['distribution']).lower()}-{project['version']}-"
        if len(built) != 1 or not built[0].lower().startswith(prefix):
            raise ReleaseError(f"pip wheel made {', '.join(built) or 'no wheel'} for {project['distribution']} {project['version']}")
        return Path(shutil.move(os.path.join(tmp, built[0]), into / built[0]))


def r_package_files(folder):
    """The files of the R library at `folder` that its source package holds, by their paths in it,
    sorted: those R CMD build keeps, so none hidden, nor any that its .Rbuildignore's patterns,
    Perl regular expressions that ignore case, match, or whose folder they match."""
    ignore = folder / ".Rbuildignore"
    patterns = [re.compile(line, re.IGNORECASE) for line in ignore.read_text().splitlines() if line.strip()] if ignore.is_file() else []
    def kept(relative):
        # A folder's pattern leaves out what it holds too
        parts = relative.split("/")
        paths = ["/".join(parts[:i]) for i in range(1, len(parts) + 1)]
        return not any(part.startswith(".") for part in parts) and not any(p.search(path) for p in patterns for path in paths)

    return sorted(path.relative_to(folder).as_posix() for path in folder.rglob("*") if path.is_file() and kept(path.relative_to(folder).as_posix()))


def build_r_package(folder, into):
    """Builds the R library at `folder` into its source package in `into`, <Package>_<Version>.tar.gz,
    laid out as R CMD build lays it out, in a folder named for the package, and gives its path. Its
    entries are in order, each folder before what it holds, each with the same time, no owner, and
    mode 0755 or 0644, and gzip writes no name or time, so the same files always give the same bytes.
    R CMD build's Packaged line, which names when and by whom, is left out for that too."""
    package = project_of(folder)
    name = package["name"]
    files = r_package_files(folder)
    folders = sorted({"/".join(path.split("/")[:i]) for path in files for i in range(1, path.count("/") + 1)})
    buffer = io.BytesIO()
    with tarfile.open(fileobj=buffer, mode="w", format=tarfile.USTAR_FORMAT) as tar:
        def add(path, data=None):
            info = tarfile.TarInfo(f"{name}/{path}" if path else name)
            info.mtime = R_PACKAGE_TIME
            info.uid = info.gid = 0
            info.uname = info.gname = ""
            if data is None:
                info.type = tarfile.DIRTYPE
                info.mode = 0o755
                tar.addfile(info)
            else:
                info.mode = 0o755 if os.access(folder / path, os.X_OK) else 0o644
                info.size = len(data)
                tar.addfile(info, io.BytesIO(data))
        add("")
        for path in sorted([*folders, *files]):
            add(path, None if path in folders else (folder / path).read_bytes())
    path = Path(into) / f"{name}_{package['version']}.tar.gz"
    with open(path, "wb") as out, gzip.GzipFile(filename="", mode="wb", compresslevel=9, fileobj=out, mtime=0) as gz:
        gz.write(buffer.getvalue())
    return path


def r_folders(folders):
    """The R libraries among `folders`, which have a source package."""
    return [folder for folder in folders if is_r(folder)]


def build_r_packages(out, libraries=LIBRARIES):
    """Writes each R library's source package into `out`, which it empties first, as build does,
    and gives each one's name, package and SHA-256, as the manifest lists it. Refuses libraries
    that carry different versions, as build does."""
    folders = library_folders(libraries)
    libraries_version(folders)
    out = Path(out)
    if out.exists() and any(out.iterdir()) and not all(path.name.endswith(".tar.gz") for path in out.iterdir()):
        raise ReleaseError(f"{out} holds files other than R packages: give an empty folder, or one this script wrote")
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir(parents=True)
    return [r_package_entry(folder, out) for folder in r_folders(folders)]


def r_package_entry(folder, out):
    package = build_r_package(folder, out)
    project = project_of(folder)
    return {"name": project["name"], "distribution": project["distribution"], "package": package.name, "sha256": sha256(package)}


def sha256(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def sample_files(root):
    """The samples' files in `root`, the folder that holds py/, by their path from it, sorted: the
    .dgb and .json files in its SAMPLE_FOLDERS."""
    return sorted(
        f"{folder}/{path.name}"
        for folder in SAMPLE_FOLDERS if (root / folder).is_dir()
        for path in (root / folder).iterdir() if path.is_file() and path.suffix in (".dgb", ".json")
    )


def build(out, since=None, python=sys.executable, unbumped=False, libraries=LIBRARIES):
    """Builds the release into `out`, and gives its manifest."""
    folders = library_folders(libraries)
    version = libraries_version(folders)
    repo = Path(git_text(libraries, "rev-parse", "--show-toplevel"))
    if since:
        commit = git_text(repo, "rev-parse", "--verify", f"{since}^{{commit}}")
        then = library_at(repo, commit, folders[0])
        previous = {"tag": since, "version": then["version"] if then else None, "commit": commit}
        changes = bricks_since(repo, commit, folders)
    else:
        previous, changes = previous_release(repo, folders, version, unbumped)
        if previous:
            previous = {**previous, "version": format_version(previous["version"])}

    out = Path(out)
    if out.exists() and any(out.iterdir()) and not (out / MANIFEST).exists():
        raise ReleaseError(f"{out} holds files but no {MANIFEST}: give an empty folder, or one this script wrote")
    shutil.rmtree(out, ignore_errors=True)
    out.mkdir(parents=True)
    libraries_built = []
    for folder in python_folders(folders):
        project = project_of(folder)
        wheel = build_wheel(python, folder, out)
        libraries_built.append({"name": project["name"], "distribution": project["distribution"], "wheel": wheel.name, "sha256": sha256(wheel)})
    for folder in r_folders(folders):
        libraries_built.append(r_package_entry(folder, out))
    root = Path(libraries).parent
    samples = []
    for path in sample_files(root):
        (out / path).parent.mkdir(exist_ok=True)
        shutil.copyfile(root / path, out / path)
        samples.append({"path": path, "sha256": sha256(out / path)})

    sources = [*folders, *(root / folder for folder in SAMPLE_FOLDERS)]
    dirty = git_text(repo, "status", "--porcelain", "--", *(os.path.relpath(folder, repo) for folder in sources)) != ""
    manifest = {
        "format": FORMAT,
        "version": format_version(version),
        "commit": git_text(repo, "rev-parse", "HEAD"),
        "dirty": dirty,
        "previous": previous,
        "libraries": libraries_built,
        "samples": samples,
        "bricks": changes,
    }
    (out / MANIFEST).write_text(json.dumps(manifest, indent=2) + "\n")
    return manifest


def bump(libraries=LIBRARIES, releases_out=RELEASES, app=None, api=None):
    """Sets every library's version to the next release's (next_release), records the releases with
    it in `releases_out`, and gives it, or None when the version is already a release to tag, newer
    than every tag's, or no brick changed since the newest. With `app`, a Pyodide host's folder, it
    then brings the app's copies along (update_app). `api` is next_release's, ApiCheck() by default."""
    folders = library_folders(libraries)
    try:
        version = libraries_version(folders)
    except ReleaseError:
        version = None  # different or unreadable versions: the next one gives them one
    repo = Path(git_text(libraries, "rev-parse", "--show-toplevel"))
    tags = release_tags(repo)
    newest = tags[0]["version"] if tags else None
    if version and (version > newest if newest else version[0] == SEMVER):
        # A release to tag, which a bump raises only to what changed since the newest tag (check)
        needs = release_needs(repo, folders, tags, api or ApiCheck()) if version[0] == SEMVER else None
        following = needs["version"] if needs and version < needs["version"] else None
    else:
        following = next_release(repo, folders, tags, api or ApiCheck())
    if following:
        for folder in folders:
            set_library_version(folder, format_version(following))
        record(libraries, releases_out)
    if app:
        update_app(app, libraries, releases_out)
    return following and format_version(following)


def update_app(app, libraries=LIBRARIES, releases_file=RELEASES):
    """Brings the app's copies in the Pyodide host at `app` along with the libraries: the
    libraries' versions in its src/packages.json, which its build writes, the R libraries' in the
    webR host's src/libraries.json, beside it, and src/library-releases.json, a copy of
    `releases_file`."""
    src = Path(app) / "src"
    packages_file = src / "packages.json"
    if not packages_file.is_file():
        raise ReleaseError(f"{app} isn't the Pyodide host's folder: it has no src/packages.json")
    folders = library_folders(libraries)
    r = [project_of(folder) for folder in folders if is_r(folder)]
    r_file = Path(app).parent / WEBR_HOST / "src" / "libraries.json"
    if r and not r_file.parent.is_dir():
        raise ReleaseError(f"{r_file.parent.parent} isn't the webR host's folder, beside {app}: it has no src/")
    versions = {}
    for folder in python_folders(folders):
        project = project_of(folder)
        versions[project["distribution"]] = project["version"]
    packages = json.loads(packages_file.read_text())
    listed = {package["name"] for package in packages}
    missing = sorted(versions.keys() - listed)
    if missing:
        raise ReleaseError(f"{packages_file} lists no {', '.join(missing)}: build the host's assets")
    for package in packages:
        package["version"] = versions.get(package["name"], package["version"])
    # As the host's build writes it: JSON.stringify(..., null, 2) and a newline
    packages_file.write_text(json.dumps(packages, indent=2) + "\n")
    if r:
        r_file.write_text(json.dumps([{"name": project["distribution"], "version": project["version"]} for project in r], indent=2) + "\n")
    shutil.copyfile(releases_file, src / "library-releases.json")


def status(libraries=LIBRARIES, api=None):
    """What a release needs next: {"version", "tag", "tagged", "changed", "next"}. tagged says
    whether the version's tag is in HEAD's history; when it is, changed lists the bricks changed
    since it, and next is the version a bump gives, or None when none changed. Refuses a shallow
    clone, which may lack the tags, and a tag newer than the version. `api` is next_release's,
    ApiCheck() by default."""
    folders = library_folders(libraries)
    version = libraries_version(folders)
    repo = Path(git_text(libraries, "rev-parse", "--show-toplevel"))
    if git_text(repo, "rev-parse", "--is-shallow-repository") == "true":
        raise ReleaseError("This clone is shallow, so it may lack the release tags: git fetch --unshallow --tags")
    tags = release_tags(repo)
    newer = [tag for tag in tags if tag["version"] > version]
    if newer:
        raise ReleaseError(f"{newer[0]['tag']} is newer than the libraries' version, {format_version(version)}: {BUMP_HINT}")
    same = [tag for tag in tags if tag["version"] == version]
    if not same:
        # A release to tag only once its version follows what changed
        check(libraries, api)
    changed = sorted(set(sum(bricks_since(repo, same[0]["commit"], folders).values(), []))) if same else []
    following = next_release(repo, folders, tags, api or ApiCheck()) if changed else None
    return {
        "version": format_version(version),
        "tag": tag_of(version),
        "tagged": bool(same),
        "changed": changed,
        "next": following and format_version(following),
    }


def check(libraries=LIBRARIES, api=None):
    """Whether the libraries' version follows what changed since the release before it, as a
    library's CI checks it against the previous tag: a version that isn't tagged
    yet must be at least the release that release_needs gives after the newest tag older than it,
    so that a minor or patch release changes no released brick's API and removes no brick. Gives
    {"version", "tag", "tagged", "previous", "needs"}: the previous release's tag and the version it
    needs, None for a tagged version, which was checked when it was tagged, or when no brick changed.
    A calendar version, from before semver, needs none. Refuses a version smaller than it needs,
    saying which bricks need it, a shallow clone, which may lack the tags, and a tag newer than the
    version. `api` is release_needs', ApiCheck() by default."""
    folders = library_folders(libraries)
    version = libraries_version(folders)
    repo = Path(git_text(libraries, "rev-parse", "--show-toplevel"))
    if git_text(repo, "rev-parse", "--is-shallow-repository") == "true":
        raise ReleaseError("This clone is shallow, so it may lack the release tags: git fetch --unshallow --tags")
    tags = release_tags(repo)
    newer = [tag for tag in tags if tag["version"] > version]
    if newer:
        raise ReleaseError(f"{newer[0]['tag']} is newer than the libraries' version, {format_version(version)}: {BUMP_HINT}")
    result = {"version": format_version(version), "tag": tag_of(version), "tagged": False, "previous": None, "needs": None}
    if any(tag["version"] == version for tag in tags):
        return {**result, "tagged": True}
    if version[0] != SEMVER:
        # A calendar release, from before semver, which no API rule bound
        return result
    older = [tag for tag in tags if tag["version"] < version]
    previous = older[0] if older else None
    needs = release_needs(repo, folders, older, api or ApiCheck())
    result = {**result, "previous": previous and previous["tag"], "needs": needs and format_version(needs["version"])}
    if needs and version < needs["version"]:
        since = f"since {previous['tag']}" if previous else "in the first release"
        if previous and previous["version"][0] == SEMVER:
            one = len(needs["bricks"]) == 1
            what = {
                MAJOR: "was removed or broke its API" if one else "were removed or broke their API",
                MINOR: "was added or grew its API" if one else "were added or grew their API",
                PATCH: "changed",
            }[needs["kind"]]
            why = f"{', '.join(needs['bricks'])} {what} {since}, which needs a {needs['kind']} release"
        else:
            why = f"bricks changed {since}, and the first semver release is {format_version(FIRST_SEMVER)}"
        raise ReleaseError(f"The libraries carry {format_version(version)}, but {why}, {format_version(needs['version'])} or later: {BUMP_HINT}")
    return result


class ApiCheck:
    """The API changes of bricks since a release (next_release's `api`): each library that has some
    is described by bridge_core.library at the release, in a worktree, and now, and release-api.ts
    compares each brick's metadata with brick-api.ts. The description runs in a venv of the
    library's requirements now, with bridge_core's protobuf, which `python` makes in `venvs` and
    keeps while they're the same; `node` runs release-api.ts, which needs the workspace's packages.
    An R brick goes to release-api.ts as its code at the release and now, whose roxygen tags it reads
    as the app's build does, so an R library needs no venv or worktree."""

    def __init__(self, python=sys.executable, node="node", venvs=VENVS):
        self.python, self.node, self.venvs = python, node, Path(venvs)

    def __call__(self, repo, ref, folders, bricks):
        names = {project_of(folder)["name"]: folder for folder in folders}
        wanted = {}
        for brick in bricks:
            library, _, path = brick.partition("/")
            wanted.setdefault(library, []).append(path)
        apis = {}
        for library, paths in sorted(wanted.items()):
            if is_r(names[library]):
                before, after = library_at(repo, ref, names[library]), library_now(names[library])
                for path in paths:
                    if before and path in before["bricks"]:
                        code = after["bricks"].get(path)
                        apis[f"{library}/{path}"] = {"language": "r", "before": before["bricks"][path].decode(), "after": code and code.decode()}
        python = sorted(library for library in wanted if not is_r(names[library]))
        if python:
            with tempfile.TemporaryDirectory(prefix="release-api-") as scratch:
                tree = Path(scratch) / "tree"
                git(repo, "worktree", "add", "--detach", str(tree), ref)
                try:
                    for library in python:
                        folder = names[library]
                        venv = self.venv(folder)
                        before = self.describe(venv, tree / os.path.relpath(folder_at(repo, ref, folder), repo))
                        after = self.describe(venv, folder)
                        for path in wanted[library]:
                            if path in before:
                                apis[f"{library}/{path}"] = {"before": before[path], "after": after.get(path)}
                finally:
                    git(repo, "worktree", "remove", "--force", str(tree))
        # A brick bridge_core didn't list at the release, or an R brick that wasn't there, changes no API
        changes = {brick: SAME for brick in bricks}
        if apis:
            command = [self.node, "--experimental-strip-types", "--disable-warning=ExperimentalWarning", str(RELEASE_API)]
            try:
                result = subprocess.run(command, input=json.dumps(apis), capture_output=True, text=True)
            except OSError as err:
                result = subprocess.CompletedProcess(command, 1, "", str(err))
            if result.returncode != 0:
                raise ReleaseError(f"{RELEASE_API.name} failed, which needs node and the workspace's packages (npm ci): {result.stderr.strip()}")
            changes.update(json.loads(result.stdout))
        return changes

    def venv(self, folder):
        """The Python of the venv that describes the library at `folder`, made if need be."""
        requirements = folder / "requirements.txt"
        if not requirements.is_file():
            raise ReleaseError(f"{folder} has no requirements.txt to describe its bricks with")
        dependencies = tomllib.loads((BRIDGE_CORE / "pyproject.toml").read_text())["project"]["dependencies"]
        protobuf = [requirement for requirement in dependencies if re.match(r"protobuf\b", requirement)]
        version = subprocess.run([self.python, "-VV"], capture_output=True, check=True).stdout
        stamp = hashlib.sha256(version + requirements.read_bytes() + "\n".join(protobuf).encode()).hexdigest()
        venv = self.venvs / f"venv-{project_of(folder)['name']}"
        executable = venv / "bin" / "python"
        if not (venv / "stamp").is_file() or (venv / "stamp").read_text() != stamp:
            shutil.rmtree(venv, ignore_errors=True)
            for command in ([self.python, "-m", "venv", str(venv)],
                            [str(executable), "-m", "pip", "install", "--quiet", "--disable-pip-version-check", "-r", str(requirements), *protobuf]):
                if subprocess.run(command).returncode != 0:
                    raise ReleaseError(f"{' '.join(command)} failed")
            (venv / "stamp").write_text(stamp)
        return str(executable)

    def describe(self, python, folder):
        """The metadata of the bricks of the library at `folder`, by module path in its package."""
        # Bricks run in UTC, as bridge_core.library's command sets it
        env = {**os.environ, "PYTHONPATH": os.pathsep.join(filter(None, [*map(str, BRIDGE_CORE_PATH), os.environ.get("PYTHONPATH")])), "PYTHONDONTWRITEBYTECODE": "1", "TZ": "UTC"}
        result = subprocess.run([python, "-c", DESCRIBE, str(folder)], capture_output=True, text=True, env=env)
        if result.returncode != 0:
            raise ReleaseError(f"bridge_core.library couldn't describe {folder}: {result.stderr.strip()}")
        return json.loads(result.stdout)


def notes(manifest):
    """A release's notes, in Markdown, from its manifest."""
    bricks = manifest["bricks"]
    previous = manifest["previous"]
    counts = f"{len(bricks['added'])} bricks added, {len(bricks['changed'])} changed and {len(bricks['removed'])} removed"
    since = f"Since {previous['version'] or previous['tag']}" if previous else "The first release"
    lines = [
        f"The default library {manifest['version']}: {', '.join(lib['name'] for lib in manifest['libraries'])}, at {manifest['commit'][:12]}.",
        "",
        f"{since}: {counts}.",
    ]
    for key, title in (("added", "Added"), ("changed", "Changed"), ("removed", "Removed")):
        if bricks[key]:
            lines += ["", f"### {title}", "", *(f"- `{brick}`" for brick in bricks[key])]
    lines += ["", "### Wheels", "", "| Wheel | SHA-256 |", "|---|---|", *(f"| `{lib['wheel']}` | `{lib['sha256']}` |" for lib in manifest["libraries"] if "wheel" in lib)]
    packages = [lib for lib in manifest["libraries"] if "package" in lib]
    if packages:
        lines += ["", "### R source packages", "", "| Package | SHA-256 |", "|---|---|", *(f"| `{lib['package']}` | `{lib['sha256']}` |" for lib in packages)]
    samples = sum(sample["path"].endswith(".dgb") for sample in manifest.get("samples", []))
    if samples:
        lines += ["", f"{samples} sample dagboard{'' if samples == 1 else 's'}, whose files `manifest.json` lists with their SHA-256."]
    return "\n".join(lines) + "\n"


def main(argv=None):
    parser = argparse.ArgumentParser(prog="release.py", description=__doc__.split("\n\n")[0])
    commands = parser.add_subparsers(dest="command", required=True)
    build_parser = commands.add_parser("build", help="build a release: the wheels, the samples and manifest.json")
    build_parser.add_argument("--out", default=str(HERE / "dist"), help="the folder to write, emptied first (default: dist/ here)")
    build_parser.add_argument("--since", help="the release to list the bricks' changes since, instead of the newest older tag")
    build_parser.add_argument("--python", default=sys.executable, help="the Python whose pip builds the wheels (default: this one)")
    build_parser.add_argument("--unbumped", action="store_true", help="build even when the bricks changed since the release of the libraries' version")
    bump_parser = commands.add_parser("bump", help="set both pyproject.toml to the next release's version, and record the releases")
    bump_parser.add_argument("--app", help="the Pyodide host's folder, whose src/packages.json and src/library-releases.json to bring along")
    r_parser = commands.add_parser("r-packages", help="write only the R libraries' source packages, as build does")
    r_parser.add_argument("--out", default=str(HERE / "dist"), help="the folder to write, emptied first (default: dist/ here)")
    record_parser = commands.add_parser("record", help="write every release's bricks, which the app ships, to releases.json")
    record_parser.add_argument("--out", default=str(RELEASES), help="the file to write (default: releases.json here)")
    status_parser = commands.add_parser("status", help="print, as JSON, the version, whether it's tagged, and the bricks changed since its tag")
    check_parser = commands.add_parser("check", help="check that a version not tagged yet follows what changed since the release before it")
    for command in (bump_parser, status_parser, check_parser):
        command.add_argument("--python", default=sys.executable, help="the Python that makes the venvs which describe the libraries for the API check (default: this one)")
        command.add_argument("--node", default="node", help="the node that runs the API check (default: node)")
    notes_parser = commands.add_parser("notes", help="print a release's notes, in Markdown, from its manifest")
    notes_parser.add_argument("manifest", nargs="?", default=str(HERE / "dist" / MANIFEST), help="the release's manifest.json (default: dist/'s)")
    args = parser.parse_args(argv)
    try:
        if args.command == "build":
            manifest = build(args.out, args.since, args.python, args.unbumped)
            bricks = manifest["bricks"]
            since = f"since {manifest['previous']['tag']}" if manifest["previous"] else "in the first release"
            samples = sum(sample["path"].endswith(".dgb") for sample in manifest["samples"])
            print(
                f"{args.out}: library {manifest['version']}, {', '.join(lib.get('wheel') or lib['package'] for lib in manifest['libraries'])}, {samples} sample{'' if samples == 1 else 's'}; "
                f"{since}, {len(bricks['added'])} bricks added, {len(bricks['changed'])} changed and {len(bricks['removed'])} removed"
            )
        elif args.command == "r-packages":
            built = build_r_packages(args.out)
            print(f"{args.out}: {', '.join(entry['package'] for entry in built) or 'no R library'}")
        elif args.command == "record":
            listed = record(out=args.out)
            print(f"{args.out}: {len(listed['releases'])} releases, {', '.join(entry['version'] for entry in listed['releases'])}")
        elif args.command == "status":
            print(json.dumps(status(api=ApiCheck(args.python, args.node)), indent=2))
        elif args.command == "check":
            print(json.dumps(check(api=ApiCheck(args.python, args.node)), indent=2))
        elif args.command == "notes":
            print(notes(json.loads(Path(args.manifest).read_text())), end="")
        else:
            following = bump(app=args.app, api=ApiCheck(args.python, args.node))
            print(f"The libraries carry {following} now: commit it" if following else "No bump: the libraries' version is a release to tag, or no brick changed since the newest")
    except ReleaseError as err:
        sys.exit(f"release.py: {err}")


if __name__ == "__main__":
    main()
