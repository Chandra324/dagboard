# The checker bricks' shared code, for the encoder vectors. The runner sends this file
# with one of two handle() functions after it, annotated with the data type a vector declares:
#
#   def handle(x: <type>) -> str: return describe(x)     what a brick declaring <type> receives
#   def handle(d: str) -> <type>: return build(d)        a brick returning <type>
#
# describe() writes a value in the language-neutral description that README.md defines, as
# JSON, and build() makes the value a description describes. Each bridge reads these the same
# way; this file is the Python bridges' side: faasd-worker, and bridge-core under CPython and
# Pyodide. It needs only numpy and pandas, and wire_types_pb2 to build bytes.

import base64
import collections
import datetime
import json
import math
import re

import numpy
import pandas

_TIME = re.compile(
    r"(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d):(\d\d)(?:\.(\d{1,9}))?(Z|[+-]\d\d:\d\d)?"
)

# numpy's dtype kinds that name an element type: pandas' datetime64 columns, with or without a
# zone, have kind "M"
_DTYPE_KINDS = {"f": "float", "i": "int", "u": "int", "b": "bool", "M": "timestamp", "U": "string"}

_PANDAS_DTYPES = {"float": "float64", "int": "int64", "bool": "bool"}

# The nullable dtypes that hold a missing int or bool as pandas.NA
_NULLABLE_DTYPES = {"int": "Int64", "bool": "boolean"}

# JSON has no NaN or infinities, so descriptions write them as protojson does. They write -0 as
# "-0" too, since JavaScript's JSON.stringify writes it as 0.
_FLOATS = {"NaN": math.nan, "Infinity": math.inf, "-Infinity": -math.inf, "-0": -0.0}


def describe(x):
    """The description of x, as JSON."""
    return json.dumps(_describe(x), ensure_ascii=False)


def build(text):
    """The value the JSON description in text describes."""
    return _build(json.loads(text))


# Describing


def _describe(x):
    if isinstance(x, pandas.DataFrame):
        return {
            "kind": "dataframe",
            "index": _levels(x.index),
            "columns": _levels(x.columns),
            "arrays": [_array(x.iloc[:, i].tolist(), x.dtypes.iloc[i]) for i in range(x.shape[1])],
        }
    if isinstance(x, pandas.Series):
        return {"kind": "series", "index": _levels(x.index), **_array(x.tolist(), x.dtype)}
    if isinstance(x, numpy.ndarray):
        # list() keeps numpy's scalars, where tolist() turns datetime64[ns] into ints
        flat = x.flatten()
        return {"kind": "ndarray", "shape": list(x.shape), **_array(list(flat), flat.dtype)}
    if isinstance(x, collections.OrderedDict):
        return _map("orderedmap", list(x.items()))
    if isinstance(x, dict):
        if x and all(isinstance(v, list) for v in x.values()):
            dtype = _common_kind([v for vs in x.values() for v in vs])
            return {
                "kind": "multimap",
                "dtype": dtype,
                "items": [[k, _elements(vs, dtype)] for k, vs in x.items()],
            }
        return _map("map", list(x.items()))
    if isinstance(x, (list, tuple)):
        if x and all(isinstance(p, tuple) and len(p) == 2 and isinstance(p[0], str) for p in x):
            return _map("pairs", list(x))
        return {"kind": "list", **_array(list(x), None)}
    return _scalar(x)


def _scalar(v):
    kind = _kind(v)
    if kind == "none":
        return {"kind": "none"}
    if kind == "bytes":
        return {"kind": "bytes", **_value(v, kind)}
    return {"kind": kind, "value": _value(v, kind)}


def _kind(v):
    # NaT is a datetime, and bool an int, so the order matters
    if _missing(v):
        return "none"
    if isinstance(v, (bool, numpy.bool_)):
        return "bool"
    if isinstance(v, (int, numpy.integer)):
        return "int"
    if isinstance(v, (float, numpy.floating)):
        return "float"
    if isinstance(v, str):
        return "string"
    if isinstance(v, (pandas.Timestamp, numpy.datetime64)):
        return "timestamp"
    if isinstance(v, datetime.datetime):
        return "datetime"
    if isinstance(v, datetime.date):
        return "date"
    if hasattr(v, "type_ref") and hasattr(v, "value"):
        return "bytes"
    raise TypeError(f"can't describe a {type(v).__name__}")


