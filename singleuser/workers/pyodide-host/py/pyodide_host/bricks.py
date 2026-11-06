"""faasd-worker's four WorkerService methods for bricks, answered with bridge_core as faasd-worker's
servicer does, on the shared messages of faasd.proto in binary protobuf. A library brick,
`<package>.<module.path>`, is imported by name on its first call and saved in bridge_core's
importer, where runner.compute finds it."""

import importlib
import importlib.util
from importlib.machinery import ModuleSpec
from typing import Any

import faasd_pb2
from bridge_core import importer, runner, syntax
from bridge_core.importer import MissingFunction
from google.protobuf.message import EncodeError

from pyodide_host.locating import source_of
from pyodide_host.logs import brick_logging
from pyodide_host.protocol import (
    COMPUTE,
    COMPUTE_TMP_FN,
    EXTRACT_TMP_FN_METADATA,
    INTERNAL,
    NOT_FOUND,
    OK,
    RESOURCE_EXHAUSTED,
    UNIMPLEMENTED,
    VALIDATE_SYNTAX,
    Answer,
    bytes_of,
    named,
)

# Why a brick's call failed when Python ran out of memory outside the brick's own code: while it
# read the call's inputs, or encoded or serialized the result. A MemoryError has no text of its
# own, and protobuf's EncodeError says only "Failed to serialize proto".
TOO_LARGE = (
    "The brick's inputs or result are too large for the memory Python has in this browser tab: "
    "pass it fewer rows or columns, or return less"
)


def answer(method: str, body: Any) -> Answer:
    """Answers one call: (OK, the answer's bytes), or (code, message) as faasd-worker fails it:
    NOT_FOUND for a library brick that isn't there, and INTERNAL for the bridge's own failures,
    with the exception's text, or its type's name when it has none, as for a BaseException such
    as SystemExit. A brick's call that runs out of memory outside the brick's code, reading its
    inputs or writing its result, is RESOURCE_EXHAUSTED, saying so: rather than UNAVAILABLE,
    the brick doesn't run again in another worker, where it would fail the same. A brick's own
    error is no failure: it comes back in the FunctionResponse, a MemoryError in its code too."""
    if method not in (COMPUTE, COMPUTE_TMP_FN, EXTRACT_TMP_FN_METADATA, VALIDATE_SYNTAX):
        return UNIMPLEMENTED, f"{method} is not served"
    try:
        return OK, _answer(method, bytes_of(body))
    except MissingFunction as err:
        return NOT_FOUND, str(err)
    except (MemoryError, EncodeError) as err:
        return (RESOURCE_EXHAUSTED, TOO_LARGE) if method in (COMPUTE, COMPUTE_TMP_FN) else (INTERNAL, named(err))
    except Exception as err:
        return INTERNAL, str(err) or named(err)
    except BaseException as err:
        # such as SystemExit, or KeyboardInterrupt when the monoserver interrupts the brick
        return INTERNAL, named(err)


def is_imported(function_id: str) -> bool:
    """Whether bridge_core's importer has the library brick already."""
    try:
        importer.find_function(function_id)
        return True
    except MissingFunction:
        return False


def _answer(method: str, body: bytes) -> bytes:
    """The answer's bytes to one of WorkerService's calls, raising as the call fails."""
    if method == COMPUTE:
        request = faasd_pb2.ComputeWorkerRequest.FromString(body)
        _import(request.request.function_id)
        with brick_logging():
            return runner.compute(request).SerializeToString()
    if method == COMPUTE_TMP_FN:
        with brick_logging():
            return runner.compute_tmp_fn(faasd_pb2.ComputeTmpFnRequest.FromString(body)).SerializeToString()
    if method == EXTRACT_TMP_FN_METADATA:
        return runner.extract_tmp_fn_metadata(faasd_pb2.ExtractTmpFnMetadataRequest.FromString(body)).SerializeToString()
    # google.protobuf.Empty
    _validate_syntax(faasd_pb2.ExtractTmpFnMetadataRequest.FromString(body))
    return b""


def _spec(function_id: str) -> ModuleSpec | None:
    """The module spec of a library brick, or None when there's no such module."""
    try:
        return importlib.util.find_spec(function_id)
    except (ImportError, ValueError):
        return None


def _import(function_id: str) -> None:
    """Imports a library brick on its first call, and saves it for runner.compute."""
    if is_imported(function_id):
        return
    spec = _spec(function_id)
    if spec is None:
        raise MissingFunction(function_id)
    module = importlib.import_module(function_id)
    if not hasattr(module, importer.ENTRYPOINT_NAME):
        raise MissingFunction(function_id)
    importer.save_module(module, source_of(spec))


def _validate_syntax(request: Any) -> None:
    """Checks a temporary brick's syntax, failing as faasd-worker does when the check itself fails."""
    try:
        syntax.validate_syntax(request)
    except syntax.InvalidSyntax:
        raise
    except Exception:
        # what faasd-worker answers when the check itself fails
        raise RuntimeError("Failed to generate code") from None
