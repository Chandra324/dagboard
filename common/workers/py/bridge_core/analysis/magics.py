"""IPython's own syntax in a notebook cell, blanked in place so that the rest parses as Python with
its line numbers unchanged.

- Line magics (`%matplotlib inline`), shell escapes (`!ls`) and help (`df?`, `?df`) become a blank
  line, or `pass` inside a block, as IPython reads them: at the start of a statement, not inside a
  string or brackets. `%time <statement>` keeps its statement, which IPython runs.
- An assignment from one (`files = !ls`, `x = %who_ls`) keeps its targets, bound to `...`, which is
  no literal, so later uses still find them.
- A cell magic on the cell's first line: `%%time`, `%%timeit` and `%%capture` run the rest of the cell
  as Python, so only that line is blanked (`%%capture out` binds out). Any other makes the cell
  unsupported, since its body isn't Python that runs.
- `%pip install` and `!pip install`, and conda's, list the packages they install.
"""
import re
import shlex

# Cell magics whose cell is Python that runs as written
PYTHON_CELL_MAGICS = {"time", "timeit", "capture"}

ASSIGNED = re.compile(r"^([A-Za-z_]\w*(?:\s*,\s*[A-Za-z_]\w*)*)\s*=\s*([%!])")
INSTALLERS = {"pip", "pip3", "conda", "mamba", "micromamba"}
# Options of pip and conda install that take a value, as their own word
VALUE_OPTIONS = {
    "-r", "--requirement", "-c", "--constraint", "-e", "--editable", "-i", "--index-url", "--extra-index-url",
    "-f", "--find-links", "-t", "--target", "--prefix", "--root", "--src", "--platform", "--python-version",
    "--implementation", "--abi", "--upgrade-strategy", "--channel", "-n", "--name", "-p", "--file",
}
SHELL_OPERATORS = {"&&", "||", ";", "|", ">", ">>", "<", "&"}
PACKAGE_NAME = re.compile(r"[A-Za-z0-9](?:[A-Za-z0-9._-]*[A-Za-z0-9])?(?=$|[\[<>=!~;@ ])")


class Cell:
    """A code cell's source with IPython's syntax blanked: `code` parses as Python where the cell
    is Python. `magics` lists what was blanked, `packages` what the installs name, and `unsupported`
    names the cell magic that makes the cell unsupported, or is None."""

    def __init__(self, code, magics, packages, unsupported):
        self.code = code
        self.magics = magics
        self.packages = packages
        self.unsupported = unsupported


def blank(source):
    """The Cell for a code cell's source."""
    lines = source.split("\n")
    magics, packages = [], []
    start = 0
    while True:
        while start < len(lines) and not lines[start].strip():
            start += 1
        if start == len(lines) or not lines[start].lstrip().startswith("%%"):
            break
        text = lines[start].strip()
        words = text[2:].split()
        name = words[0] if words else ""
        magics.append(magic(start + 1, "cell-magic", name, text))
        if name not in PYTHON_CELL_MAGICS:
            return Cell("", magics, packages, name)
        # %%capture [--no-stderr] [--no-stdout] [--no-display] [name]
        target = words[-1] if name == "capture" and len(words) > 1 and not words[-1].startswith("-") else None
        lines[start] = f"{target} = ..." if target and target.isidentifier() else ""
        start += 1

    scanner = Scanner()
    i = start
    while i < len(lines):
        line = lines[i]
        if not scanner.at_statement_start():
            scanner.scan(line)
            i += 1
            continue
        stripped = line.lstrip()
        indent = line[: len(line) - len(stripped)]
        code_part = scanner.code_part(line).rstrip()
        found = None
        assigned = ASSIGNED.match(stripped)
        if stripped.startswith("%"):
            found = "line-magic", stripped.lstrip("%")
        elif stripped.startswith("!"):
            found = "shell", stripped.lstrip("!")
        elif assigned:
            kind = "line-magic" if assigned.group(2) == "%" else "shell"
            found = kind, stripped[assigned.end() :].lstrip("%!")
        elif code_part.lstrip().startswith("?") or (code_part.endswith("?") and code_part.strip()):
            found = "help", code_part.strip().strip("?").strip()
        if not found:
            scanner.scan(line)
            i += 1
            continue

        # A magic continues on the next line after a backslash, as IPython joins them
        last = i
        while lines[last].rstrip().endswith("\\") and last + 1 < len(lines):
            last += 1
        text = " ".join(lines[n].strip().removesuffix("\\").strip() for n in range(i, last + 1))
        kind, rest = found
        rest = " ".join(part.strip().removesuffix("\\").strip() for part in [rest, *lines[i + 1 : last + 1]])
        words = rest.split()
        name = rest if kind == "help" else (words[0] if words else "")
        magics.append(magic(i + 1, kind, name, text))
        if kind in ("line-magic", "shell"):
            packages += installs(i + 1, rest)

        if kind == "line-magic" and name == "time" and not assigned and len(words) > 1:
            # %time <statement>: IPython runs the statement, so keep it, at the line's indent
            lines[i] = indent + stripped.lstrip("%").removeprefix("time").lstrip()
            scanner.scan(lines[i])
            i += 1
            continue
        if assigned:
            lines[i] = f"{indent}{assigned.group(1)} = ..."
        else:
            lines[i] = f"{indent}pass" if indent else ""
        for n in range(i + 1, last + 1):
            lines[n] = ""
        i = last + 1
    return Cell("\n".join(lines), magics, packages, None)


