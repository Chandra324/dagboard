"""Decodes the wire's values into what a brick receives, and encodes what it returns.

This module picks the encoder or decoder for each value; the code for each kind of value is in
the bridge_core.encoding package. Callers import every name from here, so this module
re-exports the names of those modules too."""

import collections
import logging
import typing

import numpy
import pandas
import type_system_pb2 as tspb
import wire_types_pb2 as wtpb

from bridge_core.encoding.arrays import (
    EMPTY_DTYPES,
    FLOAT_FIELDS,
    NANOSECOND_TIMES,
    NULLABLE_DTYPES,
    array_floats,
    array_scalar_type,
    datetime64_values,
    decode_array,
    decode_column,
    decode_times,
    encode_array,
    encode_datetime64,
    encode_floats,
    ints_as_floats,
    timestamp_items_bytes,
    varint_columns,
)
from bridge_core.encoding.compatibility import (
    COMPATIBLE_SCALARS,
    TS_INDEX_TYPES,
    compatible_data_types,
    compatible_dataframes,
    compatible_kinds,
    compatible_scalar_types,
    compatible_series,
    compatible_value_data_type,
    declared_values_type,
    is_timeseries,
    type_words,
    value_data_type,
)
from bridge_core.encoding.dataframes import (
    NULLABLE_KINDS,
    align_dataframe_columns,
    align_dataframe_rows,
    dataframe_column_type,
    decode_dataframe,
    encode_dataframe,
)
from bridge_core.encoding.errors import (
    UNDECODED_TEXT,
    CannotConvertObject,
    CannotConvertValue,
    InconsistentDataType,
    UnexpectedObjectType,
)
from bridge_core.encoding.index import (
    decode_dimension,
    decode_index,
    encode_dimension,
    encode_index,
    is_datetime_level,
)
from bridge_core.encoding.multimaps import (
    MULTIMAP_FIELDS,
    declared_multimap_type,
    decode_multimap,
    encode_empty_multimap,
    encode_multimap,
    flatten,
    group_pairs,
    is_ordered_multimap,
)
from bridge_core.encoding.scalar_types import (
    SCALAR_FIELD_TYPE,
    SCALAR_TYPE_STRING,
    STRING_SCALAR_TYPE,
    ensure_consistent_objs,
    get_scalar_type,
    get_series_value_type,
    infer_array_type,
    infer_map_type,
    infer_scalar_type,
    is_bytes,
    is_missing,
    is_nan,
    is_null,
    is_timestamp,
    null_positions,
    numpy_scalar_type,
    present_objs,
    read_scalar_type,
    tsobj_scalar_type,
)
from bridge_core.encoding.scalars import (
    ASSUME_LOCAL_TZ,
    LOCAL_TZ_ADJUST,
    NANOSECOND_SECONDS,
    NOT_A_FILE_WITH_TYPE,
    TICKS_PER_SECOND,
    decode_bytes,
    decode_scalar,
    decode_timestamp,
    encode_bytes,
    encode_error,
    encode_none,
    encode_scalar,
    encode_timestamp,
    is_dst,
    utc_datetime,
    utc_timestamp,
)
from bridge_core.encoding.series import (
    align_series_index,
    decode_ndarray,
    decode_pbseries,
    decode_series,
    decode_timeseries,
    encode_list,
    encode_ndarray,
    encode_series,
    timedelta_hint,
    untyped_values_type,
)


# The encoder logs under one name, whichever of its modules logs
log = logging.getLogger("bridge_core.encoder")

DEFAULT_OUTPUT_KEY = ""


# A brick's results and inputs


def encode_results(results, dt_map):
    # TODO distinguish between returning a series and returning multiple outputs
    if isinstance(results, tuple):
        # Should we require for a typing.Tuple annotation in this case?
        # Returns a tuple of values -> {"0": first_value, "1": second_value, "2": third_value, ...}
        obj_map = {str(i): v for i, v in enumerate(results)}
    elif isinstance(results, dict) and not is_single_output(dt_map):
        # Returns named outputs, as a typing.TypedDict annotation declares them
        obj_map = results
    else:
        # Singleton result -> {"": value}
        obj_map = {DEFAULT_OUTPUT_KEY: results}
    vmap = obj_map_to_value_map(obj_map, dt_map)
    return vmap


def is_single_output(dt_map):
    """Whether the function declares one output, such as -> dict[str, float]"""
    return dt_map is not None and list(dt_map) == [DEFAULT_OUTPUT_KEY]


def obj_map_to_value_map(obj_map, dt_map):
    outitems = []
    for k, obj in obj_map.items():
        dt = None
        if dt_map is not None:
            dt = dt_map.get(k, None)
            if dt is None or dt.ByteSize() == 0:
                dt = None
        try:
            value, dt = obj_to_value(obj, dt)
        except (CannotConvertObject, UnexpectedObjectType) as e:
            # Name the output, since the brick's code doesn't show which one failed
            what = "the result" if k == DEFAULT_OUTPUT_KEY else "output %r" % k
            raise type(e)("Cannot send %s: %s" % (what, e)) from e
        outitems.append(wtpb.NamedValue(name=k, value=value))
    vmap = wtpb.ValueMap(items=outitems)
    return vmap


def value_map_to_obj_map(vmap: wtpb.ValueMap, dt_map):
    out = {}
    for kv in vmap.items:
        k, v = (kv.name, kv.value)
        dt = None
        if dt_map:
            dt = dt_map.get(k, None)
        out[k] = value_to_obj(v, dt)
    return out


