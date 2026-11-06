"""release.py's tests: the bricks that a release lists as added, changed and removed since
the previous one, the check that the version moved, bump and the semver release it chooses,
the releases record keeps, which the app ships, and an R library's bricks and version, on libraries in a git repository made for each test, with stand-ins for pip and for the
API check; and, marked slow, releases that pip builds the wheels of."""
import ast
import gzip
import hashlib
import io
import json
import os
import subprocess
import sys
import tarfile
import zipfile
from pathlib import Path

import pytest

import release

GIT = ["git", "-c", "user.name=Test", "-c", "user.email=test@example.com", "-c", "commit.gpgsign=false", "-c", "tag.gpgsign=false"]

PYPROJECT = """[build-system]
requires = ["hatchling>=1.27"]
build-backend = "hatchling.build"

[project]
name = "test-{name}"
version = "{version}"
requires-python = ">=3.11"

[tool.hatch.build.targets.wheel]
packages = ["{name}"]

[tool.bricks]
name = "{name}"
"""


def brick(body="return x", imports=""):
    return f"{imports}\n\ndef handle(x):\n    {body}\n"


DESCRIPTION = """Package: gamma
Title: Test Bricks in R
Version: {version}
Description: Bricks in R
    for the tests.
Imports: stats
"""


def r_brick(body="x", params="x"):
    return f"#' A brick\n#' @param x numeric The values\n#' @return numeric\nhandle <- function({params}) {{\n  {body}\n}}\n"


class Repo:
    """A git repository with libraries in py/: alpha, with bricks and a helper, and beta; and a
    sample beside them, with its index and its answers."""

    def __init__(self, root, version="2026.10.1"):
        self.root = root
        self.libraries = root / "py"
        root.mkdir(parents=True)
        self.git("init", "-q")
        for name in ("alpha", "beta"):
            self.write(f"py/{name}/pyproject.toml", PYPROJECT.format(name=name, version=version))
            self.write(f"py/{name}/{name}/__init__.py", "")
        self.write("py/alpha/alpha/stats/__init__.py", "")
        self.write("py/alpha/alpha/stats/mean.py", brick("return sum(x) / len(x)"))
        self.write("py/alpha/alpha/stats/total.py", brick("return sum(x)"))
        self.write("py/alpha/alpha/utils/__init__.py", "")
        self.write("py/alpha/alpha/utils/frames.py", "def tidy(x):\n    return x\n")
        self.write("py/alpha/alpha/tidy.py", brick("return frames.tidy(x)", "from alpha.utils import frames"))
        self.write("py/alpha/alpha/data/prices.csv", "date,price\n2026-10-01,1\n")
        self.write("py/beta/beta/cast.py", brick("return str(x)"))
        self.write("dagboards/Mean.dgb", '{"format": "dgb/1", "title": "Mean"}\n')
        self.write("dagboards/index.json", '{"samples": [{"id": "Mean", "file": "mean"}]}\n')
        self.write("dagboards/README.md", "# Samples\n")
        self.write("answers/mean.json", "{}\n")
        self.commit()

    def git(self, *args):
        return subprocess.run([*GIT, "-C", str(self.root), *args], check=True, capture_output=True, text=True).stdout.strip()

    def write(self, path, text):
        (self.root / path).parent.mkdir(parents=True, exist_ok=True)
        (self.root / path).write_text(text)

    def remove(self, path):
        (self.root / path).unlink()

    def commit(self, message="Change"):
        self.git("add", "-A")
        self.git("commit", "-q", "-m", message)
        return self.git("rev-parse", "HEAD")

    def tag(self, version, annotated=False):
        self.git("tag", *(["-a", "-m", version] if annotated else []), release.tag_of(release.parse_version(version)))

    def set_version(self, version):
        for folder in release.library_folders(self.libraries):
            release.set_library_version(folder, version)

    def add_r(self):
        """An R library in r/, gamma, at the libraries' version, with package code and two bricks."""
        version = release.format_version(release.libraries_version(release.library_folders(self.libraries)))
        self.write("r/gamma/DESCRIPTION", DESCRIPTION.format(version=version))
        self.write("r/gamma/NAMESPACE", "export(scale_by)\n")
        self.write("r/gamma/R/scale.R", "scale_by <- function(x, k) x * k\n")
        self.write("r/gamma/inst/bricks/mean.R", r_brick("mean(x)"))
        self.write("r/gamma/inst/bricks/ts/scaled.R", r_brick("scale_by(x, 2)"))
        self.write("r/gamma/tests/testthat/test-mean.R", "test_that('mean', expect_equal(1, 1))\n")
        return self.commit("R")


def fake_wheel(python, folder, into):
    """pip's stand-in: a wheel named as pip names it, holding the pyproject.toml."""
    project = release.read_project((folder / "pyproject.toml").read_text(), folder)
    path = into / f"{project['distribution'].replace('-', '_')}-{project['version']}-py3-none-any.whl"
    with zipfile.ZipFile(path, "w") as z:
        z.writestr("pyproject.toml", (folder / "pyproject.toml").read_text())
    return path


@pytest.fixture
def repo(tmp_path, monkeypatch):
    monkeypatch.setattr(release, "build_wheel", fake_wheel)
    return Repo(tmp_path / "repo")


def build(repo, tmp_path, **kwargs):
    return release.build(tmp_path / "out", libraries=repo.libraries, **kwargs)


def bricks(repo, tmp_path, **kwargs):
    return build(repo, tmp_path, **kwargs)["bricks"]


# The bricks a release lists


def test_the_first_release_adds_every_brick(repo, tmp_path):
    assert bricks(repo, tmp_path) == {
        "added": ["alpha/stats.mean", "alpha/stats.total", "alpha/tidy", "beta/cast"],
        "changed": [],
        "removed": [],
    }


def test_a_changed_brick(repo, tmp_path):
    repo.tag("2026.10.1")
    repo.set_version("2026.10.2")
    repo.write("py/alpha/alpha/stats/mean.py", brick("return sum(x) / max(len(x), 1)"))
    repo.commit()
    assert bricks(repo, tmp_path) == {"added": [], "changed": ["alpha/stats.mean"], "removed": []}


def test_a_new_brick(repo, tmp_path):
    repo.tag("2026.10.1")
    repo.set_version("2026.10.2")
    repo.write("py/beta/beta/parse.py", brick("return float(x)"))
    repo.commit()
    assert bricks(repo, tmp_path) == {"added": ["beta/parse"], "changed": [], "removed": []}


def test_an_unchanged_module_lists_no_brick(repo, tmp_path):
    repo.tag("2026.10.1")
    repo.set_version("2026.10.2")
    repo.commit()
    assert bricks(repo, tmp_path) == {"added": [], "changed": [], "removed": []}


def test_a_data_file_only_changes_no_brick(repo, tmp_path):
    repo.tag("2026.10.1")
    repo.set_version("2026.10.2")
    repo.write("py/alpha/alpha/data/prices.csv", "date,price\n2026-10-01,2\n")
    repo.commit()
    assert bricks(repo, tmp_path) == {"added": [], "changed": [], "removed": []}


def test_a_data_file_only_needs_no_new_version(repo, tmp_path):
    repo.tag("2026.10.1")
    repo.write("py/alpha/alpha/data/prices.csv", "date,price\n2026-10-01,2\n")
    repo.commit()
    # So it builds release 2026.10.1 again, the first
    manifest = build(repo, tmp_path)
    assert (manifest["version"], manifest["previous"], len(manifest["bricks"]["added"])) == ("2026.10.1", None, 4)


def test_a_removed_brick(repo, tmp_path):
    repo.tag("2026.10.1")
    repo.set_version("2026.10.2")
    repo.remove("py/alpha/alpha/stats/total.py")
    repo.commit()
    assert bricks(repo, tmp_path) == {"added": [], "changed": [], "removed": ["alpha/stats.total"]}


