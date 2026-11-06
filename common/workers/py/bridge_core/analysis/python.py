"""Reads Python steps in order without running or importing them: the names each step defines, uses
and changes, the flow between the steps, and their candidate parameters and outputs, imports and
issues. A step is a notebook's cell, or a module's cell or top-level code.

- **Names.** A step defines the names it binds at its top level, and uses those it reads before
  binding them. A function's or a class's body runs when it's called, so the global names it reads
  are uses of the steps that call it or name it, through the functions it names too.
- **Annotations.** Annotations aren't uses: Python 3.14, which the single-user edition runs, reads
  them only when asked (PEP 649), as `from __future__ import annotations` does. A type
  statement's value is read the same way, like a function's body, and type parameters (`[T]`) are
  bound in their own scope.
- **Changes.** A step changes a name it didn't bind when it assigns to an item or attribute of it
  (`df["x"] = ...`), deletes one, assigns to it with an operator (`total += 1`), passes
  `inplace=True` to its method, or calls its method as a statement whose result it drops, as
  `items.append(x)` does. A change is a use, and the flow takes it as a new definition.
- **Flow.** Each use links to the step that last defined or changed the name, in step order, since a
  dagboard runs top to bottom.

This module holds the program, which reads the steps in turn and finishes the analysis. The code
it reads them with is beside it, and each module imports only those above it in this list:

- vocabulary: the names, libraries and calls the analysis recognises, as tables;
- names: the dotted path of a name, and the global names a function or class reads and binds;
- candidates: a candidate parameter's entry, and the input a literal could become;
- values: a literal's value, and whether an expression gives a data frame or a figure;
- outputs: the charts, prints, displays and files a step's calls make, and what it shows;
- parameters: the paths, URLs, arguments, environment variables and widgets its calls take;
- walker: the Walker, which walks a step's syntax tree, with the three modules above as mixins.

Callers import every name from here, so this module re-exports the names of those modules too.
"""
import bisect

from bridge_core.analysis.candidates import input_for, is_date, parameter, strip
from bridge_core.analysis.names import (
    COMPREHENSIONS,
    Function,
    class_bases,
    dotted,
    outer_arguments,
    parameter_names,
    root,
    scope_nodes,
    summarize,
    type_parameters,
    walrus_targets,
)
from bridge_core.analysis.values import MAX_VALUE
from bridge_core.analysis.vocabulary import (
    ARGUMENT_OPTIONS,
    ARGUMENT_TYPES,
    BUILTINS,
    CHART_METHODS,
    CHART_MODULES,
    DATE_CALLS,
    DATE_PARSERS,
    ENV_FUNCTIONS,
    FIGURE_FUNCTIONS,
    FLAG_ACTIONS,
    FRAME_FUNCTIONS,
    FRAME_INDEXERS,
    GROUPERS,
    HISTORY,
    INTERACT,
    IPYTHON_NAMES,
    ISO_DATE,
    ISO_DATETIME,
    MODULE_NAMES,
    MUTATORS,
    PANDAS_KINDS,
    PATH_KEYWORDS,
    PLOTLY_EXPRESS,
    PLOTLY_FIGURES,
    PLOTLY_TRACES,
    PLOTTING,
    PURE_METHODS,
    PYPLOT,
    READER_FUNCTIONS,
    REDUCERS,
    SEABORN,
    SHOW_METHODS,
    UPPER_CASE,
    URL,
    VALUE_ATTRIBUTES,
    VALUE_METHODS,
    WIDGET_INPUTS,
    WIDGET_MODULES,
    WRITER_FUNCTIONS,
    WRITER_METHODS,
)
from bridge_core.analysis.walker import Walker


class Step:
    """One step's names, as the walker finds them."""

    def __init__(self, id, index, tags):
        self.id = id
        self.index = index
        self.tags = tags
        self.defines = {}  # name: line
        self.uses = {}  # name: (line, column, the function it's read through, or None)
        self.mutates = {}  # name: line
        self.magics = []
        self.opaque = False  # an import * or %run, which may bind any name


