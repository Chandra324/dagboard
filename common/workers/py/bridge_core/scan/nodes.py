"""Helpers on the syntax tree's nodes: a call's argument, the docstrings among nodes, and how the
code writes a call's function."""
import ast


def argument(node, position, keywords):
    """A call's argument at `position`, or under one of `keywords`, or None."""
    if position is not None and len(node.args) > position and not any(isinstance(a, ast.Starred) for a in node.args[: position + 1]):
        return node.args[position]
    for keyword in node.keywords:
        if keyword.arg in keywords:
            return keyword.value
    return None


def docstrings(nodes):
    """The ids of the docstrings among `nodes`: they describe code, and their URLs aren't contacted."""
    found = set()
    for node in nodes:
        if isinstance(node, (ast.Module, ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)) and node.body:
            first = node.body[0]
            if isinstance(first, ast.Expr) and isinstance(first.value, ast.Constant) and isinstance(first.value.value, str):
                found.add(id(first.value))
    return found


def label(node):
    """How the code writes a call's function, for a finding's name, cut to 80 characters."""
    text = " ".join(ast.unparse(node).split())
    return text if len(text) <= 80 else text[:79] + "…"
