"""
Function Metadata
"""

import collections
import inspect
import logging
import re
import typing
from inspect import _empty, _ParameterKind

import dag_pb2 as dagpb
import faasd_pb2 as faasdpb
import numpy
import pandas
import type_system_pb2 as tspb
import wire_types_pb2 as wtpb

from bridge_core.encoder import (
    DEFAULT_OUTPUT_KEY,
    SCALAR_FIELD_TYPE,
    STRING_SCALAR_TYPE,
    compatible_scalar_types,
    obj_to_value,
)

log = logging.getLogger(__name__)


class UnknownAnnotation(Exception):
    def __init__(self, annotation):
        super(UnknownAnnotation, self).__init__("Unknown annotation: %s" % annotation)


class InconsistentDataType(Exception):
    def __init__(self, value, data_type):
        super(InconsistentDataType, self).__init__("%s, %s" % (type(value), data_type))


# The kinds a brick's module may name in brick_kind; a brick without one is a Logic Brick
BRICK_KINDS = ("link",)
# What a brick's module may say in brick_cache about dagmem's cache: "auto", as its runtime
# environment says, which leaving it out means too; "never"; or "always"
BRICK_CACHES = ("auto", "never", "always")
SECRET_NAME = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")


def extract_metadata(module, entry_point):
    if not module:
        return None
    fn = module.__dict__.get(entry_point)
    if fn is None:
        raise Exception(
            "Code does not contain expected entrypoint: 'def %s(...)'" % entry_point
        )
    if not callable(fn):
        raise Exception("Entrypoint, '%s', must be a function" % entry_point)
    meta = extract_fnmeta(fn, module)
    return meta


def extract_fnmeta(fn, module):
    if fn.__doc__ is not None:
        doc = fn.__doc__
    else:
        doc = None
    try:
        hints = typing.get_type_hints(fn)
    except:
        hints = {}
    signature = inspect.signature(fn)
    input_specs = {}
    for _, [k, param] in enumerate(signature.parameters.items()):
        annotation = hints.get(k, param.annotation)
        try:
            input_specs[k] = parameter_to_spec(param, annotation)
        except Exception as err:
            raise naming_parameter(err, k)
    ret_annotation = hints.get("return", signature.return_annotation)
    if ret_annotation:
        output_specs = return_annotation_to_specs(ret_annotation, getattr(fn, "__globals__", None))
    else:
        output_specs = None
    input_fixtures = module.__dict__.get("input_fixtures", None)
    if input_fixtures is not None:
        for k, spec in input_specs.items():
            dt = spec.data_type
            fixture = input_fixtures.get(k)
            if fixture is not None:
                try:
                    fixture_value, dt = obj_to_value(fixture, dt, "the fixture")
                    if fixture_value is not None:
                        spec.fixture.CopyFrom(fixture_value)
                except Exception as err:
                    log.warning(
                        "Cannot encode input_fixtures[%r] of %s: %s",
                        k,
                        fn.__name__,
                        err,
                    )
    fnmeta = faasdpb.FunctionMetadata(
        doc=doc,
        inputs=[
            dagpb.NamedInputSpec(name=k, spec=spec) for k, spec in input_specs.items()
        ],
        outputs=[
            faasdpb.NamedDataType(name=k, data_type=dt)
            for k, dt in output_specs.items()
        ],
        kind=brick_kind(module),
        secrets=brick_secrets(module),
        cache=brick_cache(module),
    )
    return fnmeta


def naming_parameter(err, name):
    """err, whose text now starts with the parameter it is about, so that a brick with several says which one
    can't be described. It keeps its class, which callers may catch, such as UnknownAnnotation."""
    text = str(err)
    err.args = ("parameter %s: %s" % (name, text) if text else "parameter %s" % name,)
    return err


def brick_kind(module):
    """The kind its module's brick_kind names, such as "link" for a Link Brick, or "" for a Logic Brick."""
    kind = module.__dict__.get("brick_kind")
    if kind is None:
        return ""
    if kind not in BRICK_KINDS:
        raise Exception(
            "brick_kind is %r: it should be 'link', for a Link Brick, or left out for a Logic Brick"
            % (kind,)
        )
    return kind


def brick_cache(module):
    """Whether dagger may cache the brick, from its module's brick_cache: "never", "always", or "" for auto."""
    cache = module.__dict__.get("brick_cache")
    if cache is None:
        return ""
    if not isinstance(cache, str) or cache not in BRICK_CACHES:
        raise Exception(
            'brick_cache is %r: it should be "never", "always", or left out' % (cache,)
        )
    return "" if cache == "auto" else cache


