"""Analyses code to import into microQuant without running or importing any of it,
with the standard library only: python -m bridge_core.analysis <file>

analyze(filename, data) takes a Jupyter notebook's or a Python module's bytes and returns its
analysis, a dict valid against common/contracts/ai/code-analysis.json: the steps (a notebook's
cells, a module's # %% cells or its top-level code), the names each defines, uses and changes, the
flow between them, the candidate parameters and outputs, the imports and packages, a notebook's saved
outputs and the issues. The same bytes give the same result, in CPython and in Pyodide. python.py
reads the steps' code, with the modules its docstring lists.

read_code(filename, data, steps) gives the source of the steps the analysis names, which it doesn't
hold, and reads what analyze refuses too: a notebook in another nbformat or for another kernel by
its cells, and any other text, such as a CSV, as one step.

analyze_project(filename, data) takes a project's zip and returns its overview, valid against
common/contracts/ai/project-analysis.json (project.py): its files, the project's modules each
imports, the packages, which of its workbooks hold formulas, and what it leaves out. analyze,
read_code and the sheet functions below read one of its files, by its path in the zip, as `member`.

analyze_sheet(filename, data) takes an Excel workbook's bytes (.xlsx or .xlsm), or a CSV file's
(.csv), which it reads as a workbook with one table (csvbook.py), and returns its
analysis, valid against common/contracts/ai/sheet-analysis.json: its data tables, inputs,
formula groups, outputs, charts and the values Excel saved, with no model. sheet_tables
gives each table's CSV, by the path of its data file, and read_sheet the cells of ranges, with a
table's rows and a group's values past the first ten withheld. sheet.py splits the workbook into
its parts, with the modules its docstring lists.
"""
import ast
import codecs
import io
import json
import tokenize

from bridge_core.analysis import magics, module, notebook, project, python, sheet, xlsx

SCHEMA_VERSION = 1
# How deep code may nest before it's parsed, as its tokens estimate it. Pyodide's stack overflows,
# which stops the runtime, when its parser meets a few thousand levels.
MAX_NESTING = 500
# The deepest syntax tree the walker reads, in nodes, which keeps it far from the recursion limit
MAX_DEPTH = 100
TOO_DEEP = "The code nests too deeply to read"
# The most source read_code gives at once, in UTF-8 bytes
MAX_SOURCE = 100 * 1024
# The step read_code gives for a file it reads whole
FILE_STEP = "file"
# Keywords that nest an expression, as an operator does
NESTING_KEYWORDS = {"if", "else", "lambda", "not", "await", "yield", "and", "or", "in", "is", "for", "from"}


class AnalysisError(Exception):
    """The file can't be analysed. The message says why, for the user."""


def analyze(filename, data, member=None):
    """The analysis of a file, from its name and bytes, or of the file at `member`, a path in a
    project's zip, named `<zip>/<path>`. Raises AnalysisError for a file it can't read."""
    filename, data = member_of(filename, data, member)
    name = filename.lower()
    try:
        if name.endswith(".ipynb"):
            return analyze_notebook(filename, data)
        if name.endswith(".py"):
            return analyze_module(filename, data)
    except (notebook.NotebookError, module.ModuleError) as err:
        raise AnalysisError(str(err)) from None
    raise AnalysisError(f"{filename} isn't a Jupyter notebook (.ipynb) or a Python module (.py), which are what can be analysed")


def analyze_project(filename, data):
    """A project's overview, from its zip's name and bytes. Raises AnalysisError for a zip it can't read."""
    if not filename.lower().endswith(".zip"):
        raise AnalysisError(f"{filename} isn't a zip (.zip), which is what a project is read from")
    try:
        return project.analyze(filename, data)
    except project.ProjectError as err:
        raise AnalysisError(str(err)) from None


def member_of(filename, data, member):
    """The file to read, its name and bytes: the file itself, or the one at `member` in its zip."""
    if member is None:
        return filename, bytes(data)
    if not filename.lower().endswith(".zip"):
        raise AnalysisError(f"{filename} isn't a zip (.zip), so it has no file {member}")
    try:
        return project.member(filename, data, member)
    except project.ProjectError as err:
        raise AnalysisError(str(err)) from None


def analyze_sheet(filename, data, member=None):
    """An Excel workbook's analysis, or a CSV file's, as one table, from its name and bytes,
    or of the workbook at `member` in a project's zip, as analyze reads one. Raises AnalysisError
    for a file it can't read."""
    return _sheet(sheet.analyze, filename, data, member)