def test_a_changed_helper_changes_the_bricks_that_import_it(repo, tmp_path):
    repo.write("py/alpha/alpha/stats/rank.py", brick("return order(x)", "from ..utils.frames import tidy as order"))
    repo.commit()
    repo.tag("2026.10.1")
    repo.set_version("2026.10.2")
    repo.write("py/alpha/alpha/utils/frames.py", "def tidy(x):\n    return list(x)\n")
    repo.commit()
    # tidy imports it by name, rank relatively; the stats bricks don't
    assert bricks(repo, tmp_path)["changed"] == ["alpha/stats.rank", "alpha/tidy"]


def test_a_changed_package_changes_the_bricks_in_it(repo, tmp_path):
    repo.tag("2026.10.1")
    repo.set_version("2026.10.2")
    repo.write("py/alpha/alpha/stats/__init__.py", "SCALE = 2\n")
    repo.commit()
    assert bricks(repo, tmp_path)["changed"] == ["alpha/stats.mean", "alpha/stats.total"]


def test_tests_private_modules_and_build_copies_are_no_bricks(repo, tmp_path):
    repo.write("py/alpha/alpha/stats/test_mean.py", brick())
    repo.write("py/alpha/alpha/stats/mean_test.py", brick())
    repo.write("py/alpha/alpha/stats/_private.py", brick())
    repo.write("py/alpha/build/lib/alpha/__init__.py", "")
    repo.write("py/alpha/build/lib/alpha/copy.py", brick())
    repo.write("py/alpha/alpha/notes/sketch.py", brick())
    repo.commit()
    assert bricks(repo, tmp_path)["added"] == ["alpha/stats.mean", "alpha/stats.total", "alpha/tidy", "beta/cast"]


def test_a_module_that_starts_defining_handle_is_a_new_brick(repo, tmp_path):
    repo.tag("2026.10.1")
    repo.set_version("2026.10.2")
    repo.write("py/alpha/alpha/utils/frames.py", brick())
    repo.commit()
    assert bricks(repo, tmp_path)["added"] == ["alpha/utils.frames"]


def test_uncommitted_changes_count(repo, tmp_path):
    repo.tag("2026.10.1")
    repo.set_version("2026.10.2")
    repo.write("py/beta/beta/new.py", brick())
    manifest = build(repo, tmp_path)
    assert manifest["bricks"]["added"] == ["beta/new"]
    assert manifest["dirty"] is True


def test_an_uncommitted_sample_counts(repo, tmp_path):
    repo.write("dagboards/Mean.dgb", '{"format": "dgb/1", "title": "Mean", "tags": ["sample"]}\n')
    manifest = build(repo, tmp_path)
    assert (tmp_path / "out" / "dagboards" / "Mean.dgb").read_text() == (repo.root / "dagboards" / "Mean.dgb").read_text()
    assert manifest["dirty"] is True


# The manifest


def test_the_manifest(repo, tmp_path):
    repo.tag("2026.10.1", annotated=True)
    tagged = repo.git("rev-parse", "HEAD")
    repo.set_version("2026.10.2")
    head = repo.commit()
    manifest = build(repo, tmp_path)
    out = tmp_path / "out"
    assert json.loads((out / "manifest.json").read_text()) == manifest
    wheels = ["test_alpha-2026.10.2-py3-none-any.whl", "test_beta-2026.10.2-py3-none-any.whl"]
    assert sorted(path.name for path in out.iterdir()) == ["answers", "dagboards", "manifest.json", *wheels]
    samples = ["answers/mean.json", "dagboards/Mean.dgb", "dagboards/index.json"]
    for path in samples:
        assert (out / path).read_bytes() == (repo.root / path).read_bytes()
    assert manifest == {
        "format": "library-release/1",
        "version": "2026.10.2",
        "commit": head,
        "dirty": False,
        "previous": {"tag": "library/2026.10.1", "version": "2026.10.1", "commit": tagged},
        "libraries": [
            {"name": name, "distribution": f"test-{name}", "wheel": wheel, "sha256": hashlib.sha256((out / wheel).read_bytes()).hexdigest()}
            for name, wheel in zip(("alpha", "beta"), wheels)
        ],
        "samples": [{"path": path, "sha256": hashlib.sha256((out / path).read_bytes()).hexdigest()} for path in samples],
        "bricks": {"added": [], "changed": [], "removed": []},
    }


def test_libraries_with_no_samples(repo, tmp_path):
    repo.git("rm", "-q", "-r", "dagboards", "answers")
    repo.commit()
    manifest = build(repo, tmp_path)
    assert manifest["samples"] == []
    assert sorted(path.name for path in (tmp_path / "out").iterdir()) == ["manifest.json", "test_alpha-2026.10.1-py3-none-any.whl", "test_beta-2026.10.1-py3-none-any.whl"]


def test_a_folder_with_other_files_is_refused(repo, tmp_path):
    (tmp_path / "out").mkdir()
    (tmp_path / "out" / "notes.txt").write_text("mine")
    with pytest.raises(release.ReleaseError, match="holds files but no manifest.json"):
        build(repo, tmp_path)
    # A folder this script wrote is emptied first
    (tmp_path / "out" / "notes.txt").unlink()
    build(repo, tmp_path)
    (tmp_path / "out" / "old.whl").write_text("")
    build(repo, tmp_path)
    assert not (tmp_path / "out" / "old.whl").exists()


def test_since_names_the_previous_release(repo, tmp_path):
    first = repo.git("rev-parse", "HEAD")
    repo.write("py/beta/beta/parse.py", brick())
    repo.commit()
    manifest = build(repo, tmp_path, since=first)
    assert manifest["previous"] == {"tag": first, "version": "2026.10.1", "commit": first}
    assert manifest["bricks"]["added"] == ["beta/parse"]


# The version


def test_bricks_changed_under_the_tagged_version_are_refused_with_how_to_bump(repo, tmp_path):
    repo.tag("2026.10.1")
    repo.write("py/alpha/alpha/stats/mean.py", brick("return 0"))
    repo.commit()
    with pytest.raises(release.ReleaseError) as err:
        build(repo, tmp_path)
    assert str(err.value) == (
        "The bricks changed since library/2026.10.1 (alpha/stats.mean), but the libraries still carry 2026.10.1: "
        "run release.py bump, and commit it"
    )
    # --unbumped builds them anyway, and lists them since the tag
    manifest = build(repo, tmp_path, unbumped=True)
    assert (manifest["version"], manifest["previous"]["tag"], manifest["bricks"]["changed"]) == ("2026.10.1", "library/2026.10.1", ["alpha/stats.mean"])


def test_the_tagged_release_lists_its_bricks_since_the_one_before(repo, tmp_path):
    repo.tag("2026.10.1")
    repo.set_version("2026.10.2")
    repo.write("py/beta/beta/parse.py", brick())
    repo.commit()
    repo.tag("2026.10.2")
    manifest = build(repo, tmp_path)
    assert (manifest["previous"]["tag"], manifest["bricks"]["added"]) == ("library/2026.10.1", ["beta/parse"])


def test_a_tag_newer_than_the_version_is_refused(repo, tmp_path):
    repo.tag("2026.11.1")
    with pytest.raises(release.ReleaseError, match="library/2026.11.1 is newer than the libraries' version, 2026.10.1: run release.py bump"):
        build(repo, tmp_path)


def test_tags_outside_the_history_are_not_releases(repo, tmp_path):
    repo.git("switch", "-q", "-c", "side")
    repo.write("py/beta/beta/side.py", brick())
    repo.commit()
    repo.tag("2026.9.1")
    repo.git("switch", "-q", "-")
    assert build(repo, tmp_path)["previous"] is None


@pytest.mark.parametrize(
    "versions, message",
    [
        (("2026.10.1", "2026.10.2"), r"The libraries carry different versions \(alpha 2026.10.1, beta 2026.10.2\)"),
        (("2026.10", "2026.10"), r"The libraries' version is 2026.10, not X.Y.Z"),
        (("2026.03.1", "2026.03.1"), r"The libraries' version is 2026.03.1, not X.Y.Z"),
        (("v1.0.0", "v1.0.0"), r"The libraries' version is v1.0.0, not X.Y.Z"),
    ],
)
def test_the_libraries_carry_one_valid_version(repo, tmp_path, versions, message):
    for name, version in zip(("alpha", "beta"), versions):
        release.set_version(repo.libraries / name / "pyproject.toml", version)
    with pytest.raises(release.ReleaseError, match=message):
        build(repo, tmp_path)