class Program:
    """The steps read so far, and what they bound, in step order."""

    def __init__(self):
        self.steps = []
        self.aliases = {}  # a name an import bound: the module or object it names, as a dotted path
        self.functions = {}  # a function's or class's name: its Function
        self.frames = set()  # names bound to a data frame or series, as far as can be told
        self.figures = set()  # names bound to a figure, axes or chart
        self.widgets = set()
        self.classes = set()  # the classes the code defines
        self.instances = set()  # names bound to an instance of one, in any scope
        self.bound = set()  # every name a step bound, so far
        self.bindings = {}  # name: how many times the steps bind it
        self.mutated = set()
        self.constants = {}  # name: (step, line, value, value type)
        self.reader_names = {}  # a name given to a reader as a path: (call, line)
        self.env_seen = set()
        self.argparse = False  # whether the code imports argparse
        self.argv_seen = set()
        self.parameters = []
        self.outputs = []
        self.modules = []
        self.packages = []
        self.issues = []
        self.seq = 0

    def next(self):
        self.seq += 1
        return self.seq

    def add(self, step, tree, code, shows_table, displays=True, first=1):
        """Reads a step's parsed code, which starts on line `first` of its file. `shows_table` says
        its saved result is a table, and `displays` whether its last expression's value is shown, as
        it isn't under %%timeit."""
        Walker(self, step, code, shows_table, displays, first).run(tree)

    def closure(self, name):
        """The global names a function or class reads when called, through the functions it names,
        and those it binds, each sorted."""
        reads, writes, seen, stack = set(), set(), set(), [name]
        while stack:
            current = stack.pop()
            function = self.functions.get(current)
            if function is None or current in seen:
                continue
            seen.add(current)
            reads |= function.reads
            writes |= function.writes
            stack.extend(sorted(function.reads))
        return sorted(reads - {name}), sorted(writes)

    def issue(self, code, message, step, line=None, column=None):
        self.issues.append({"code": code, "message": message, "step": step, "line": line, "column": column})

    def finish(self):
        """The flow, parameters, outputs, imports and issues, once every step is read."""
        steps = self.steps
        edges = self.link_uses()
        flow = [
            {"from": steps[a].id, "to": steps[b].id, "names": sorted(names)}
            for (a, b), names in sorted(edges.items(), key=lambda e: (e[0][1], e[0][0]))
        ]
        self.add_constants(edges)

        def rank(p):
            step = steps[p["_index"]]
            if "parameters" in step.tags or p["kind"] == "argument":
                first = 0
            else:
                first = 1 if p.get("_constant") and UPPER_CASE.match(p["name"]) else 2
            return first, p["_index"], p["line"], p["_seq"]

        parameters = [strip(p) for p in sorted(self.parameters, key=rank)]
        by_place = lambda e: (e["_index"], e["line"], e["_seq"])  # noqa: E731
        outputs = [strip(o) for o in sorted(self.outputs, key=by_place)]
        modules = [strip(m) for m in sorted(self.modules, key=by_place)]
        packages = [strip(p) for p in sorted(self.packages, key=by_place)]
        index = {step.id: step.index for step in steps}
        issues = sorted(
            self.issues,
            key=lambda i: (index.get(i["step"], -1), i["line"] or 0, i["column"] or 0, i["code"], i["message"]),
        )
        return flow, parameters, outputs, {"modules": modules, "packages": packages}, issues

    def link_uses(self):
        """Links each step's uses to the step that last defined or changed each name, and reports a
        name no step has defined by then, unless an opaque step at or above it may bind it. A step's
        uses lose the builtins and IPython's history that no step bound. Returns the links, as
        {(from index, to index): names}."""
        steps = self.steps
        last, edges, opaque_from = {}, {}, None
        definers = {}  # name: the indexes of the steps that define it, in order
        for step in steps:
            for name in step.defines:
                definers.setdefault(name, []).append(step.index)
        for step in steps:
            if step.opaque and opaque_from is None:
                opaque_from = step.index
            kept = {}
            for name, (line, column, via) in step.uses.items():
                if name in last:
                    edges.setdefault((last[name], step.index), set()).add(name)
                    kept[name] = None
                    continue
                if name in BUILTINS or HISTORY.match(name):
                    continue
                kept[name] = None
                through = f" (through {via})" if via else ""
                indexes = definers.get(name, [])
                at = bisect.bisect_left(indexes, step.index)
                later = steps[indexes[at]] if at < len(indexes) else None
                if later is step:
                    message = f"{name} is used{through} before this step defines it"
                elif later:
                    message = f"{name} is used{through} before any step defines it: step {later.id} does, later"
                elif opaque_from is not None and opaque_from <= step.index:
                    continue
                else:
                    message = f"{name} is used{through}, and no step defines it"
                self.issue("undefined-name", message, step.id, line, column)
            step.uses = kept
            for name in [*step.defines, *step.mutates]:
                last[name] = step.index
        return edges

    def add_constants(self, edges):
        """Adds the constants that are candidate parameters: each name bound once to a literal and
        never changed, that a step tagged `parameters` binds, a reader takes as its path, or another
        step reads, by the links `edges`."""
        steps = self.steps
        read_elsewhere = {(a, name) for (a, b), names in edges.items() for name in names if a != b}
        for name, (index, line, value, value_type, seq) in self.constants.items():
            if self.bindings.get(name) != 1 or name in self.mutated:
                continue
            reader = self.reader_names.get(name)
            tagged = "parameters" in steps[index].tags
            if not (tagged or reader or (index, name) in read_elsewhere):
                continue
            kind, call, candidate = "constant", None, input_for(value, value_type)
            if isinstance(value, str) and URL.match(value):
                kind, candidate = "url", "text"
            if reader:
                call = reader
                if kind != "url":
                    kind, candidate = "path", "file"
            found = parameter(steps[index], kind, name, line, call, value, value_type, candidate, None, seq)
            self.parameters.append({**found, "_constant": True})