def magic(line, kind, name, text):
    return {"line": line, "kind": kind, "name": name, "text": text}


def installs(line, command):
    """The packages that a %pip or %conda magic, or a shell escape running pip or conda, installs:
    `command` is what follows the % or !."""
    try:
        words = shlex.split(command)
    except ValueError:
        words = command.split()
    packages = []
    for at, word in enumerate(words[:-1]):
        tool = word.replace("\\", "/").rsplit("/", 1)[-1]
        if tool not in INSTALLERS or words[at + 1] != "install":
            continue
        manager = "pip" if tool.startswith("pip") else tool
        skip = False
        for spec in words[at + 2 :]:
            if spec in SHELL_OPERATORS:
                break
            if skip:
                skip = False
            elif spec.startswith("-"):
                skip = spec in VALUE_OPTIONS
            elif "/" not in spec and ":" not in spec and (match := PACKAGE_NAME.match(spec)):
                packages.append({"name": match.group(0), "spec": spec, "manager": manager, "line": line})
        break
    return packages


class Scanner:
    """Follows strings, brackets and backslash continuations line by line, to tell whether a line
    starts a statement, which is where IPython reads its own syntax."""

    def __init__(self):
        self.quote = None  # the open string's quote, ''' or \"\"\" across lines
        self.depth = 0
        self.continued = False

    def at_statement_start(self):
        return self.quote is None and self.depth == 0 and not self.continued

    def code_part(self, line):
        """The line up to its comment, for a line that starts a statement."""
        end = self._walk(line, dry=True)
        return line if end is None else line[:end]

    def scan(self, line):
        comment = self._walk(line)
        if self.quote in ("'", '"'):
            # A one-quote string ends at the line's end, unless a backslash continues it
            if not line.endswith("\\"):
                self.quote = None
        self.continued = self.quote is None and comment is None and line.endswith("\\")

    def _walk(self, line, dry=False):
        """Moves through the line, and returns where its comment starts, or None."""
        quote, depth = self.quote, self.depth
        i, n, comment = 0, len(line), None
        while i < n:
            c = line[i]
            if quote:
                if c == "\\":
                    i += 2
                    continue
                if line.startswith(quote, i):
                    i += len(quote)
                    quote = None
                    continue
                i += 1
                continue
            if c == "#":
                comment = i
                break
            if c in "\"'":
                quote = c * 3 if line.startswith(c * 3, i) else c
                i += len(quote)
                continue
            if c in "([{":
                depth += 1
            elif c in ")]}":
                depth = max(0, depth - 1)
            i += 1
        if not dry:
            self.quote, self.depth = quote, depth
        return comment