# The versions and the release a bump chooses


@pytest.mark.parametrize(
    "text, version, tag",
    [
        ("1.0.0", (release.SEMVER, 1, 0, 0), "library/v1.0.0"),
        ("0.10.2", (release.SEMVER, 0, 10, 2), "library/v0.10.2"),
        ("999.0.1", (release.SEMVER, 999, 0, 1), "library/v999.0.1"),
        ("2026.10.1", (release.CALENDAR, 2026, 10, 1), "library/2026.10.1"),
        ("2026.3.12", (release.CALENDAR, 2026, 3, 12), "library/2026.3.12"),
    ],
)
def test_versions_and_their_tags(text, version, tag):
    assert release.parse_version(text) == version
    assert release.format_version(version) == text
    assert release.tag_of(version) == tag
    assert release.tag_version(tag) == version


def test_what_isn_t_a_version_or_a_tag():
    for text in ("v1.0.0", "1.0", "01.0.0", "1.0.0-rc1", "1.0.0.0", "2026.13.1", "2026.03.1", "2026.10", ""):
        assert release.parse_version(text) is None, text
    # A semver tag has its v, a calendar one none
    for tag in ("library/1.0.0", "library/v2026.10.1", "library/vv1.0.0", "library/v1.0", "other/v1.0.0"):
        assert release.tag_version(tag) is None, tag


def test_calendar_releases_come_before_semver_ones():
    # Not as PEP 440 orders them, where 1.0.0 is before 2026.10.1
    versions = ["1.0.0", "2026.10.1", "0.1.0", "2026.9.3", "1.10.0", "1.2.0"]
    assert [release.format_version(v) for v in sorted(map(release.parse_version, versions))] == ["2026.9.3", "2026.10.1", "0.1.0", "1.0.0", "1.2.0", "1.10.0"]


def test_tags_across_the_two_schemes_newest_first(repo):
    for number, version in enumerate(("2026.9.1", "2026.10.1", "1.0.0", "1.1.0")):
        repo.write("py/beta/beta/cast.py", brick(f"return str(x) * {number}"))
        repo.commit()
        repo.tag(version)
    assert [tag["tag"] for tag in release.release_tags(repo.root)] == ["library/v1.1.0", "library/v1.0.0", "library/2026.10.1", "library/2026.9.1"]


@pytest.mark.parametrize(
    "changes, apis, kind",
    [
        ({"added": [], "changed": [], "removed": ["a/x"]}, None, release.MAJOR),
        ({"added": ["a/y"], "changed": ["a/x"], "removed": []}, {"a/x": "breaking"}, release.MAJOR),
        ({"added": [], "changed": ["a/x", "a/z"], "removed": []}, {"a/x": "same", "a/z": "compatible"}, release.MINOR),
        ({"added": ["a/y"], "changed": ["a/x"], "removed": []}, {"a/x": "same"}, release.MINOR),
        ({"added": ["a/y"], "changed": [], "removed": []}, None, release.MINOR),
        ({"added": [], "changed": ["a/x"], "removed": []}, {"a/x": "same"}, release.PATCH),
        ({"added": [], "changed": [], "removed": []}, None, None),
    ],
)
def test_the_change_a_release_makes(changes, apis, kind):
    asked = []

    def api(bricks):
        asked.append(bricks)
        return apis

    assert release.release_kind(changes, api) == kind
    # The API check runs only when the changed bricks decide it
    assert asked == ([changes["changed"]] if apis else [])


def test_the_next_version():
    one = (release.SEMVER, 1, 2, 3)
    assert release.next_version(one, release.MAJOR) == (release.SEMVER, 2, 0, 0)
    assert release.next_version(one, release.MINOR) == (release.SEMVER, 1, 3, 0)
    assert release.next_version(one, release.PATCH) == (release.SEMVER, 1, 2, 4)
    # The first semver release, whatever changed
    for kind in (release.MAJOR, release.MINOR, release.PATCH):
        assert release.next_version((release.CALENDAR, 2026, 10, 1), kind) == release.FIRST_SEMVER
        assert release.next_version(None, kind) == release.FIRST_SEMVER


class FakeApi:
    """The API check's stand-in: each brick's change, as `changes` gives it, else same."""

    def __init__(self, changes=None):
        self.changes = changes or {}
        self.asked = []

    def __call__(self, repo, ref, folders, bricks):
        self.asked.append((ref, sorted(bricks)))
        return {brick: self.changes.get(brick, "same") for brick in bricks}


def bump(repo, tmp_path, api=None, **kwargs):
    return release.bump(repo.libraries, tmp_path / "releases.json", api=api or FakeApi(), **kwargs)


def version(repo):
    return release.format_version(release.libraries_version(release.library_folders(repo.libraries)))


def test_the_first_semver_bump_after_a_calendar_release(repo, tmp_path):
    repo.tag("2026.10.1")
    # No brick changed: no bump
    repo.write("py/alpha/alpha/data/prices.csv", "date,price\n2026-10-02,2\n")
    repo.commit()
    assert bump(repo, tmp_path) is None
    assert version(repo) == "2026.10.1"
    # A brick's code changed: 1.0.0, with no API check
    repo.write("py/alpha/alpha/stats/mean.py", brick("return 0"))
    repo.commit()
    api = FakeApi()
    assert bump(repo, tmp_path, api) == "1.0.0"
    assert (version(repo), api.asked) == ("1.0.0", [])


def test_with_no_release_the_first_is_semver(repo, tmp_path):
    assert bump(repo, tmp_path) == "1.0.0"
    # It's the release to tag now
    assert bump(repo, tmp_path) is None


@pytest.mark.parametrize(
    "change, apis, following, asked",
    [
        (lambda repo: repo.remove("py/alpha/alpha/stats/total.py"), {}, "2.0.0", False),
        (lambda repo: repo.write("py/alpha/alpha/stats/mean.py", brick("return 0")), {"alpha/stats.mean": "breaking"}, "2.0.0", True),
        (lambda repo: repo.write("py/alpha/alpha/stats/mean.py", brick("return 0")), {"alpha/stats.mean": "compatible"}, "1.3.0", True),
        (lambda repo: repo.write("py/beta/beta/parse.py", brick()), {}, "1.3.0", False),
        (lambda repo: repo.write("py/alpha/alpha/stats/mean.py", brick("return 0")), {}, "1.2.4", True),
        (lambda repo: repo.write("dagboards/Mean.dgb", '{"format": "dgb/1", "title": "Means"}\n'), {}, None, False),
        (lambda repo: repo.write("py/alpha/alpha/data/prices.csv", "date,price\n2026-10-02,2\n"), {}, None, False),
    ],
    ids=["removed", "api-broke", "api-grew", "added", "code-only", "samples-only", "data-only"],
)
def test_the_bump_after_a_semver_release(repo, tmp_path, change, apis, following, asked):
    repo.set_version("1.2.3")
    tagged = repo.commit()
    repo.tag("1.2.3")
    change(repo)
    repo.commit()
    api = FakeApi(apis)
    assert bump(repo, tmp_path, api) == following
    assert version(repo) == (following or "1.2.3")
    # The API check runs on the changed bricks, since the tag, only when they decide the release
    assert api.asked == ([(tagged, ["alpha/stats.mean"])] if asked else [])


