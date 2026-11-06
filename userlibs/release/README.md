# Library releases

`release.py` releases the default library: the libraries in `../py`, `brickutils` and `examples`, the R libraries in `../r`, `rexamples`, and their samples, in `../dagboards` and `../answers`.
A release is what the rest reads of the library: its wheels, its R libraries' source packages, its samples, and a manifest of what changed.

## The version

Every library always carries one version, in its `pyproject.toml`, or an R library's `DESCRIPTION`: semver, `X.Y.Z`, such as `1.0.0`.
A release is the commit tagged `library/vX.Y.Z`.
The releases before `1.0.0` were calendar ones, `YYYY.M.N`, such as `2026.10.1`, tagged `library/YYYY.M.N` without a `v`.
A version is written as PEP 440 normalizes it, as a wheel's file name has it, so with no zero before a calendar month: March was `2026.3.1`.
A semver major has at most three digits, so that no version reads as a calendar one.
- **Order:** every calendar release comes before the semver ones.
  Never compare versions as PEP 440 does, which puts `1.0.0` before `2026.10.1`: `releases.json` lists the releases in their order.

```bash
python userlibs/release/release.py bump [--python <exe>] [--node <exe>]
```

`bump` sets every library's version to the release after the newest tag, by what changed since it:
- **major** when a brick was removed, or its API broke: an input or output removed or retyped, or a required input added;
- **minor** when a brick was added, or its API only grew: an optional input or an output added, a default changed, a slot moved;
- **patch** when only bricks' code changed;
- **none** when no brick changed, as when only the samples or data files did.

The first release after a calendar one, or none, is `1.0.0`, whatever changed.
It does nothing when the version is already a release to tag, newer than every tag's.
It records the releases with the new version too (below).

A brick's API is its inputs and outputs, from its metadata as `bridge_core.library` describes the library at the tag and now.
An R brick's comes from its roxygen tags, which `release-api.ts` reads from its code at the tag and now, as the app's build does.
The Pyodide host's `build/release-api.ts` compares them with `brick-api.ts`'s `releaseApiCheck`, the check the editor and the monoserver use.
It runs only when bricks' code changed since a semver release, and needs:
- a venv of each library's `requirements.txt`, which `--python` makes in `.build/` here and keeps while they're the same;
- `node`, `--node`, with the workspace's packages (`npm ci` at the root).
The Pyodide host's `src/packages.json` lists the version too, and its tests fail until it matches, as does its copy of the releases, `src/library-releases.json`.
So does the webR host's `src/libraries.json`, beside it, for the R libraries.
`bump --app singleuser/workers/pyodide-host` brings all three along, so a bump is one command:

```bash
python userlibs/release/release.py bump --app singleuser/workers/pyodide-host
```

## Building a release

```bash
python userlibs/release/release.py build [--out <dir>] [--since <ref>] [--python <exe>] [--unbumped]
```

`build` writes into `<dir>`, `dist/` here by default, which it empties first:
- each Python library's wheel, as the Pyodide host's build makes it: `pip wheel --no-deps` of its folder;
- each R library's source package, `<Package>_<Version>.tar.gz`, such as `rexamples_1.2.0.tar.gz`, laid out as `R CMD build` lays it out: a folder named for the package, with the files `R CMD build` keeps, so none hidden or matched by its `.Rbuildignore`;
  Python's `tarfile` writes it with the same time, no owner, fixed modes and its files in order, and gzip with no name or time, so the same files always give the same bytes, and no R is needed;
  it leaves out the `Packaged` line `R CMD build` adds to the `DESCRIPTION`, which names when and by whom;
- the samples, as they are: `dagboards/`, each a `.dgb` file, with their `index.json`, and `answers/`, the web answers recorded for them ([the samples](../dagboards/README.md));
- `manifest.json`: the format, `library-release/1`, the version, the commit, whether the libraries or the samples had changes not committed (`dirty`), the previous release, each library's wheel, or an R library's source package (`package`), with its SHA-256, each sample's file with its SHA-256 (`samples`), and the bricks `added`, `changed` and `removed` since the previous release.

A brick's id is `<library>/<module.path>`, as a `.dgb` file names it, such as `examples/stats.fit`.
A brick changed when its module changed, or a module of its library that importing it runs: its packages' `__init__.py` and the modules it imports, theirs too.
Data files, tests and the `pyproject.toml` change no brick.
An R library's brick is a file in its `inst/bricks/`, whose path with dots is its module path, such as `rexamples/ts.stl`.
It changed when its file changed, or the package code in `R/`, which the hosts attach before any of its bricks runs, or the order its `DESCRIPTION`'s `Collate` gives it.
Its tests, `NAMESPACE` and the rest of its `DESCRIPTION` change no brick.