# Decoding: the decoder for each kind of wire value


def value_to_obj(value: wtpb.Value, data_type: tspb.DataType = None):
    if value is None or value.ByteSize() == 0:
        return None
    if data_type is None:
        # An input the metadata doesn't list: decode it as the wire has it
        data_type = tspb.DataType()
    v = extract_union_value(value, recursive=False)
    if isinstance(v, wtpb.Scalar):
        return decode_scalar(extract_union_value(v, recursive=False), data_type.scalar)
    if isinstance(v, wtpb.Series):
        return decode_series(v, data_type.series)
    if isinstance(v, wtpb.DataFrame):
        return decode_dataframe(v, data_type.dataframe)
    if isinstance(v, wtpb.MultiMap):
        return decode_multimap(v, declared_multimap_type(data_type))
    if isinstance(v, wtpb.google_dot_protobuf_dot_empty__pb2.Empty):
        return None
    raise CannotConvertValue(value)


def extract_union_value(obj, field="union", recursive=True):
    try:
        field_name = obj.WhichOneof(field)
    except ValueError:
        return obj
    value = getattr(obj, field_name, None)
    if recursive and hasattr(value, "WhichOneof"):
        return extract_union_value(value, field=field, recursive=recursive)
    return value


# Encoding: the encoder for each kind of object


TYPE_TO_ENCODER = {
    list: encode_list,
    set: encode_list,
    tuple: encode_list,
    typing.List: encode_list,
    pandas.Series: encode_series,
    pandas.DataFrame: encode_dataframe,
    numpy.ndarray: encode_ndarray,
    dict: encode_multimap,
    collections.OrderedDict: encode_multimap,
    typing.Dict: encode_multimap,
    typing.Mapping: encode_multimap,
    Exception: encode_error,
    wtpb.Error: encode_error,
}


def get_encoder(obj):
    # A missing value, such as the NaT of a time that pandas gives for the latest of no times,
    # goes as None does
    if is_null(obj):
        return encode_none
    if get_scalar_type(obj) is not None:
        return encode_scalar
    if isinstance(obj, (list, tuple)):
        if is_ordered_multimap(obj):
            return encode_multimap
        else:
            return encode_list
    if obj is None:
        return encode_none
    return TYPE_TO_ENCODER.get(type(obj))


def obj_to_value(obj, expected_dt=None, what=None) -> typing.Tuple[wtpb.Value, tspb.DataType]:
    """obj as a wire value, with its type: the one declared, expected_dt, when obj fits it. what names obj
    in the error when it doesn't fit, such as "the default of x"; without it, obj is the brick's result."""
    encoder = get_encoder(obj)
    if encoder is None:
        raise CannotConvertObject(obj)
    v, dt = _encode(encoder, obj, expected_dt)
    if expected_dt is not None and expected_dt.ByteSize() > 0:
        # Check the inferred type, then send the declared one, which can say more
        _check_declared(obj, dt, expected_dt, what)
        v = _as_declared_floats(obj, v, dt, expected_dt)
        dt = expected_dt
    return v, dt


def _encode(encoder, obj, expected_dt):
    """obj encoded by encoder, with the type and the value it infers"""
    try:
        if encoder is encode_multimap:
            # A dict's values have no null mask, so a None goes as the NaN of a float dict
            # declared, and can't go in an int one
            return encoder(obj, declared_values_type(expected_dt, "multimap"))
        if encoder in (encode_list, encode_series, encode_ndarray):
            # Only missing values take the type declared, if any, as they have none of their own
            return encoder(obj, declared_values_type(expected_dt, "series"))
        return encoder(obj)
    except UnicodeEncodeError as e:
        raise CannotConvertObject(UNDECODED_TEXT) from e


def _check_declared(obj, dt, expected_dt, what):
    """Raises UnexpectedObjectType when obj, of the inferred type dt, can't go where expected_dt
    is declared"""
    if compatible_kinds(dt, expected_dt) and compatible_data_types(
        dt, expected_dt, optimistic=True
    ):
        return
    if what:
        text = "%s is %s where the brick declares %s"
        words = (what, type_words(dt, obj), type_words(expected_dt))
    else:
        text = "the brick returns %s where it declares %s"
        words = (type_words(dt, obj), type_words(expected_dt))
    raise UnexpectedObjectType(text % words)


def _as_declared_floats(obj, v, dt, expected_dt):
    """The wire value v of obj, with its ints as floats where expected_dt declares floats"""
    if (
        expected_dt.WhichOneof("union") == "scalar"
        and expected_dt.scalar == tspb.ScalarType.FLOAT
        and dt.WhichOneof("union") == "scalar"
        and dt.scalar == tspb.ScalarType.INT
    ):
        # An int where a float is declared, such as `x: float = 2` returned, goes as the float
        # declared, so a reader that checks the type gets the one it asked for
        v = wtpb.Value(scalar=wtpb.Scalar(float=float(obj)))
    if (
        declared_values_type(expected_dt, "series") == tspb.ScalarType.FLOAT
        and v is not None
        and v.WhichOneof("union") == "series"
        and v.series.values.WhichOneof("union") == "ints"
    ):
        # So do the ints of a list, ndarray or Series declared float, which a reader
        # decodes by the declared type
        v.series.values.CopyFrom(ints_as_floats(v.series.values))
    return v