def test_the_api_check_compares_each_brick_at_the_release_and_now(repo, tmp_path, monkeypatch):
    repo.set_version("1.0.0")
    tagged = repo.commit()
    repo.tag("1.0.0")
    repo.write("py/alpha/alpha/stats/mean.py", brick("return 0"))
    repo.write("py/alpha/alpha/stats/median.py", brick())
    repo.commit()
    described = []

    # bridge_core.library's stand-in: each brick's code as its metadata
    def describe(self, python, folder):
        described.append((python, Path(folder).relative_to(Path(folder).parents[1]).as_posix()))
        modules = release.modules_of(release.files_on_disk(folder))
        return {name.partition(".")[2]: {"doc": modules[name][1].decode()} for name in release.brick_ids(folder.name, modules).values()}

    monkeypatch.setattr(release.ApiCheck, "venv", lambda self, folder: f"python-{folder.name}")
    monkeypatch.setattr(release.ApiCheck, "describe", describe)
    # release-api.ts's stand-in, which reads the bricks' metadata as release-api.ts does
    node = tmp_path / "node"
    node.write_text(f"#!{sys.executable}\nimport json, sys\nbricks = json.load(sys.stdin)\n"
                    "print(json.dumps({brick: 'breaking' if apis['after'] != apis['before'] else 'same' for brick, apis in bricks.items()}))\n")
    node.chmod(0o755)
    check = release.ApiCheck(node=str(node))
    folders = release.library_folders(repo.libraries)
    # median wasn't a brick at the release, so it changed no API
    assert check(repo.root, tagged, folders, ["alpha/stats.mean", "alpha/stats.median", "alpha/tidy"]) == {
        "alpha/stats.mean": "breaking", "alpha/stats.median": "same", "alpha/tidy": "same",
    }
    # alpha, at the release, in a worktree, and now; beta has no brick to check
    assert [python for python, _ in described] == ["python-alpha", "python-alpha"]
    assert described[1][1] == "py/alpha"
    # The worktree is gone
    assert len(repo.git("worktree", "list").splitlines()) == 1


def test_the_api_check_says_what_it_needs(repo, tmp_path, monkeypatch):
    repo.set_version("1.0.0")
    tagged = repo.commit()
    folders = release.library_folders(repo.libraries)
    with pytest.raises(release.ReleaseError, match="alpha has no requirements.txt to describe its bricks with"):
        release.ApiCheck().venv(repo.libraries / "alpha")
    monkeypatch.setattr(release.ApiCheck, "venv", lambda self, folder: "python")
    monkeypatch.setattr(release.ApiCheck, "describe", lambda self, python, folder: {"stats.mean": {}})
    for node in (tmp_path / "missing", Path("/bin/false")):
        with pytest.raises(release.ReleaseError, match=r"release-api.ts failed, which needs node and the workspace's packages \(npm ci\)"):
            release.ApiCheck(node=str(node))(repo.root, tagged, folders, ["alpha/stats.mean"])


def test_the_api_check_describes_each_brick_with_its_unpopulated_fields(tmp_path):
    # As the app's model reads metadata: protobuf's JSON leaves out a Dict's MAP container.
    # bridge_core needs these, which CI's release tests don't install.
    for module in ("google.protobuf", "numpy", "pandas"):
        pytest.importorskip(module)
    library = tmp_path / "alpha"
    (library / "alpha").mkdir(parents=True)
    (library / "pyproject.toml").write_text('[project]\nname = "test-alpha"\nversion = "1.0.0"\n\n[tool.bricks]\nname = "alpha"\n')
    (library / "alpha" / "__init__.py").write_text("")
    (library / "alpha" / "call.py").write_text("from typing import Dict\n\ndef handle(procedure: str, params: Dict[str, str] = None) -> str:\n    return procedure\n")
    inputs = release.ApiCheck().describe(sys.executable, library)["call"]["inputs"]
    assert inputs[1] == {"name": "params", "spec": {"dataType": {"multimap": {"values": "STRING", "container": "MAP"}}, "defaultValue": {"none": {}}}}


def test_bump_leaves_a_release_to_tag_alone(repo, tmp_path):
    repo.set_version("1.2.3")
    repo.commit()
    repo.tag("1.2.3")
    repo.set_version("1.3.0")
    repo.write("py/beta/beta/parse.py", brick())
    repo.commit()
    assert bump(repo, tmp_path) is None
    assert version(repo) == "1.3.0"


def test_bump_gives_different_versions_one(repo, tmp_path):
    release.set_version(repo.libraries / "beta" / "pyproject.toml", "0.1.0")
    assert bump(repo, tmp_path) == "1.0.0"
    assert version(repo) == "1.0.0"


def test_bump_records_the_releases_with_the_new_version(repo, tmp_path):
    repo.tag("2026.10.1")
    repo.write("py/beta/beta/parse.py", brick())
    repo.commit()
    bump(repo, tmp_path)
    assert [(entry["version"], entry["previous"], entry["bricks"]["added"]) for entry in json.loads((tmp_path / "releases.json").read_text())["releases"]] == [
        ("2026.10.1", None, ["alpha/stats.mean", "alpha/stats.total", "alpha/tidy", "beta/cast"]),
        ("1.0.0", "2026.10.1", ["beta/parse"]),
    ]


def app(tmp_path, versions=("0.1.0", "0.1.0")):
    """A Pyodide host's folder whose src/packages.json lists the libraries at `versions`, with the
    webR host's beside it."""
    src = tmp_path / "host" / "src"
    src.mkdir(parents=True)
    (tmp_path / "webr-host" / "src").mkdir(parents=True)
    packages = [{"name": "numpy", "version": "2.4.6"}, {"name": "test-alpha", "version": versions[0]}, {"name": "test-beta", "version": versions[1]}]
    (src / "packages.json").write_text(json.dumps(packages, indent=2) + "\n")
    (src / "library-releases.json").write_text("{}\n")
    return tmp_path / "host"


def test_bump_brings_the_app_along(repo, tmp_path):
    repo.tag("2026.10.1")
    repo.write("py/beta/beta/parse.py", brick())
    repo.commit()
    host = app(tmp_path, ("2026.10.1", "2026.10.1"))
    out = tmp_path / "releases.json"
    assert bump(repo, tmp_path, app=host) == "1.0.0"
    packages = json.loads((host / "src/packages.json").read_text())
    assert packages == [{"name": "numpy", "version": "2.4.6"}, {"name": "test-alpha", "version": "1.0.0"}, {"name": "test-beta", "version": "1.0.0"}]
    assert (host / "src/packages.json").read_text() == json.dumps(packages, indent=2) + "\n"
    assert (host / "src/library-releases.json").read_text() == out.read_text()


def test_the_app_must_list_the_libraries(repo, tmp_path):
    host = app(tmp_path)
    (host / "src/packages.json").write_text('[{"name": "test-alpha", "version": "0.1.0"}]\n')
    with pytest.raises(release.ReleaseError, match="lists no test-beta"):
        release.update_app(host, repo.libraries, tmp_path / "releases.json")
    with pytest.raises(release.ReleaseError, match="isn't the Pyodide host's folder"):
        release.update_app(tmp_path / "nothing", repo.libraries, tmp_path / "releases.json")


# What a release needs next


def status(repo, api=None):
    return release.status(repo.libraries, api or FakeApi())


def test_an_untagged_version_is_a_release_to_publish(repo):
    assert status(repo) == {"version": "2026.10.1", "tag": "library/2026.10.1", "tagged": False, "changed": [], "next": None}


def test_a_tagged_version_needs_a_bump_once_its_bricks_change(repo):
    repo.tag("2026.10.1")
    assert status(repo)["tagged"] is True
    assert status(repo)["changed"] == []
    repo.write("py/alpha/alpha/data/prices.csv", "date,price\n2026-10-02,2\n")
    repo.commit()
    assert status(repo)["changed"] == []
    repo.write("py/alpha/alpha/utils/frames.py", "def tidy(x):\n    return list(x)\n")
    repo.write("py/beta/beta/parse.py", brick())
    repo.commit()
    assert status(repo) == {"version": "2026.10.1", "tag": "library/2026.10.1", "tagged": True, "changed": ["alpha/tidy", "beta/parse"], "next": "1.0.0"}
    # Once bumped, the new version is the release to publish
    repo.set_version("1.0.0")
    repo.commit()
    assert status(repo) == {"version": "1.0.0", "tag": "library/v1.0.0", "tagged": False, "changed": [], "next": None}


def test_a_semver_release_s_next_version_follows_its_api(repo):
    repo.set_version("1.0.0")
    repo.commit()
    repo.tag("1.0.0")
    assert status(repo) == {"version": "1.0.0", "tag": "library/v1.0.0", "tagged": True, "changed": [], "next": None}
    repo.write("py/alpha/alpha/stats/mean.py", brick("return 0"))
    repo.commit()
    assert status(repo)["next"] == "1.0.1"
    assert status(repo, FakeApi({"alpha/stats.mean": "breaking"}))["next"] == "2.0.0"