def sheet_tables(filename, data, member=None):
    """An Excel workbook's tables, or a CSV file's one, as the CSV of each data file the analysis
    names: [{path, text}]. `member` reads the workbook at that path in a project's zip, as
    analyze_sheet does."""
    return _sheet(sheet.tables, filename, data, member)


def read_sheet(filename, data, ranges=None, member=None):
    """The cells of an Excel workbook's ranges, such as Orders!A1:D20, a sheet, a table or a defined
    name, or of every sheet when `ranges` is None: {file, cells, withheld, truncated}. `member`
    reads the workbook at that path in a project's zip, as analyze_sheet does. Raises
    AnalysisError for a range the workbook doesn't have."""
    return _sheet(sheet.read, filename, data, member, None if ranges is None else list(ranges))


def _sheet(read, filename, data, member, *args):
    filename, data = member_of(filename, data, member)
    # A project's CSV files are the data its code reads, not spreadsheets
    if member is not None and not sheet.is_workbook(filename):
        raise AnalysisError(f"{filename} isn't an Excel workbook (.xlsx or .xlsm), which is what can be read as a spreadsheet")
    if not sheet.is_sheet(filename):
        raise AnalysisError(f"{filename} isn't an Excel workbook (.xlsx or .xlsm) or a CSV file (.csv), which is what can be read as a spreadsheet")
    try:
        return read(filename, data, *args)
    except xlsx.WorkbookError as err:
        raise AnalysisError(str(err)) from None


def analyze_notebook(filename, data):
    source, cells = notebook.read(filename, data)
    program = python.Program()
    steps, saved = [], []
    highest = None
    for index, cell in enumerate(cells):
        step = python.Step(cell.id, index, cell.tags)
        program.steps.append(step)
        parsed = False
        if cell.kind == "code":
            parsed = read_step(program, step, cell.source, shows_table=cell.shows_table)
            if cell.execution_count is not None:
                if highest is not None and cell.execution_count < highest:
                    program.issue(
                        "execution-order",
                        f"This cell ran as In [{cell.execution_count}], after a cell above it ran as In [{highest}]",
                        step.id,
                    )
                highest = max(highest or 0, cell.execution_count)
        steps.append(entry(step, cell.kind, filename, 1, notebook.line_count(cell.source), parsed, cell.execution_count, cell.heading))
        if cell.outputs:
            saved.append({"step": cell.id, "outputs": cell.outputs})
    return result(program, source, steps, saved)


def analyze_module(filename, data):
    source, text = module.read(filename, data)
    parts = module_parts(text)[1]
    program = python.Program()
    steps = []
    for index, part in enumerate(parts):
        step = python.Step(part.id, index, part.tags)
        program.steps.append(step)
        parsed = part.kind == "code" and read_step(program, step, part.code, part.first, ipython=part.cell)
        steps.append(entry(step, part.kind, filename, part.start, part.end, parsed, None, part.heading))
    return result(program, source, steps, [])


def module_parts(text):
    """A module's lines and steps: its # %% cells, its top-level code, or, when it doesn't parse, the
    whole module, whose issue says where."""
    lines = text.split("\n")
    parts = module.cells(lines)
    if parts is None:
        tree = parse(text)
        parts = module.top_level(tree, lines) if tree else [module.whole(lines)]
    return lines, parts


def read_code(filename, data, steps=None, member=None):
    """The source of a file's steps, by the ids its analysis gives them, or of every step when
    `steps` is None, without their outputs: {file, steps: [{id, kind, lines, source, truncated}],
    omitted}. A notebook in another nbformat or for another kernel is read by its cells, and any
    other text whole, as the step FILE_STEP. At most MAX_SOURCE of source is given, in the file's
    order: the step that passes it is cut at a line end, with `truncated` and the lines given, and
    the steps after it are named in `omitted`. `member` reads the file at that path in a project's
    zip, as analyze does. Raises AnalysisError for a file that isn't text, that is over 20 MB, or
    that has no step of a name asked for."""
    filename, data = member_of(filename, data, member)
    if len(data) > notebook.MAX_SIZE:
        raise AnalysisError(f"{filename} is {len(data) / 2**20:.1f} MB, over the {notebook.MAX_SIZE // 2**20} MB a file can be")
    found = file_steps(filename, data)
    if steps is not None:
        asked = list(dict.fromkeys(steps))
        known = {id for id, *_ in found}
        missing = [id for id in asked if id not in known]
        if missing:
            raise AnalysisError(f"{filename} has no step {', '.join(map(str, missing))}")
        found = [f for f in found if f[0] in asked]
    given, omitted, room = [], [], MAX_SOURCE
    for id, kind, start, end, source in found:
        encoded = source.encode("utf-8", "surrogatepass")
        if len(encoded) <= room:
            given.append(code_step(id, kind, start, end, source, False))
            room -= len(encoded)
            continue
        # The first step that doesn't fit is cut after its last whole line that does
        cut = encoded[:room].rfind(b"\n") if room else -1
        if cut >= 0:
            kept = encoded[:cut].decode("utf-8", "surrogatepass")
            given.append(code_step(id, kind, start, start + kept.count("\n"), kept, True))
        else:
            omitted.append(id)
        room = 0
    return {"file": filename, "steps": given, "omitted": omitted}