The previous release is the newest release tag in HEAD's history whose version is older than the libraries', or `<ref>` with `--since`.
With no tag, every brick is added.
A shallow clone may lack the tags, so `build` refuses one unless `--since` names the previous release.
The Pyodide host's build takes the libraries only from a release it builds here, with `--since HEAD` ([the library's release](../../singleuser/workers/pyodide-host/README.md#the-librarys-release)), the R libraries' source packages too.

```bash
python userlibs/release/release.py r-packages [--out <dir>]
```

`r-packages` writes only the R libraries' source packages into `<dir>`, `dist/` here by default, which it empties first, as `build` writes them.
It needs no pip, so the webR host's build takes its R libraries from them ([the webR host](../../singleuser/workers/webr-host/README.md)).
The app and the site take the samples from the release through the same place, which in the tree is the folder the release copies them from.
A sample's change changes no brick, so it needs no new version.

## The releases the app ships

```bash
python userlibs/release/release.py record [--out <file>]
```

`record` writes `releases.json` here: every release's bricks, which the app ships, so that a dagboard built with an older library can say which of its bricks changed since.
It lists each release tag in HEAD's history, oldest first, with the bricks added, changed and removed since the tag before it, and then the libraries' version, since the newest tag older than it, unless a tag has it.
It also names the libraries' distributions, Python's and R's, which a bundle's runtime lock lists with their versions, and where a release's notes are, its GitHub release, with `{version}` for its version as its tag spells it, `v1.0.0` for a semver one.
It comes from the tags, which CI's shallow clones lack, so the repo keeps it, and `record` refuses a shallow clone.
Run it after a change to the bricks, and commit it: `release_test.py` fails in a full clone until it matches.
The Pyodide host's `src/library-releases.json` is a copy of it, which its tests check ([the host](../../singleuser/workers/pyodide-host/README.md#the-assets)).

## Cutting a release

A release workflow runs on each change to `userlibs/` and on a schedule:
- **When the libraries' version has no tag,** it tags the commit `library/vX.Y.Z`, builds the release there and publishes it as a GitHub release: the wheels, the R source packages, `manifest.json`, the samples in `samples.zip`, and the notes, which list the bricks added, changed and removed.
  It publishes a tagged version that has no GitHub release yet the same way.
- **When the version is tagged and bricks changed since,** it proposes the change that `bump --app` makes, and the run after it is merged releases it.
  The changes merged while that's open go into the same release.

Three commands serve it, and work by hand too:

```bash
python userlibs/release/release.py status            # the version, whether it's tagged, the bricks changed since, the next version
python userlibs/release/release.py check             # whether a version not tagged yet follows what changed (below)
python userlibs/release/release.py notes [<manifest.json>]   # a release's notes, in Markdown
```

## The release check

```bash
python userlibs/release/release.py check [--python <exe>] [--node <exe>]
```

`check` is the library's check against the previous tag: a version that isn't tagged yet must be at least the release that `bump` would choose after the newest tag older than it.
So a minor or patch release removes no brick and changes no brick's API, and only a major may: a brick changed in a released module needs a major, and the same change in a new module, such as a `v02` sub-package, a minor.
It prints, as JSON, the version, its tag, whether it's tagged, the previous release's tag, and the version it needs, and refuses a smaller one, naming the bricks that need more.
- **A tagged version** was checked when it was tagged, and a calendar one, from before semver, isn't.
- **`status` runs it** on a version that isn't tagged, so the release workflow tags no version smaller than its changes need.
- **`bump` raises** such a version to the one it needs.
- **It needs the tags,** so it refuses a shallow clone, as CI's are, and the API check's venvs and node, as `bump` does.

## Rules

- **The version moves with the bricks.** When the bricks changed since the release tagged with the libraries' own version, `build` refuses and says how to bump it.
  `--unbumped` builds them under that version anyway, for a build that isn't a release.
- **Nothing here goes into the libraries' folders.** Each `py/<lib>` folder builds on its own.
- **The script needs only Python 3.11 or later, git, and pip,** which fetches hatchling to build the wheels.
  The API check, which only `bump` and `status` run, also needs the libraries' requirements and node (above).

## Tests

```bash
python3 -m venv .venv && . .venv/bin/activate && pip install -r requirements.txt pytest
python -m pytest -m "not slow"
python -m pytest -m slow   # pip builds the wheels, fetching hatchling
```