def test_status_refuses_a_tag_newer_than_the_version(repo):
    repo.tag("2026.10.3")
    with pytest.raises(release.ReleaseError, match="library/2026.10.3 is newer"):
        status(repo)


# The release check: a version follows what changed since the release before it


@pytest.fixture
def signatures(tmp_path, monkeypatch):
    """The API check with stand-ins that read each brick's inputs from its handle's parameters, for
    bridge_core.library, and compare them as release-api.ts does, for node: an input gone breaks
    the API, and one added grows it."""

    def describe(self, python, folder):
        modules = release.modules_of(release.files_on_disk(folder))
        described = {}
        for name in release.brick_ids(folder.name, modules).values():
            handle = next(node for node in ast.parse(modules[name][1]).body if isinstance(node, ast.FunctionDef) and node.name == "handle")
            described[name.partition(".")[2]] = {"inputs": [{"name": arg.arg} for arg in handle.args.args]}
        return described

    monkeypatch.setattr(release.ApiCheck, "venv", lambda self, folder: "python")
    monkeypatch.setattr(release.ApiCheck, "describe", describe)
    node = tmp_path / "node"
    node.write_text(f"#!{sys.executable}\nimport json, sys\n"
                    "names = lambda api: {slot['name'] for slot in (api or {}).get('inputs', [])}\n"
                    "def change(apis):\n"
                    "    before, after = names(apis['before']), names(apis['after'])\n"
                    "    return 'breaking' if apis['after'] is None or before - after else 'compatible' if after - before else 'same'\n"
                    "print(json.dumps({brick: change(apis) for brick, apis in json.load(sys.stdin).items()}))\n")
    node.chmod(0o755)
    return release.ApiCheck(node=str(node))


def released(repo, version="1.0.0"):
    """The libraries released as `version`."""
    repo.set_version(version)
    repo.commit()
    repo.tag(version)


def check(repo, api=None):
    return release.check(repo.libraries, api or FakeApi())


def test_a_released_brick_s_input_renamed_needs_a_major(repo, signatures):
    released(repo)
    repo.write("py/alpha/alpha/stats/mean.py", "def handle(values):\n    return sum(values) / len(values)\n")
    for version in ("1.0.1", "1.1.0"):
        repo.set_version(version)
        repo.commit()
        with pytest.raises(release.ReleaseError, match=rf"The libraries carry {version}, but alpha/stats\.mean was removed or broke its API since library/v1\.0\.0, "
                                                       r"which needs a major release, 2\.0\.0 or later: run release.py bump"):
            check(repo, signatures)
    repo.set_version("2.0.0")
    repo.commit()
    assert check(repo, signatures) == {"version": "2.0.0", "tag": "library/v2.0.0", "tagged": False, "previous": "library/v1.0.0", "needs": "2.0.0"}


def test_the_same_change_in_a_new_v02_sub_package_needs_a_minor(repo, signatures):
    released(repo)
    repo.write("py/alpha/alpha/v02/__init__.py", "")
    repo.write("py/alpha/alpha/v02/stats/__init__.py", "")
    repo.write("py/alpha/alpha/v02/stats/mean.py", "def handle(values):\n    return sum(values) / len(values)\n")
    repo.set_version("1.0.1")
    repo.commit()
    with pytest.raises(release.ReleaseError, match=r"alpha/v02\.stats\.mean was added or grew its API since library/v1\.0\.0, which needs a minor release, 1\.1\.0 or later"):
        check(repo, signatures)
    repo.set_version("1.1.0")
    repo.commit()
    assert check(repo, signatures)["needs"] == "1.1.0"


def test_a_released_brick_s_input_added_needs_a_minor(repo, signatures):
    released(repo)
    repo.write("py/alpha/alpha/stats/mean.py", "def handle(x, weights=None):\n    return sum(x) / len(x)\n")
    repo.set_version("1.0.1")
    repo.commit()
    with pytest.raises(release.ReleaseError, match="needs a minor release, 1.1.0 or later"):
        check(repo, signatures)


def test_several_bricks_name_what_they_need(repo):
    released(repo)
    repo.write("py/alpha/alpha/stats/mean.py", brick("return 0"))
    repo.write("py/alpha/alpha/utils/frames.py", "def tidy(x):\n    return list(x)\n")
    repo.set_version("1.1.0")
    repo.commit()
    with pytest.raises(release.ReleaseError, match=r"alpha/stats\.mean, alpha/tidy were removed or broke their API"):
        check(repo, FakeApi({"alpha/stats.mean": "breaking", "alpha/tidy": "breaking"}))


@pytest.mark.parametrize("version", ["1.0.1", "1.1.0", "2.0.0"])
def test_any_later_version_follows_code_only_changes(repo, version):
    released(repo)
    repo.write("py/alpha/alpha/stats/mean.py", brick("return 0"))
    repo.set_version(version)
    repo.commit()
    assert check(repo)["needs"] == "1.0.1"


def test_a_version_with_no_brick_changed_needs_none(repo):
    released(repo)
    repo.write("py/alpha/alpha/data/prices.csv", "date,price\n2026-10-02,2\n")
    repo.set_version("1.0.1")
    repo.commit()
    assert check(repo) == {"version": "1.0.1", "tag": "library/v1.0.1", "tagged": False, "previous": "library/v1.0.0", "needs": None}


def test_a_tagged_version_was_checked_when_it_was_tagged(repo):
    released(repo)
    api = FakeApi({"alpha/stats.mean": "breaking"})
    repo.write("py/alpha/alpha/stats/mean.py", brick("return 0"))
    repo.commit()
    # The bump comes after: until then, the version is the release it was
    assert check(repo, api) == {"version": "1.0.0", "tag": "library/v1.0.0", "tagged": True, "previous": None, "needs": None}
    assert api.asked == []


def test_the_first_semver_release_after_a_calendar_one_is_1_0_0(repo):
    repo.tag("2026.10.1")
    repo.write("py/alpha/alpha/stats/mean.py", brick("return 0"))
    repo.set_version("0.9.0")
    repo.commit()
    with pytest.raises(release.ReleaseError, match=r"but bricks changed since library/2026\.10\.1, and the first semver release is 1\.0\.0, 1\.0\.0 or later"):
        check(repo)
    repo.set_version("1.0.0")
    repo.commit()
    assert check(repo)["needs"] == "1.0.0"
    # A calendar version, from before semver, isn't checked
    assert check(Repo(repo.root.parent / "calendar", version="2026.10.2"))["needs"] is None


def test_the_check_refuses_a_shallow_clone(repo, tmp_path):
    clone = tmp_path / "clone"
    subprocess.run(["git", "clone", "-q", "--depth", "1", f"file://{repo.root}", str(clone)], check=True)
    with pytest.raises(release.ReleaseError, match="This clone is shallow"):
        release.check(clone / "py", FakeApi())


def test_status_refuses_to_publish_a_version_smaller_than_it_needs(repo):
    released(repo)
    repo.remove("py/alpha/alpha/stats/total.py")
    repo.set_version("1.0.1")
    repo.commit()
    with pytest.raises(release.ReleaseError, match="alpha/stats.total was removed or broke its API since library/v1.0.0, which needs a major release, 2.0.0 or later"):
        status(repo)


def test_bump_raises_a_version_smaller_than_it_needs(repo, tmp_path):
    released(repo)
    repo.write("py/beta/beta/parse.py", brick())
    repo.set_version("1.0.1")
    repo.commit()
    assert bump(repo, tmp_path) == "1.1.0"
    assert check(repo)["needs"] == "1.1.0"


def test_notes(repo, tmp_path):
    repo.tag("2026.10.1")
    repo.write("py/beta/beta/parse.py", brick())
    repo.remove("py/alpha/alpha/stats/total.py")
    repo.write("py/alpha/alpha/utils/frames.py", "def tidy(x):\n    return list(x)\n")
    repo.set_version("2026.10.2")
    repo.commit()
    manifest = build(repo, tmp_path)
    text = release.notes(manifest)
    assert text.startswith(f"The default library 2026.10.2: alpha, beta, at {manifest['commit'][:12]}.\n\nSince 2026.10.1: 1 bricks added, 1 changed and 1 removed.\n")
    assert "### Added\n\n- `beta/parse`\n" in text
    assert "### Changed\n\n- `alpha/tidy`\n" in text
    assert "### Removed\n\n- `alpha/stats.total`\n" in text
    for library in manifest["libraries"]:
        assert f"| `{library['wheel']}` | `{library['sha256']}` |" in text
    assert "1 sample dagboard, whose files" in text