def brick_secrets(module):
    """The names its module's brick_secrets lists, such as TWELVEDATA_API_KEY, each once, in order."""
    secrets = module.__dict__.get("brick_secrets")
    if secrets is None:
        return []
    if isinstance(secrets, str) or not isinstance(secrets, (list, tuple)):
        raise Exception(
            "brick_secrets should list the names of the secrets the brick reads, such as ['TWELVEDATA_API_KEY']"
        )
    for name in secrets:
        if not isinstance(name, str) or not SECRET_NAME.match(name):
            raise Exception(
                "brick_secrets lists %r: a secret's name is letters, digits and _, such as TWELVEDATA_API_KEY"
                % (name,)
            )
    return list(dict.fromkeys(secrets))


def parameter_to_spec(parameter, annotation):
    if parameter is None or parameter is _empty:
        return
    if parameter.kind == _ParameterKind.POSITIONAL_OR_KEYWORD:
        pass
    elif parameter.kind == _ParameterKind.VAR_POSITIONAL:
        annotation = list[annotation]
    elif parameter.kind == _ParameterKind.VAR_KEYWORD:
        annotation = dict[str, annotation]
    else:
        raise Exception("Unsupported parameter kind %s" % parameter.kind)
    dt = annotation_to_data_type(annotation)
    dv = None
    if parameter.default is not _empty:
        dv, dt = obj_to_value(parameter.default, dt, "the default")
    if dt is None:
        raise Exception("Function parameters must contain type hints")
    spec = dagpb.InputSpec(
        data_type=dt,
        default_value=dv,
    )
    return spec


def return_annotation_to_specs(return_annotation, globalns=None):
    outputs = {}
    if return_annotation is None:
        return None
    if typing.is_typeddict(return_annotation):
        annotations = typeddict_hints(return_annotation, globalns)
        for k, v in annotations.items():
            outputs[k] = annotation_to_data_type(v)
    elif return_annotation is typing.Tuple:
        # Returns a tuple of values -> {"0": first_value, "1": second_value, "2": third_value, ...}
        # TODO
        raise NotImplementedError()
    else:
        # Single return value -> {"": value}
        dt = annotation_to_data_type(return_annotation)
        if dt is not None:
            # TODO avoid copying
            outputs[DEFAULT_OUTPUT_KEY] = dt
    return outputs


def typeddict_hints(typeddict, globalns):
    """A TypedDict's annotations, resolved: under `from __future__ import annotations` it keeps each as a
    ForwardRef. They're resolved in the TypedDict's own module, else each in globalns, the brick's, since a
    brick's module isn't in sys.modules, and kept as written where neither resolves them."""
    try:
        return typing.get_type_hints(typeddict)
    except Exception:
        pass
    hints = {}
    for name, annotation in typeddict.__annotations__.items():
        text = annotation.__forward_arg__ if isinstance(annotation, typing.ForwardRef) else annotation
        if isinstance(text, str) and globalns is not None:
            try:
                annotation = eval(text, globalns)
            except Exception:
                pass
        hints[name] = annotation
    return hints


def annotation_to_data_type(annotation):
    if annotation is None or annotation is _empty:
        return None
    args = None
    if isinstance(annotation, str):
        annotation, args = parse_str_annotation(annotation)
    elif isinstance(annotation, (typing.GenericAlias, typing._GenericAlias)):
        args = typing.get_args(annotation)
        annotation = typing.get_origin(annotation)
    elif isinstance(annotation, (tuple, list)):
        args = annotation
        annotation = list
    else:
        annotation = annotation
    st = SCALAR_TYPES.get(annotation)
    if st is not None:
        return tspb.DataType(scalar=st)
    container_type = CONTAINER_TYPES.get(annotation)
    cclass, csubtype = None, None
    if container_type is not None:
        cclass, csubtype = container_type
    if cclass is not None:
        values, rows, cols = args_to_typelists(args)
        if isinstance(values, list) and cclass is tspb.SeriesType:
            cclass = tspb.DataFrameType
        if cclass is tspb.SeriesType:
            if rows is not None:
                if not isinstance(rows, list):
                    raise Exception(
                        "Expected list or tuple of types for each index dimension"
                    )
                # If there are rows index types, assume it is a Series
                if csubtype not in (
                    tspb.SeriesContainerType.SERIES,
                    tspb.SeriesContainerType.TIMESERIES,
                ):
                    if is_timeseries(rows):
                        csubtype = tspb.SeriesContainerType.TIMESERIES
                    else:
                        csubtype = tspb.SeriesContainerType.SERIES
                elif csubtype == tspb.SeriesContainerType.TIMESERIES:
                    if not is_timeseries(rows):
                        raise Exception("Unexpected timeseries dimensions")
            elif csubtype == tspb.SeriesContainerType.TIMESERIES:
                rows = [
                    tspb.ScalarType.TIMESTAMP,
                    tspb.ScalarType.STRING,
                    tspb.ScalarType.STRING,
                ]
            dt = tspb.DataType(
                series=tspb.SeriesType(
                    container=csubtype,
                    values=values,
                    index=rows,
                )
            )
            return dt
        elif cclass is tspb.DataFrameType:
            if values is not None and not isinstance(values, list):
                raise Exception(
                    "Expected list or tuple of types for each column of values"
                )
            if rows is not None and not isinstance(rows, list):
                raise Exception(
                    "Expected list or tuple of types for each index dimension"
                )
            if cols is not None and not isinstance(cols, list):
                raise Exception(
                    "Expected list or tuple of types for each columns-index dimension"
                )
            dt = tspb.DataType(
                dataframe=tspb.DataFrameType(
                    arrays=values,
                    rows_index=rows,
                    cols_index=cols,
                )
            )
            return dt
        elif cclass is tspb.MultiMapType:
            if values is not None and rows is not None and cols is None:
                if isinstance(rows, list):
                    csubtype = tspb.MultiMapContainerType.MULTIMAP
                    rows = rows[0]
                if values != tspb.ScalarType.STRING:
                    raise Exception("Expected string as multimap key type")
                values = rows
            elif values is not None and rows is None and cols is None:
                if isinstance(values, list):
                    raise Exception(
                        "Expected tuple or list with one or two types for multimap"
                    )
                values = values
            dt = tspb.DataType(
                multimap=tspb.MultiMapType(
                    container=csubtype,
                    values=values,
                )
            )
            return dt
    raise UnknownAnnotation(annotation)


