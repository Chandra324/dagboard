"""Walks one Python step's syntax tree in order, for the names it binds, uses and changes, and its
candidate parameters and outputs. The Walker reads names and statements itself, and its calls
through its mixins: outputs.py for outputs, parameters.py for parameters and values.py for
values."""
import ast

from bridge_core.analysis.names import (
    COMPREHENSIONS,
    Function,
    class_bases,
    dotted,
    outer_arguments,
    parameter_names,
    root,
    summarize,
    type_parameters,
    walrus_targets,
)
from bridge_core.analysis.outputs import OutputsMixin
from bridge_core.analysis.parameters import ParametersMixin
from bridge_core.analysis.values import ValuesMixin
from bridge_core.analysis.vocabulary import BUILTINS, MUTATORS, PURE_METHODS, SHOW_METHODS, WRITER_METHODS


class Walker(OutputsMixin, ParametersMixin, ValuesMixin, ast.NodeVisitor):
    """Walks one step's code in order, for the names it binds, uses and changes and the candidates it
    holds. Inside a function, class or lambda body (depth > 0), names belong to that body, so only
    candidates are read there."""

    def __init__(self, program, step, code, shows_table, displays, first=1):
        self.p = program
        self.step = step
        self.code = code
        self.lines = code.split("\n")
        self.offset = first - 1
        self.shows_table = shows_table
        self.displays_result = displays
        self.local = set()
        self.depth = 0
        self.scoped_aliases = []
        self.handled = set()  # ids of nodes already read as a parameter
        self.shown = set()  # ids of calls already read as an output, or that show one
        self.charts = set()  # ids of chart calls
        self.argv = {}  # ids of the sys.argv[n] an assignment binds: the name, and the conversion
        self.type_parameters = set()  # ids of the names in a generic class's bases that read its type parameters
        self.top = None

    def run(self, tree):
        for i, statement in enumerate(tree.body):
            self.top = statement
            if self.kernel_call(statement):
                continue
            if isinstance(statement, ast.Expr):
                self.expression_statement(statement, i == len(tree.body) - 1)
            else:
                self.visit(statement)

    # Names

    def load(self, name, node):
        """Reads a name at the step's top level: a use of it and, for a function or class, a use of
        each global name it reads and a binding of each it binds, through the functions it names."""
        if self.depth:
            return
        reads, writes = self.p.closure(name) if name in self.p.functions else ((), ())
        self.use(name, node)
        for read in reads:
            self.use(read, node, via=name)
        for write in writes:
            self.store(write, node)

    def use(self, name, node, via=None):
        """Records the step's first use of a name it hasn't bound itself."""
        if name not in self.local and name not in self.step.uses:
            self.step.uses[name] = (self.line(node), self.column(node), via)

    def store(self, name, node):
        """Records a binding of a name at the step's top level, which forgets what the name was
        bound to before."""
        if self.depth:
            return
        self.local.add(name)
        self.step.defines.setdefault(name, self.line(node))
        self.p.bindings[name] = self.p.bindings.get(name, 0) + 1
        self.p.bound.add(name)
        self.p.aliases.pop(name, None)
        self.p.functions.pop(name, None)
        self.p.frames.discard(name)
        self.p.figures.discard(name)
        self.p.widgets.discard(name)
        self.p.classes.discard(name)
        self.p.instances.discard(name)

    def mutate(self, name, node):
        """Records a change to a name at the step's top level, unless it names an import or a
        builtin. A change to a name the step didn't bind is a use of it too."""
        if self.depth or name is None or self.alias(name) is not None or self.is_builtin(name):
            return
        self.p.mutated.add(name)
        if name in self.local:
            return
        self.use(name, node)
        self.step.mutates.setdefault(name, self.line(node))
        self.local.add(name)

    def alias(self, name):
        """The dotted path an imported name stands for, from the innermost scope that imports it, or
        None."""
        for aliases in reversed(self.scoped_aliases):
            if name in aliases:
                return aliases[name]
        return self.p.aliases.get(name)

    def is_builtin(self, name):
        """Whether a name is a builtin's that no step has bound."""
        return name in BUILTINS and name not in self.local and name not in self.p.bound

    def resolve(self, node):
        """The dotted path a name or attribute chain names through an import, such as pandas.read_csv
        for pd.read_csv, or None."""
        path = dotted(node)
        if path is None:
            return None
        head, _, rest = path.partition(".")
        module = self.alias(head)
        if module is None:
            return None
        return f"{module}.{rest}" if rest else module

    def line(self, node):
        """A node's line in its file, from 1."""
        return node.lineno + self.offset

    def column(self, node):
        """A node's column from 1, in characters: the AST counts UTF-8 bytes from 0."""
        line = self.lines[node.lineno - 1] if node.lineno <= len(self.lines) else ""
        return len(line.encode("utf-8")[: node.col_offset].decode("utf-8", "ignore")) + 1

    def text(self, node):
        """A node's source on one line, cut to 200 characters, as an entry's call."""
        segment = ast.get_source_segment(self.code, node) or ast.unparse(node)
        segment = " ".join(segment.split())
        return segment if len(segment) <= 200 else segment[:199] + "…"

    # Statements

    def kernel_call(self, statement):
        """A statement that calls get_ipython() is IPython's, as a magic is: it's listed and not
        read, but the names it assigns are bound."""
        if self.is_builtin("get_ipython") and any(
            isinstance(n, ast.Call) and isinstance(n.func, ast.Name) and n.func.id == "get_ipython"
            for n in ast.walk(statement)
        ):
            text = " ".join(self.lines[statement.lineno - 1 : statement.end_lineno]).strip()
            self.step.magics.append({"line": self.line(statement), "kind": "kernel", "name": "get_ipython", "text": text})
            if isinstance(statement, ast.Assign):
                for target in statement.targets:
                    for name in ast.walk(target):
                        if isinstance(name, ast.Name):
                            self.store(name.id, name)
            return True
        return False

    def expression_statement(self, statement, last):
        """Reads an expression statement: a method call whose result is dropped changes its
        object, and a cell's last expression is an output when its value is shown."""
        value = statement.value
        self.visit(value)
        if isinstance(value, ast.Call) and self.drops_a_change(value, last and self.displays_result):
            self.mutate(root(value.func), value)
        elif last and self.displays_result and not self.suppressed(statement) and self.displays(value):
            kind = "table" if self.shows_table or self.frame_valued(value) else "value"
            self.output(value, kind, None, self.names_in([value]))

    def drops_a_change(self, call, last):
        """Whether a call, as a statement, changes the object whose method it calls. `last` says the
        step shows its value."""
        if not isinstance(call.func, ast.Attribute) or id(call) in self.shown:
            return False
        name = root(call.func)
        if name is None or self.alias(name) is not None or self.is_builtin(name):
            return False
        method = call.func.attr
        if method in SHOW_METHODS or method in WRITER_METHODS or method in PURE_METHODS:
            return False
        return method in MUTATORS or not last

    def visit_Name(self, node):
        if id(node) in self.type_parameters:
            return
        if isinstance(node.ctx, ast.Load):
            self.load(node.id, node)
        elif isinstance(node.ctx, ast.Store):
            self.store(node.id, node)
        elif not self.depth:
            self.use(node.id, node)

    def assign(self, target):
        """Binds an assignment's target: a name, each name of a tuple or list, or, for an item or
        an attribute, a change to the name it starts from."""
        if isinstance(target, ast.Name):
            self.store(target.id, target)
        elif isinstance(target, (ast.Tuple, ast.List)):
            for element in target.elts:
                self.assign(element)
        elif isinstance(target, ast.Starred):
            self.assign(target.value)
        elif isinstance(target, (ast.Subscript, ast.Attribute)):
            self.visit(target.value)
            if isinstance(target, ast.Subscript):
                self.visit(target.slice)
            self.mutate(root(target), target)

    def visit_Assign(self, node):
        single = node.targets[0].id if len(node.targets) == 1 and isinstance(node.targets[0], ast.Name) else None
        if single and isinstance(node.value, ast.Call) and self.widget_class(node.value):
            self.widget(node.value, single)
        if single:
            value, conversion = node.value, None
            if isinstance(value, ast.Call) and len(value.args) == 1 and not value.keywords:
                value, conversion = value.args[0], value.func
            if self.argv_position(value) is not None:
                self.argv[id(value)] = single, conversion
        self.visit(node.value)
        facts = self.facts(node.value)
        for target in node.targets:
            self.assign(target)
        if single and isinstance(node.value, ast.Call) and isinstance(node.value.func, ast.Name) and node.value.func.id in self.p.classes:
            self.p.instances.add(single)
        if not self.depth:
            self.track(node.targets, node.value, node, *facts)

    def visit_AnnAssign(self, node):
        if node.value:
            self.visit(node.value)
            facts = self.facts(node.value)
        self.assign(node.target)
        if node.value and not self.depth:
            self.track([node.target], node.value, node, *facts)

    def visit_AugAssign(self, node):
        target = node.target
        if isinstance(target, ast.Name):
            self.load(target.id, target)
            self.visit(node.value)
            if not self.depth:
                self.p.bindings[target.id] = self.p.bindings.get(target.id, 0) + 1
            self.mutate(target.id, target)
        else:
            self.visit(target.value)
            if isinstance(target, ast.Subscript):
                self.visit(target.slice)
            self.visit(node.value)
            self.mutate(root(target), target)

    def facts(self, value):
        """What a value is, before its assignment rebinds the names it reads: a frame, a figure, a widget."""
        return self.frame_valued(value), self.figure_valued(value), bool(self.widget_class(value))

    def track(self, targets, value, statement, frame, figure, widget):
        """What an assignment at the step's top level binds: frames, figures, widgets and literals."""
        for target in targets:
            if isinstance(target, ast.Name):
                if frame:
                    self.p.frames.add(target.id)
                if figure:
                    self.p.figures.add(target.id)
                if widget:
                    self.p.widgets.add(target.id)
                if statement is self.top:
                    self.constant(target.id, target, value)
            elif isinstance(target, (ast.Tuple, ast.List)):
                names = [e for e in target.elts if isinstance(e, ast.Name)]
                if figure:
                    self.p.figures |= {n.id for n in names}
                if (
                    statement is self.top
                    and isinstance(value, (ast.Tuple, ast.List))
                    and len(value.elts) == len(target.elts) == len(names)
                ):
                    for name, element in zip(names, value.elts):
                        self.constant(name.id, name, element)

    def constant(self, name, node, value):
        found = self.literal(value)
        if found and found[1] != "NoneType":
            self.p.constants[name] = (self.step.index, self.line(node), found[0], found[1], self.p.next())

    def visit_For(self, node):
        self.visit(node.iter)
        self.assign(node.target)
        for statement in [*node.body, *node.orelse]:
            self.visit(statement)

    visit_AsyncFor = visit_For

    def visit_withitem(self, node):
        self.visit(node.context_expr)
        if node.optional_vars:
            self.assign(node.optional_vars)

    def visit_ExceptHandler(self, node):
        if node.type:
            self.visit(node.type)
        if node.name:
            self.store(node.name, node)
        for statement in node.body:
            self.visit(statement)

    def visit_Delete(self, node):
        for target in node.targets:
            if isinstance(target, ast.Name):
                if not self.depth:
                    self.use(target.id, target)
            else:
                self.assign(target)

    def visit_NamedExpr(self, node):
        self.visit(node.value)
        self.assign(node.target)

    def visit_MatchAs(self, node):
        if node.pattern:
            self.visit(node.pattern)
        if node.name:
            self.store(node.name, node)

    def visit_MatchStar(self, node):
        if node.name:
            self.store(node.name, node)

    def visit_MatchMapping(self, node):
        self.generic_visit(node)
        if node.rest:
            self.store(node.rest, node)

    def visit_Import(self, node):
        for alias in node.names:
            bound = alias.asname or alias.name.split(".")[0]
            self.module(node, alias.name, None, alias.asname)
            self.bind_alias(bound, alias.name if alias.asname else bound, node)

    def visit_ImportFrom(self, node):
        module = "." * node.level + (node.module or "")
        for alias in node.names:
            self.module(node, module, alias.name, alias.asname)
            if alias.name == "*":
                self.p.issue("import-star", f"from {module} import * can bind any name, so the names it brings aren't followed", self.step.id, self.line(node), self.column(node))
                if not self.depth:
                    self.step.opaque = True
                continue
            self.bind_alias(alias.asname or alias.name, f"{module}.{alias.name}", node)

    def module(self, node, module, name, alias):
        """Adds an import to the step's imports."""
        if module == "argparse":
            self.p.argparse = True
        self.p.modules.append({"module": module, "name": name, "alias": alias, "step": self.step.id, "line": self.line(node), "_index": self.step.index, "_seq": self.p.next()})

    def bind_alias(self, name, path, node):
        """Binds the name an import gives as an alias of its dotted path, in the step or in the
        scope that imports it."""
        if self.depth:
            self.scoped_aliases[-1][name] = path
            return
        self.store(name, node)
        self.p.aliases[name] = path

    def visit_FunctionDef(self, node):
        interacted = self.interact_decorators(node)
        for decorator in node.decorator_list:
            self.visit(decorator)
        for part in outer_arguments(node.args):
            self.visit(part)
        self.store(node.name, node)
        if not self.depth:
            reads, writes = summarize(node)
            self.p.functions[node.name] = Function(reads, writes, node)
            if interacted:
                # interact calls the function it decorates, at once
                self.load(node.name, node)
        self.nested(node.body)

    visit_AsyncFunctionDef = visit_FunctionDef

    def visit_ClassDef(self, node):
        for part in node.decorator_list:
            self.visit(part)
        bases = class_bases(node)
        self.type_parameters |= {id(name) for name in parameter_names(bases, type_parameters(node))}
        for part in bases:
            self.visit(part)
        self.store(node.name, node)
        if not self.depth:
            reads, writes = summarize(node)
            self.p.functions[node.name] = Function(reads, writes, None)
            self.p.classes.add(node.name)
        self.nested(node.body)

    def visit_TypeAlias(self, node):
        """A type statement: its value is read when it's used, as a function's body is."""
        self.store(node.name.id, node.name)
        if not self.depth:
            reads, _ = summarize(node)
            self.p.functions[node.name.id] = Function(reads, set(), None)

    def visit_Lambda(self, node):
        for part in outer_arguments(node.args):
            self.visit(part)
        self.scope(node, [node.body])

    def visit_comprehension_scope(self, node):
        parts = [node.elt] if not isinstance(node, ast.DictComp) else [node.key, node.value]
        for generator in node.generators:
            parts += [generator.iter, *generator.ifs]
        self.scope(node, parts)

    visit_ListComp = visit_SetComp = visit_DictComp = visit_GeneratorExp = visit_comprehension_scope

    def scope(self, node, parts):
        """A lambda or comprehension: it runs where it's written, so what it reads is the step's."""
        if not self.depth:
            reads, _ = summarize(node)
            for name in sorted(reads):
                self.load(name, node)
        self.nested(parts)
        if isinstance(node, COMPREHENSIONS):
            for target in walrus_targets(node):
                self.store(target.id, target)

    def nested(self, nodes):
        """Reads nodes in the scope of a function, class, lambda or comprehension body."""
        self.depth += 1
        self.scoped_aliases.append({})
        try:
            for node in nodes:
                self.visit(node)
        finally:
            self.depth -= 1
            self.scoped_aliases.pop()

    # Calls

    def visit_Call(self, node):
        func = node.func
        if isinstance(func, ast.Name) and func.id in ("exec", "eval", "globals") and self.is_builtin(func.id):
            what = "globals() can read and bind any name" if func.id == "globals" else f"{func.id} runs code given as text"
            self.p.issue("dynamic-code", f"{what}, which the analysis can't follow", self.step.id, self.line(node), self.column(node))
        if not self.chart(node) and not self.printed(node) and not self.written(node):
            if isinstance(func, ast.Attribute) and func.attr in SHOW_METHODS:
                self.shown.add(id(node))
        self.reader(node)
        self.argument(node)
        self.urls(node)
        self.env_call(node)
        if id(node) not in self.handled and self.widget_class(node):
            self.widget(node, None)
        self.interact_call(node)
        if isinstance(func, ast.Attribute) and any(
            k.arg == "inplace" and isinstance(k.value, ast.Constant) and k.value.value is True for k in node.keywords
        ):
            self.mutate(root(func.value), node)
        self.generic_visit(node)