def test_the_first_release_s_notes(repo, tmp_path):
    text = release.notes(build(repo, tmp_path))
    assert "The first release: 4 bricks added, 0 changed and 0 removed." in text
    assert "### Changed" not in text


# An R library


def since(repo, version):
    """The bricks changed since the release of `version`."""
    return release.bricks_since(repo.root, repo.git("rev-parse", release.tag_of(release.parse_version(version))), release.library_folders(repo.libraries))


def test_an_r_library_s_bricks_are_its_inst_bricks_files(repo, tmp_path):
    repo.add_r()
    assert bricks(repo, tmp_path)["added"] == ["alpha/stats.mean", "alpha/stats.total", "alpha/tidy", "beta/cast", "gamma/mean", "gamma/ts.scaled"]


@pytest.mark.parametrize(
    "change, changes",
    [
        (lambda repo: repo.write("r/gamma/inst/bricks/mean.R", r_brick("mean(x, na.rm = TRUE)")), {"changed": ["gamma/mean"]}),
        (lambda repo: repo.write("r/gamma/R/scale.R", "scale_by <- function(x, k) k * x\n"), {"changed": ["gamma/mean", "gamma/ts.scaled"]}),
        (lambda repo: repo.write("r/gamma/R/more.R", "twice <- function(x) 2 * x\n"), {"changed": ["gamma/mean", "gamma/ts.scaled"]}),
        (lambda repo: repo.write("r/gamma/DESCRIPTION", DESCRIPTION.format(version="1.0.0") + "Collate: scale.R\n"), {"changed": []}),
        (lambda repo: repo.write("r/gamma/inst/bricks/stats/sd.R", r_brick("sd(x)")), {"added": ["gamma/stats.sd"]}),
        (lambda repo: repo.remove("r/gamma/inst/bricks/ts/scaled.R"), {"removed": ["gamma/ts.scaled"]}),
        (lambda repo: repo.write("r/gamma/tests/testthat/test-mean.R", "test_that('mean', expect_equal(2, 2))\n"), {}),
        (lambda repo: repo.write("r/gamma/NAMESPACE", "export(scale_by)\nexport(twice)\n"), {}),
    ],
    ids=["brick", "package-code", "package-file-added", "same-collate", "added", "removed", "tests", "namespace"],
)
def test_the_r_bricks_a_change_changes(repo, tmp_path, change, changes):
    repo.set_version("1.0.0")
    repo.add_r()
    repo.tag("1.0.0")
    change(repo)
    repo.commit()
    assert since(repo, "1.0.0") == {"added": [], "changed": [], "removed": [], **changes}


def test_an_r_library_s_collate_order_changes_its_bricks(repo, tmp_path):
    repo.set_version("1.0.0")
    repo.add_r()
    repo.write("r/gamma/R/more.R", "twice <- function(x) 2 * x\n")
    repo.commit()
    repo.tag("1.0.0")
    # The order R takes with no Collate field, by name
    repo.write("r/gamma/DESCRIPTION", DESCRIPTION.format(version="1.0.0") + "Collate:\n    'more.R'\n    scale.R\n")
    repo.commit()
    assert since(repo, "1.0.0")["changed"] == []
    repo.write("r/gamma/DESCRIPTION", DESCRIPTION.format(version="1.0.0") + "Collate: scale.R more.R\n")
    repo.commit()
    assert since(repo, "1.0.0")["changed"] == ["gamma/mean", "gamma/ts.scaled"]


def test_an_r_library_carries_the_libraries_version(repo, tmp_path):
    repo.add_r()
    assert version(repo) == "2026.10.1"
    release.set_description_version(repo.root / "r/gamma/DESCRIPTION", "0.1.0")
    with pytest.raises(release.ReleaseError, match=r"The libraries carry different versions \(alpha 2026.10.1, beta 2026.10.1, gamma 0.1.0\)"):
        release.libraries_version(release.library_folders(repo.libraries))
    assert bump(repo, tmp_path) == "1.0.0"
    assert version(repo) == "1.0.0"
    repo.write("r/gamma/DESCRIPTION", "Package: gamma\nTitle: No version\n")
    with pytest.raises(release.ReleaseError, match="DESCRIPTION has no Version"):
        release.libraries_version(release.library_folders(repo.libraries))


def test_bump_moves_an_r_library_s_version_with_its_bricks(repo, tmp_path):
    repo.set_version("1.2.3")
    repo.add_r()
    repo.tag("1.2.3")
    repo.write("r/gamma/inst/bricks/mean.R", r_brick("mean(x, trim = 0.1)"))
    repo.commit()
    api = FakeApi()
    assert bump(repo, tmp_path, api) == "1.2.4"
    assert api.asked == [(repo.git("rev-parse", "library/v1.2.3"), ["gamma/mean"])]
    assert (repo.root / "r/gamma/DESCRIPTION").read_text() == DESCRIPTION.format(version="1.2.4")
    assert version(repo) == "1.2.4"
    repo.commit()
    repo.tag("1.2.4")
    repo.write("r/gamma/inst/bricks/mean.R", r_brick("mean(x)", "x, trim"))
    repo.commit()
    assert bump(repo, tmp_path, FakeApi({"gamma/mean": "breaking"})) == "2.0.0"


def test_the_release_lists_an_r_library_s_bricks_and_its_source_package_but_no_wheel(repo, tmp_path):
    repo.add_r()
    repo.tag("2026.10.1")
    repo.set_version("2026.10.2")
    repo.write("r/gamma/inst/bricks/mean.R", r_brick("mean(x, na.rm = TRUE)"))
    repo.commit()
    manifest = build(repo, tmp_path)
    out = tmp_path / "out"
    assert [library["name"] for library in manifest["libraries"]] == ["alpha", "beta", "gamma"]
    assert manifest["libraries"][2] == {
        "name": "gamma", "distribution": "gamma", "package": "gamma_2026.10.2.tar.gz",
        "sha256": hashlib.sha256((out / "gamma_2026.10.2.tar.gz").read_bytes()).hexdigest(),
    }
    assert "gamma_2026.10.2.tar.gz" in os.listdir(out)
    assert manifest["bricks"]["changed"] == ["gamma/mean"]
    text = release.notes(manifest)
    assert "### R source packages\n\n| Package | SHA-256 |\n|---|---|\n" f"| `gamma_2026.10.2.tar.gz` | `{manifest['libraries'][2]['sha256']}` |\n" in text
    assert "| `gamma_2026.10.2.tar.gz`" not in text.split("### R source packages")[0]
    # Nor does the app list it among the packages it ships
    host = app(tmp_path, ("2026.10.2", "2026.10.2"))
    release.update_app(host, repo.libraries, release.record(repo.libraries, tmp_path / "releases.json") and tmp_path / "releases.json")
    assert [package["name"] for package in json.loads((host / "src/packages.json").read_text())] == ["numpy", "test-alpha", "test-beta"]
    # The webR host lists it instead, for the R runtime's lock
    libraries = tmp_path / "webr-host/src/libraries.json"
    assert libraries.read_text() == json.dumps([{"name": "gamma", "version": "2026.10.2"}], indent=2) + "\n"


def test_the_app_needs_the_webr_host_beside_it_for_an_r_library(repo, tmp_path):
    repo.add_r()
    host = app(tmp_path)
    (tmp_path / "webr-host/src").rmdir()
    with pytest.raises(release.ReleaseError, match="isn't the webR host's folder"):
        release.update_app(host, repo.libraries, tmp_path / "releases.json")


def entries(path):
    """A source package's entries, as (name, type, mode, mtime, uid, gid, uname, gname)."""
    with tarfile.open(path) as tar:
        return [(m.name, m.type, m.mode, m.mtime, m.uid, m.gid, m.uname, m.gname) for m in tar.getmembers()]