def _missing(v):
    if isinstance(v, numpy.datetime64):
        return bool(numpy.isnat(v))
    return v is None or v is pandas.NaT or v is pandas.NA


def _value(v, kind):
    if kind == "float":
        v = float(v)
        if math.isnan(v):
            return "NaN"
        if math.isinf(v):
            return "Infinity" if v > 0 else "-Infinity"
        if v == 0 and math.copysign(1, v) < 0:
            return "-0"
        return v
    if kind == "int":
        return str(int(v))
    if kind == "string":
        return str(v)
    if kind == "bool":
        return bool(v)
    if kind in ("timestamp", "datetime"):
        return _time_text(pandas.Timestamp(v) if isinstance(v, numpy.datetime64) else v)
    if kind == "date":
        return v.isoformat()
    if kind == "bytes":
        return {"typeRef": v.type_ref, "value": base64.b64encode(v.value).decode()}
    raise ValueError(f"unknown dtype {kind}")


def _time_text(t):
    nanos = t.microsecond * 1000 + (t.nanosecond if isinstance(t, pandas.Timestamp) else 0)
    fraction = f".{nanos:09d}".rstrip("0") if nanos else ""
    offset = t.utcoffset()
    if offset is None:
        zone = ""
    elif offset == datetime.timedelta(0):
        zone = "Z"
    else:
        minutes = int(offset.total_seconds()) // 60
        zone = f"{'+' if minutes > 0 else '-'}{abs(minutes) // 60:02d}:{abs(minutes) % 60:02d}"
    return (
        f"{t.year:04d}-{t.month:02d}-{t.day:02d}"
        f"T{t.hour:02d}:{t.minute:02d}:{t.second:02d}{fraction}{zone}"
    )


def _common_kind(values):
    kinds = {_kind(v) for v in values if not _missing(v)}
    return kinds.pop() if len(kinds) == 1 else "object"


def _array(values, dtype):
    """dtype is the container's numpy or pandas dtype, or None for a list."""
    if isinstance(dtype, pandas.StringDtype):
        # pandas 3's default for strings, which marks a missing one with NaN
        return {"dtype": "string", "values": [None if pandas.isna(v) else str(v) for v in values]}
    if dtype is not None and dtype.kind in _DTYPE_KINDS:
        kind = _DTYPE_KINDS[dtype.kind]
    else:
        kind = _common_kind(values)
        # pandas holds timestamps as datetime64; held as objects, they lack its datetime methods
        if dtype is not None and kind == "timestamp":
            kind = "object"
    return {"dtype": kind, "values": _elements(values, kind)}


def _elements(values, dtype):
    if dtype == "object":
        return [None if _missing(v) else _scalar(v) for v in values]
    return [None if _missing(v) else _value(v, dtype) for v in values]


def _map(kind, items):
    dtype = _common_kind([v for _, v in items])
    values = _elements([v for _, v in items], dtype)
    return {"kind": kind, "dtype": dtype, "items": [[k, v] for (k, _), v in zip(items, values)]}


def _levels(index):
    if isinstance(index, pandas.MultiIndex):
        return [_level(index.get_level_values(i), index.names[i]) for i in range(index.nlevels)]
    return [_level(index, index.name)]


def _level(index, name):
    level = {} if name is None else {"name": str(name)}
    if isinstance(index, pandas.RangeIndex) and index.start == 0 and index.step == 1:
        return {**level, "range": len(index)}
    return {**level, **_array(index.tolist(), index.dtype)}


# Building