def file_steps(filename, data):
    """Every step of a file, as (id, kind, first line, last line, source)."""
    name = filename.lower()
    if name.endswith(".ipynb"):
        try:
            cells = notebook.sources(notebook.load(filename, data))
        except notebook.NotebookError:
            pass
        else:
            return [(id, kind, 1, notebook.line_count(source), source) for id, kind, source in cells]
    elif name.endswith(".py"):
        try:
            text = module.read(filename, data)[1]
        except module.ModuleError:
            pass
        else:
            lines, parts = module_parts(text)
            return [(p.id, p.kind, p.start, p.end, "\n".join(lines[p.start - 1 : p.end])) for p in parts]
    text = decode(filename, data).replace("\r\n", "\n").replace("\r", "\n")
    return [(FILE_STEP, "code" if name.endswith(".py") else "raw", 1, notebook.line_count(text), text)]


def decode(filename, data):
    """A text file's text: in the Unicode encoding its byte order mark names, else UTF-8, else
    Windows' Western encoding, else Latin-1, which reads any bytes. Raises AnalysisError for a file
    with a NUL byte outside UTF-16 or UTF-32, as text files have none."""
    for bom, encoding in ((codecs.BOM_UTF32_LE, "utf-32"), (codecs.BOM_UTF32_BE, "utf-32"), (codecs.BOM_UTF8, "utf-8-sig"),
                          (codecs.BOM_UTF16_LE, "utf-16"), (codecs.BOM_UTF16_BE, "utf-16")):
        if data.startswith(bom):
            try:
                return data.decode(encoding)
            except UnicodeDecodeError:
                break
    if b"\0" in data:
        raise AnalysisError(f"{filename} isn't text, so it has no code to read")
    for encoding in ("utf-8", "cp1252"):
        try:
            return data.decode(encoding)
        except UnicodeDecodeError:
            pass
    return data.decode("latin-1")


def code_step(id, kind, start, end, source, truncated):
    return {"id": id, "kind": kind, "lines": {"start": start, "end": end}, "source": source, "truncated": truncated}


def parse(code):
    """The code's syntax tree, or None when it doesn't parse or nests too deeply to."""
    if nesting_too_deep(code):
        return None
    try:
        return ast.parse(code)
    except (SyntaxError, ValueError, RecursionError, MemoryError):
        return None


def entry(step, kind, filename, start, end, parsed, count, heading):
    """A step's entry in the result, whose names are filled in once every step is read."""
    return {
        "id": step.id,
        "kind": kind,
        "file": filename,
        "lines": {"start": start, "end": end},
        "parsed": parsed,
        "executionCount": count,
        "heading": heading,
        "tags": step.tags,
        "defines": [],
        "uses": [],
        "mutates": [],
        "magics": sorted(step.magics, key=lambda m: m["line"]),
    }


def result(program, source, steps, saved):
    flow, parameters, outputs, imports, issues = program.finish()
    for found, step in zip(steps, program.steps):
        found["defines"] = list(step.defines)
        found["uses"] = list(step.uses)
        found["mutates"] = list(step.mutates)
    return {
        "schemaVersion": SCHEMA_VERSION,
        "language": "python",
        "source": source,
        "steps": steps,
        "flow": flow,
        "parameters": parameters,
        "outputs": outputs,
        "imports": imports,
        "savedOutputs": saved,
        "issues": issues,
    }


def read_step(program, step, source, first=1, ipython=True, shows_table=False):
    """Reads a code step's source into it, and says whether it parsed. The source starts on line
    `first` of its file, so its lines are the file's. `ipython` says it runs as a notebook cell
    does: IPython's syntax is blanked, and its last expression's value is shown."""
    blanked = magics.blank(source) if ipython else magics.Cell(source, [], [], None)
    offset = first - 1
    read_magics(program, step, blanked, offset)
    if blanked.unsupported is not None:
        program.issue(
            "unsupported-cell-magic",
            f"The cell runs under %%{blanked.unsupported}, so it isn't read as Python",
            step.id,
            blanked.magics[-1]["line"],
        )
        return False
    return parse_and_add(program, step, blanked, offset, first, ipython, shows_table)