def test_an_r_library_s_source_package_is_laid_out_as_r_cmd_build_lays_it_out(repo, tmp_path):
    repo.add_r()
    repo.write("r/gamma/.Rbuildignore", "^notes\\.txt$\n^dev$\n")
    repo.write("r/gamma/notes.txt", "mine\n")
    repo.write("r/gamma/dev/try.R", "1\n")
    repo.write("r/gamma/.hidden", "x\n")
    path = release.build_r_package(repo.root / "r/gamma", tmp_path)
    assert path == tmp_path / "gamma_2026.10.1.tar.gz"
    folder, file = (tarfile.DIRTYPE, 0o755), (tarfile.REGTYPE, 0o644)
    assert [(name, kind, mode) for name, kind, mode, *_ in entries(path)] == [
        ("gamma", *folder),
        ("gamma/DESCRIPTION", *file),
        ("gamma/NAMESPACE", *file),
        ("gamma/R", *folder),
        ("gamma/R/scale.R", *file),
        ("gamma/inst", *folder),
        ("gamma/inst/bricks", *folder),
        ("gamma/inst/bricks/mean.R", *file),
        ("gamma/inst/bricks/ts", *folder),
        ("gamma/inst/bricks/ts/scaled.R", *file),
        ("gamma/tests", *folder),
        ("gamma/tests/testthat", *folder),
        ("gamma/tests/testthat/test-mean.R", *file),
    ]
    assert {tuple(entry[3:]) for entry in entries(path)} == {(release.R_PACKAGE_TIME, 0, 0, "", "")}
    with tarfile.open(path) as tar:
        assert tar.extractfile("gamma/R/scale.R").read() == (repo.root / "r/gamma/R/scale.R").read_bytes()


def test_an_r_library_s_source_package_has_the_same_bytes_for_the_same_files(repo, tmp_path):
    repo.add_r()
    first = release.build_r_package(repo.root / "r/gamma", (tmp_path / "first").mkdir() or tmp_path / "first")
    # Files written again, later, give the same package
    for path in (repo.root / "r/gamma").rglob("*"):
        if path.is_file():
            path.write_bytes(path.read_bytes())
            os.utime(path, (1_900_000_000, 1_900_000_000))
    second = release.build_r_package(repo.root / "r/gamma", (tmp_path / "second").mkdir() or tmp_path / "second")
    assert first.read_bytes() == second.read_bytes()
    # gzip writes no name and no time
    header = first.read_bytes()[:10]
    assert header[3] == 0 and header[4:8] == bytes(4)
    # A change of a file changes it
    repo.write("r/gamma/R/scale.R", "scale_by <- function(x, k) k * x\n")
    third = release.build_r_package(repo.root / "r/gamma", (tmp_path / "third").mkdir() or tmp_path / "third")
    assert third.read_bytes() != first.read_bytes()


def test_r_packages_writes_only_the_r_libraries_packages(repo, tmp_path):
    repo.add_r()
    built = release.build_r_packages(tmp_path / "r", repo.libraries)
    assert built == [{
        "name": "gamma", "distribution": "gamma", "package": "gamma_2026.10.1.tar.gz",
        "sha256": hashlib.sha256((tmp_path / "r/gamma_2026.10.1.tar.gz").read_bytes()).hexdigest(),
    }]
    assert os.listdir(tmp_path / "r") == ["gamma_2026.10.1.tar.gz"]
    # The same bytes as the release's
    assert build(repo, tmp_path)["libraries"][2]["sha256"] == built[0]["sha256"]
    (tmp_path / "r" / "notes.txt").write_text("mine")
    with pytest.raises(release.ReleaseError, match="holds files other than R packages"):
        release.build_r_packages(tmp_path / "r", repo.libraries)
    assert release.build_r_packages(tmp_path / "none", Repo(tmp_path / "plain").libraries) == []
    repo.write("r/gamma/DESCRIPTION", DESCRIPTION.format(version="0.1.0"))
    with pytest.raises(release.ReleaseError, match="carry different versions"):
        release.build_r_packages(tmp_path / "r", repo.libraries)


def test_the_releases_list_an_r_library_s_bricks(repo):
    repo.tag("2026.10.1")
    repo.set_version("2026.10.2")
    repo.add_r()
    listed = release.releases(repo.libraries)
    # A runtime lock lists the R library too, by its package's name
    assert listed["libraries"] == ["test-alpha", "test-beta", "gamma"]
    assert [(entry["version"], entry["bricks"]["added"]) for entry in listed["releases"]] == [
        ("2026.10.1", ["alpha/stats.mean", "alpha/stats.total", "alpha/tidy", "beta/cast"]),
        ("2026.10.2", ["gamma/mean", "gamma/ts.scaled"]),
    ]


def move_beta_and_gamma_together(repo):
    """Moves beta and gamma into one folder that holds both languages, beta/py and beta/r, as
    examples and rexamples move into userlibs/examples."""
    repo.git("mv", "py/beta", "beta-py")
    repo.git("mv", "r/gamma", "beta-r")
    (repo.root / "beta").mkdir()
    repo.git("mv", "beta-py", "beta/py")
    repo.git("mv", "beta-r", "beta/r")
    return repo.commit("Move")


def test_the_libraries_are_found_in_either_layout(repo):
    repo.add_r()
    before = [project["name"] for project in map(release.project_of, release.library_folders(repo.libraries))]
    move_beta_and_gamma_together(repo)
    folders = release.library_folders(repo.libraries)
    assert [folder.relative_to(repo.root).as_posix() for folder in folders] == ["py/alpha", "beta/py", "beta/r"]
    assert [release.project_of(folder)["name"] for folder in folders] == before == ["alpha", "beta", "gamma"]


def test_a_library_that_moved_since_the_release_is_read_where_it_was(repo, tmp_path):
    repo.add_r()
    repo.set_version("1.0.0")
    repo.commit()
    repo.tag("1.0.0")
    move_beta_and_gamma_together(repo)
    # The move alone changes no brick
    assert release.bricks_since(repo.root, release.tag_of(release.parse_version("1.0.0")), release.library_folders(repo.libraries)) == {
        "added": [], "changed": [], "removed": [],
    }
    assert bump(repo, tmp_path) is None
    # A brick changed after it is a patch, in either language
    repo.write("beta/py/beta/cast.py", brick("return repr(x)"))
    repo.write("beta/r/inst/bricks/mean.R", r_brick("mean(x, na.rm = TRUE)"))
    repo.commit()
    assert bricks(repo, tmp_path, unbumped=True) == {"added": [], "changed": ["beta/cast", "gamma/mean"], "removed": []}
    assert bump(repo, tmp_path) == "1.0.1"
    folder = repo.root / "beta" / "py"
    assert release.folder_at(repo.root, "library/v1.0.0", folder) == repo.root / "py" / "beta"
    assert release.folder_at(repo.root, "HEAD", folder) == folder


def test_the_api_check_reads_r_bricks_from_their_code(repo, tmp_path, monkeypatch):
    repo.set_version("1.0.0")
    tagged = repo.add_r()
    repo.write("r/gamma/inst/bricks/mean.R", r_brick("mean(x)", "x, trim"))
    repo.write("r/gamma/inst/bricks/median.R", r_brick("median(x)"))
    repo.remove("r/gamma/inst/bricks/ts/scaled.R")
    repo.commit()

    # An R library needs no venv, no bridge_core and no worktree
    def unused(*args):
        raise AssertionError("an R library needs no venv")

    monkeypatch.setattr(release.ApiCheck, "venv", unused)
    sent = tmp_path / "sent.json"
    node = tmp_path / "node"
    node.write_text(f"#!{sys.executable}\nimport json, sys\nbricks = json.load(sys.stdin)\nopen({str(sent)!r}, 'w').write(json.dumps(bricks))\n"
                    "print(json.dumps({brick: 'breaking' if apis['after'] != apis['before'] else 'same' for brick, apis in bricks.items()}))\n")
    node.chmod(0o755)
    check = release.ApiCheck(node=str(node))
    folders = release.library_folders(repo.libraries)
    assert check(repo.root, tagged, folders, ["gamma/mean", "gamma/median", "gamma/ts.scaled"]) == {
        "gamma/mean": "breaking", "gamma/median": "same", "gamma/ts.scaled": "breaking",
    }
    # Each brick that was there at the release, as its code then and now, or null when it went away
    assert json.loads(sent.read_text()) == {
        "gamma/mean": {"language": "r", "before": r_brick("mean(x)"), "after": r_brick("mean(x)", "x, trim")},
        "gamma/ts.scaled": {"language": "r", "before": r_brick("scale_by(x, 2)"), "after": None},
    }
    assert len(repo.git("worktree", "list").splitlines()) == 1