SCALAR_TYPES = collections.ChainMap(STRING_SCALAR_TYPE, SCALAR_FIELD_TYPE)
TYPE_TO_CONTAINER = {
    list: (tspb.SeriesType, tspb.SeriesContainerType.LIST),
    set: (tspb.SeriesType, tspb.SeriesContainerType.LIST),
    tuple: (tspb.SeriesType, tspb.SeriesContainerType.LIST),
    pandas.Series: (tspb.SeriesType, tspb.SeriesContainerType.SERIES),
    numpy.ndarray: (tspb.SeriesType, tspb.SeriesContainerType.NDARRAY),
    pandas.DataFrame: (tspb.DataFrameType, None),
    dict: (tspb.MultiMapType, None),
    collections.OrderedDict: (tspb.MultiMapType, tspb.MultiMapContainerType.ORDEREDMAP),
    typing.Dict: (tspb.MultiMapType, None),
    typing.Mapping: (tspb.MultiMapType, None),
    Exception: (tspb.ErrorType, None),
    wtpb.Error: (tspb.ErrorType, None),
}
STRING_CONTAINER_TYPE = {}
for k, v in TYPE_TO_CONTAINER.items():
    sk = str(k).split(".")[-1].lower()
    STRING_CONTAINER_TYPE[k] = v
CONTAINER_TYPES = collections.ChainMap(TYPE_TO_CONTAINER, STRING_CONTAINER_TYPE)


def parse_str_annotation(sannotation):
    # TODO quick hack, use proper tokenizer
    parts = sannotation.split("[")
    annotation = parts[0]
    args = None
    if len(parts) > 0:
        args = "".join(parts[1:])[:-1].split(",")
    return annotation, args


def args_to_typelists(args):
    """Convert args to list of scalar types and list of dimensions
    args can have the following form

    [ScalarType]
    [[ScalarType]]
    [[ScalarType], [ScalarType]]
    """
    ARGS_GROUP = (list, typing.List, typing.Tuple, tuple)
    if args is None or len(args) == 0:
        return None, None, None
    tlist = []
    for i in range(3):
        if len(args) > i:
            sts = args[i]
            if isinstance(sts, (typing.GenericAlias, typing._GenericAlias)):
                sts = typing.get_args(sts)
            if isinstance(sts, ARGS_GROUP):
                tlist.append([SCALAR_TYPES.get(x) for x in sts])
            else:
                tlist.append(SCALAR_TYPES.get(sts))
        else:
            tlist.append(None)
    values, rows, cols = tlist[0], tlist[1], tlist[2]
    return values, rows, cols


def is_timeseries(tlist):
    if tlist is None:
        return None
    if len(tlist) != 3:
        return False
    if not compatible_scalar_types(tlist[0], tspb.ScalarType.TIMESTAMP):
        return False
    if not compatible_scalar_types(tlist[1], tspb.ScalarType.STRING):
        return False
    if not compatible_scalar_types(tlist[2], tspb.ScalarType.STRING):
        return False
    return True