def read_magics(program, step, blanked, offset):
    """Adds what blanking a step's IPython syntax found, at its lines in the file: its magics to the
    step, the packages they install to the program, and an issue for each %run, which makes the
    step opaque."""
    for found in blanked.magics:
        found["line"] += offset
    step.magics += blanked.magics
    for package in blanked.packages:
        program.packages.append({**package, "line": package["line"] + offset, "step": step.id, "_index": step.index, "_seq": program.next()})
    for found in blanked.magics:
        if found["kind"] == "line-magic" and found["name"] == "run":
            program.issue("unresolved-run", f"{found['text']} runs another file, which the analysis doesn't read", step.id, found["line"])
            step.opaque = True


def parse_and_add(program, step, blanked, offset, first, ipython, shows_table):
    """Parses a step's code, with its IPython syntax blanked, and adds it to the program, and says
    whether it did. Code that doesn't parse, or nests too deep to read safely, gives a parse-error
    issue instead."""
    code = blanked.code
    deep = nesting_too_deep(code)
    if not deep:
        try:
            tree = ast.parse(code)
        except SyntaxError as err:
            program.issue("parse-error", f"{type(err).__name__}: {err.msg}", step.id, err.lineno and err.lineno + offset, err.offset)
            return False
        except UnicodeEncodeError as err:
            # A notebook's JSON can hold a lone surrogate, which isn't text
            line, column = code.count("\n", 0, err.start) + 1, err.start - code.rfind("\n", 0, err.start)
            program.issue("parse-error", "The code holds a lone surrogate, which isn't text Python can read", step.id, line + offset, column)
            return False
        except ValueError as err:
            program.issue("parse-error", str(err), step.id)
            return False
        except (RecursionError, MemoryError):
            deep = None, None
        else:
            deep = too_deep(tree, code)
    if deep:
        line, column = deep
        program.issue("parse-error", TOO_DEEP, step.id, line and line + offset, column)
        return False
    hidden = any(m["kind"] == "cell-magic" and m["name"] in ("timeit", "capture") for m in blanked.magics)
    program.add(step, tree, code, shows_table, displays=ipython and not hidden, first=first)
    return True


def nesting_too_deep(code):
    """Where code first nests more than MAX_NESTING deep, as a line and a column from 1, or None,
    found from its tokens without parsing it. An indent counts two levels, an open bracket one, and
    each operator, dot or nesting keyword since the last comma in its brackets one, which counts at
    least as many levels as the syntax tree has."""
    counts, total, indent = [0], 0, 0
    try:
        for token in tokenize.generate_tokens(io.StringIO(code).readline):
            kind, text = token.type, token.string
            if kind == tokenize.INDENT:
                indent += 1
            elif kind == tokenize.DEDENT:
                indent -= 1
            elif kind == tokenize.NEWLINE:
                counts, total = [0], 0
            elif kind == tokenize.OP and text in ("(", "[", "{"):
                counts.append(0)
            elif kind == tokenize.OP and text in (")", "]", "}"):
                if len(counts) > 1:
                    total -= counts.pop()
            elif kind == tokenize.OP and text in (",", ";"):
                total -= counts[-1]
                counts[-1] = 0
            elif kind == tokenize.OP or (kind == tokenize.NAME and text in NESTING_KEYWORDS):
                counts[-1] += 1
                total += 1
            if 2 * indent + len(counts) + total > MAX_NESTING:
                return token.start[0], token.start[1] + 1
    except (tokenize.TokenError, SyntaxError, UnicodeEncodeError):
        # The parser reports what the tokenizer can't read, such as a lone surrogate from JSON
        pass
    return None


def too_deep(tree, code):
    """Where the tree first gets deeper than MAX_DEPTH, as a line and a column from 1, or None."""
    lines = code.split("\n")
    stack = [(tree, 0, (None, None))]
    while stack:
        node, depth, place = stack.pop()
        if hasattr(node, "lineno") and node.lineno <= len(lines):
            column = len(lines[node.lineno - 1].encode("utf-8")[: node.col_offset].decode("utf-8", "ignore")) + 1
            place = node.lineno, column
        if depth > MAX_DEPTH:
            return place
        stack.extend((child, depth + 1, place) for child in ast.iter_child_nodes(node))
    return None


def to_json(analysis):
    """The analysis as the command prints it: the same analysis gives the same bytes."""
    return json.dumps(analysis, indent=2, ensure_ascii=False, allow_nan=False) + "\n"