def test_set_description_version_changes_only_its_version(tmp_path):
    path = tmp_path / "DESCRIPTION"
    path.write_text("Package: x\nDescription: Versions\n    Version: 9\nVersion:  0.1.0\nDepends: R (>= 4.4)\n")
    release.set_description_version(path, "1.2.3")
    assert path.read_text() == "Package: x\nDescription: Versions\n    Version: 9\nVersion:  1.2.3\nDepends: R (>= 4.4)\n"


def test_read_description_joins_continuation_lines():
    assert release.read_description("Package: x\nTitle: A\n  long title\nCollate: 'b.R'\n\ta.R\n") == {"Package": "x", "Title": "A long title", "Collate": "'b.R' a.R"}


# The releases the app ships


def test_releases_lists_every_tag_and_then_the_version(repo, tmp_path):
    repo.tag("2026.10.1")
    repo.set_version("2026.10.2")
    repo.write("py/alpha/alpha/stats/mean.py", brick("return 0"))
    repo.commit()
    repo.tag("2026.10.2")
    repo.set_version("2026.11.1")
    repo.remove("py/alpha/alpha/stats/total.py")
    repo.write("py/beta/beta/parse.py", brick())
    repo.commit()
    assert release.releases(repo.libraries) == {
        "format": "library-releases/1",
        "libraries": ["test-alpha", "test-beta"],
        "notes": "https://github.com/micro-quant/dagboard/releases/tag/library/{version}",
        "releases": [
            {"version": "2026.10.1", "previous": None, "bricks": {"added": ["alpha/stats.mean", "alpha/stats.total", "alpha/tidy", "beta/cast"], "changed": [], "removed": []}},
            {"version": "2026.10.2", "previous": "2026.10.1", "bricks": {"added": [], "changed": ["alpha/stats.mean"], "removed": []}},
            {"version": "2026.11.1", "previous": "2026.10.2", "bricks": {"added": ["beta/parse"], "changed": [], "removed": ["alpha/stats.total"]}},
        ],
    }


def test_a_tagged_version_ends_the_releases_at_its_tag(repo):
    repo.tag("2026.10.1")
    # Bricks changed under it since, which build refuses until bumped, aren't its release's
    repo.write("py/alpha/alpha/stats/mean.py", brick("return 0"))
    repo.commit()
    assert [(entry["version"], entry["bricks"]["changed"]) for entry in release.releases(repo.libraries)["releases"]] == [("2026.10.1", [])]


def test_releases_leave_out_tags_newer_than_the_version(repo):
    repo.tag("2026.10.1")
    repo.tag("2026.11.1")
    assert [entry["version"] for entry in release.releases(repo.libraries)["releases"]] == ["2026.10.1"]


def test_record_writes_the_releases(repo, tmp_path):
    out = tmp_path / "releases.json"
    assert release.record(repo.libraries, out) == json.loads(out.read_text())
    assert out.read_text().endswith("]\n}\n")


def test_releases_refuse_a_shallow_clone(repo, tmp_path):
    repo.write("py/beta/beta/parse.py", brick())
    repo.commit()
    clone = tmp_path / "clone"
    subprocess.run(["git", "clone", "-q", "--depth", "1", f"file://{repo.root}", str(clone)], check=True)
    with pytest.raises(release.ReleaseError, match="This clone is shallow"):
        release.releases(clone / "py")


def test_this_repos_releases_are_recorded():
    repo = Path(release.git_text(release.LIBRARIES, "rev-parse", "--show-toplevel"))
    if release.git_text(repo, "rev-parse", "--is-shallow-repository") == "true":
        pytest.skip("a shallow clone may lack the release tags")
    assert json.loads(release.RELEASES.read_text()) == release.releases(), "run release.py record, and commit releases.json"


@pytest.mark.slow
def test_this_repos_version_follows_what_changed():
    # The API check may make the libraries' venvs, and needs node with the workspace's packages
    repo = Path(release.git_text(release.LIBRARIES, "rev-parse", "--show-toplevel"))
    if release.git_text(repo, "rev-parse", "--is-shallow-repository") == "true":
        pytest.skip("a shallow clone may lack the release tags")
    release.check()


def test_set_version_changes_only_the_projects_version(tmp_path):
    path = tmp_path / "pyproject.toml"
    path.write_text('[tool.x]\nversion = "9"\n\n[project]  # the package\nname = "x"\nversion = "0.1.0"  # pinned\n\n[tool.y]\nversion = "8"\n')
    release.set_version(path, "2026.10.1")
    assert path.read_text() == '[tool.x]\nversion = "9"\n\n[project]  # the package\nname = "x"\nversion = "2026.10.1"  # pinned\n\n[tool.y]\nversion = "8"\n'


def test_this_repos_libraries_carry_one_version():
    # The R libraries too, by name, in either layout
    folders = release.library_folders()
    assert [release.project_of(folder)["name"] for folder in folders] == ["brickutils", "examples", "rexamples"]
    assert release.libraries_version(folders) >= (release.CALENDAR, 2026, 10, 1)


# Releases that pip builds


@pytest.mark.slow
def test_a_release_from_a_clean_clone(tmp_path):
    origin = Repo(tmp_path / "origin")
    origin.tag("2026.10.1")
    origin.set_version("2026.10.2")
    origin.write("py/alpha/alpha/stats/mean.py", brick("return 0"))
    # The script, beside py/ as in userlibs/
    origin.write("release/release.py", Path(release.__file__).read_text())
    head = origin.commit()
    clone = tmp_path / "clone"
    subprocess.run(["git", "clone", "-q", str(origin.root), str(clone)], check=True)
    out = tmp_path / "out"
    result = subprocess.run([sys.executable, str(clone / "release" / "release.py"), "build", "--out", str(out)], capture_output=True, text=True)
    assert result.returncode == 0, result.stderr
    assert result.stdout == (
        f"{out}: library 2026.10.2, test_alpha-2026.10.2-py3-none-any.whl, test_beta-2026.10.2-py3-none-any.whl, 1 sample; "
        "since library/2026.10.1, 0 bricks added, 1 changed and 0 removed\n"
    )
    manifest = json.loads((out / "manifest.json").read_text())
    assert (manifest["commit"], manifest["dirty"], manifest["previous"]["tag"], manifest["bricks"]["changed"]) == (head, False, "library/2026.10.1", ["alpha/stats.mean"])
    for library in manifest["libraries"]:
        assert hashlib.sha256((out / library["wheel"]).read_bytes()).hexdigest() == library["sha256"]
        with zipfile.ZipFile(out / library["wheel"]) as wheel:
            assert f"{library['name']}/__init__.py" in wheel.namelist()
            assert "Version: 2026.10.2\n" in wheel.read(f"test_{library['name']}-2026.10.2.dist-info/METADATA").decode()


@pytest.mark.slow
def test_this_repos_libraries_build(tmp_path):
    manifest = release.build(tmp_path / "out", since="HEAD")
    version = manifest["version"]
    assert [library.get("wheel") or library["package"] for library in manifest["libraries"]] == [
        f"microquant_brickutils-{version}-py3-none-any.whl",
        f"microquant_examples-{version}-py3-none-any.whl",
        f"rexamples_{version}.tar.gz",
    ]
    # Each sample the index lists, with the index
    index = json.loads((tmp_path / "out" / "dagboards" / "index.json").read_text())
    dagboards = [sample["path"] for sample in manifest["samples"] if sample["path"].endswith(".dgb")]
    assert len(dagboards) == len(index["samples"]) > 0
