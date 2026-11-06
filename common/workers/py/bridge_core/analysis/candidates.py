"""The candidate parameters of Python code: an entry for one, and the input a literal value could
become."""
import datetime

from bridge_core.analysis.vocabulary import ISO_DATE, ISO_DATETIME


def parameter(step, kind, name, line, call, value, value_type, candidate, options, seq):
    return {
        "name": name, "step": step.id, "line": line, "kind": kind, "call": call, "value": value,
        "valueType": value_type, "input": candidate, "options": options, "_index": step.index, "_seq": seq,
    }


def strip(entry):
    return {k: v for k, v in entry.items() if not k.startswith("_")}


def input_for(value, value_type):
    """The neutral input a literal could become, or None."""
    if value_type == "bool":
        return "boolean"
    if value_type == "int":
        return "integer"
    if value_type == "float":
        return "number"
    if value_type in ("date", "datetime"):
        return "date"
    if value_type == "str":
        return "date" if is_date(value) else "text"
    if value_type in ("list", "tuple", "set") and value:
        if len(value) == 2 and all(isinstance(v, str) and is_date(v) for v in value):
            return "date-range"
        if all(isinstance(v, str) for v in value):
            return "multi-choice"
    return None


def is_date(text):
    if not (ISO_DATE.match(text) or ISO_DATETIME.match(text)):
        return False
    try:
        datetime.date.fromisoformat(text[:10])
    except ValueError:
        return False
    return True