def _build(d):
    kind = d["kind"]
    if kind == "list":
        return _elements_of(d)
    if kind == "pairs":
        return list(zip([k for k, _ in d["items"]], _items_of(d)))
    if kind == "map":
        return dict(zip([k for k, _ in d["items"]], _items_of(d)))
    if kind == "orderedmap":
        return collections.OrderedDict(zip([k for k, _ in d["items"]], _items_of(d)))
    if kind == "multimap":
        return {k: [_element(v, d["dtype"]) for v in vs] for k, vs in d["items"]}
    if kind == "ndarray":
        values = _elements_of(d)
        dtype = _PANDAS_DTYPES.get(d["dtype"], None if d["dtype"] == "string" else object)
        return numpy.array(values, dtype=dtype).reshape(d["shape"])
    if kind == "series":
        return _column(d, _index(d["index"]))
    if kind == "dataframe":
        rows = _index(d["index"])
        if not d["arrays"]:
            return pandas.DataFrame(index=rows, columns=_index(d["columns"]))
        # Built on a RangeIndex, so the columns line up even when the rows repeat a label
        df = pandas.DataFrame({i: _column(a) for i, a in enumerate(d["arrays"])})
        df.index = rows
        df.columns = _index(d["columns"])
        return df
    if kind == "none":
        return None
    if kind == "bytes":
        return _any(d)
    return _element(d["value"], kind)


def _elements_of(d):
    return [_element(v, d["dtype"]) for v in d["values"]]


def _items_of(d):
    return [_element(v, d["dtype"]) for _, v in d["items"]]


def _element(v, dtype):
    if v is None:
        return None
    if dtype == "object":
        return _build(v)
    if dtype == "float":
        return _FLOATS[v] if isinstance(v, str) else float(v)
    if dtype == "int":
        return int(v)
    if dtype in ("string", "bool"):
        return v
    if dtype == "timestamp":
        return _timestamp(v)
    if dtype == "datetime":
        return _datetime(v)
    if dtype == "date":
        return datetime.date.fromisoformat(v)
    if dtype == "bytes":
        return _any(v)
    raise ValueError(f"unknown dtype {dtype}")


def _column(d, index=None):
    """A pandas.Series of a description's values. From a list, since pandas 3 infers its own
    string dtype from an object array."""
    values = _elements_of(d)
    if d["dtype"] == "timestamp":
        return pandas.Series(pandas.DatetimeIndex(values), index=index)
    return pandas.Series(values, index=index, dtype=_pandas_dtype(d["dtype"], values))


def _index(levels):
    built = [_level_index(level) for level in levels]
    if len(built) == 1:
        return built[0]
    return pandas.MultiIndex.from_arrays(built, names=[level.get("name") for level in levels])


def _level_index(level):
    name = level.get("name")
    if "range" in level:
        return pandas.RangeIndex(level["range"], name=name)
    values = _elements_of(level)
    if level["dtype"] == "timestamp":
        return pandas.DatetimeIndex(values, name=name)
    return pandas.Index(values, dtype=_pandas_dtype(level["dtype"], values), name=name)


def _pandas_dtype(dtype, values):
    if any(v is None for v in values) and dtype in _NULLABLE_DTYPES:
        return _NULLABLE_DTYPES[dtype]
    return _PANDAS_DTYPES.get(dtype, object)


def _parse_time(text):
    m = _TIME.fullmatch(text)
    if m is None:
        raise ValueError(f"not a time: {text!r}")
    year, month, day, hour, minute, second = (int(g) for g in m.groups()[:6])
    nanos = int((m.group(7) or "").ljust(9, "0"))
    zone = m.group(8)
    if zone is None:
        tz = None
    elif zone == "Z":
        tz = datetime.timezone.utc
    else:
        sign = 1 if zone[0] == "+" else -1
        tz = datetime.timezone(sign * datetime.timedelta(hours=int(zone[1:3]), minutes=int(zone[4:6])))
    return datetime.datetime(year, month, day, hour, minute, second, nanos // 1000, tzinfo=tz), nanos % 1000


def _timestamp(text):
    t, nanos = _parse_time(text)
    return pandas.Timestamp(t) + pandas.Timedelta(nanos, "ns")


def _datetime(text):
    t, nanos = _parse_time(text)
    if nanos:
        raise ValueError(f"{text} has nanoseconds, which a datetime.datetime can't hold")
    return t


def _any(d):
    import wire_types_pb2

    return wire_types_pb2.Any(type_ref=d["typeRef"], value=base64.b64decode(d["value"]))
