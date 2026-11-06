"""Runs bricks: faasd-worker's compute path (handler.py), without gRPC.

compute runs a library brick, one the importer has imported, and compute_tmp_fn runs a temporary
brick from its code. Each decodes the inputs by the brick's declared types, runs it with the
call's env vars as os.environ and its stdout and stderr captured, and encodes its results. A
temporary brick's code is imported for each call in the same way, so that what it runs at import
sees the call's env vars and logs to the call. A brick that raises gives a FunctionResponse with
the error, whose details carry the formatted stack trace. The values of secure env vars are masked
in the error and in the logs.

The bridge's own failures are raised for the host to report, as faasd-worker reports them with a
gRPC status: MissingFunction for a library brick that isn't there, and any other exception, such
as a result that can't be encoded or a temporary brick whose import raises, as an internal error.
"""

import contextlib
import copy
import inspect
import io
import os
import re
import sys
import time
import traceback
import types
import warnings
from logging import getLogger
from time import perf_counter as pc
from typing import List, Tuple, Union
from urllib.parse import quote

import faasd_pb2
import wire_types_pb2 as wtpb
from google.protobuf import timestamp_pb2

from bridge_core.encoder import encode_results, value_map_to_obj_map
from bridge_core.importer import analyze_code, compile_code, find_function, get_fn

log = getLogger(__name__)

# the exception text in an error message is cut to this length; the full text stays in the stacktrace
MAX_ERROR_TEXT_LENGTH = 300


def compute(request: faasd_pb2.ComputeWorkerRequest, app_name: str = "") -> faasd_pb2.FunctionResponse:
    """Runs the library brick request.request.function_id. Raises MissingFunction if there's none."""
    t0 = pc()
    function_id = request.request.function_id
    log.info(f"computing function: {function_id}")
    fn, fnmeta, _ = find_function(function_id)
    response = run(
        fn, fnmeta, request.request.inputs, request.env_vars, request.with_stdouterr, function_id, None, app_name
    )
    log.info(f"computing function: {function_id}, took {pc()-t0}sec")
    return response


def compute_tmp_fn(request: faasd_pb2.ComputeTmpFnRequest, app_name: str = "") -> faasd_pb2.FunctionResponse:
    """Runs the temporary brick in request.code. The code is imported for this call alone, with the call's env vars
    and its stdout and stderr captured, so that no other call, which can have other env vars, reuses what it did at
    import."""
    t0 = pc()
    log.info(f"computing tmp function: {request.function_name}")
    import_logs = []
    # one swap of os.environ for both the import and run, whose own call_env finds the call's vars already set
    with call_env(request.env_vars):
        try:
            with call_output(import_logs), call_warnings(request.function_name, request.code):
                fn, fnmeta = get_fn(request.code)
        except Exception as e:
            log_call(import_logs, request.env_vars, app_name, request.function_name)
            # raised for the host to report: the code ran with the call's env vars
            raise BrickImportError(mask_secrets(printable(str(e)), request.env_vars)) from None
        response = run(
            fn,
            fnmeta,
            request.inputs,
            request.env_vars,
            request.with_stdouterr,
            request.function_name,
            request.code,
            app_name,
            import_logs,
        )
    log.info(f"computing function: {request.function_name}, took {pc()-t0}sec")
    return response


def extract_tmp_fn_metadata(request: faasd_pb2.ExtractTmpFnMetadataRequest) -> faasd_pb2.FunctionMetadata:
    """Describes the temporary brick in request.code: its inputs, outputs and doc. The request has no env vars, so
    what the code runs at import sees none, rather than the host's."""
    log.info("extracting function metadata")
    with call_env([]):
        _, meta = analyze_code(request.code)
    # analyze_code caches the metadata, so the caller gets a copy it can change
    return copy.deepcopy(meta)


class BrickImportError(Exception):
    """A temporary brick's code raised while it was imported for a call. The text is the exception's, with the values
    of the call's secure env vars masked."""


def run(fn, fnmeta, inputs, env_vars, with_stdouterr, fn_name, code, app_name, import_logs=()):
    """Runs fn on inputs, a ValueMap. The logs, after the import_logs of a temporary brick's import, come back with an
    error only when with_stdouterr is set, and always with the outputs, as in faasd-worker."""
    dt_ins_map = {kv.name: kv.spec.data_type for kv in fnmeta.inputs}
    args, kwargs, spread = call_arguments(fn, value_map_to_obj_map(inputs, dt_ins_map))
    log_entries = list(import_logs)
    compute_exception = None
    with call_output(log_entries), call_warnings(fn_name, code):
        with call_env(env_vars):
            try:
                results = fn(*args, **kwargs, **spread)
            except Exception as e:
                compute_exception = e
    log_call(log_entries, env_vars, app_name, fn_name)
    if compute_exception is not None:
        formatted_stacktrace, error_on_line = format_stacktrace(compute_exception, fn_name, code)
        stacktrace = printable("\n".join(formatted_stacktrace) + "\n")
        return faasd_pb2.FunctionResponse(
            error=wtpb.Error(
                code="2",
                message=format_error_message(compute_exception, error_on_line, fn_name, env_vars),
                details={
                    "stacktrace": mask_secrets(stacktrace, env_vars),
                    "error_on_line": f"{error_on_line}",
                },
            ),
            logs=log_entries if with_stdouterr else [],
        )
    dt_outs_map = {kv.name: kv.data_type for kv in fnmeta.outputs}
    vmap = encode_results(results, dt_outs_map)
    return faasd_pb2.FunctionResponse(outputs=vmap, logs=log_entries)


def call_arguments(fn, inputs):
    """The arguments that call fn with inputs, by name: (args, kwargs, spread), for fn(*args, **kwargs, **spread).
    Each input is a keyword, but those of *args and **kwargs parameters, which describe as a list and a map:
    the list's values go by position, after the inputs of the parameters before it, or their defaults, and the
    map's items are keywords of their own. Where a parameter before *args has neither, its values are left out,
    so that the call says which input is missing."""
    try:
        parameters = list(inspect.signature(fn).parameters.values())
    except (TypeError, ValueError):
        return (), inputs, {}
    kwargs = dict(inputs)
    args, spread = [], {}
    for at, parameter in enumerate(parameters):
        if parameter.kind is inspect.Parameter.VAR_POSITIONAL and parameter.name in kwargs:
            values = kwargs.pop(parameter.name)
            before = []
            for earlier in parameters[:at]:
                if earlier.name in kwargs:
                    before.append(kwargs[earlier.name])
                elif earlier.default is not inspect.Parameter.empty:
                    before.append(earlier.default)
                else:
                    break
            else:
                for earlier in parameters[:at]:
                    kwargs.pop(earlier.name, None)
                args = [*before, *(values or ())]
        elif parameter.kind is inspect.Parameter.VAR_KEYWORD and parameter.name in kwargs:
            spread = dict(kwargs.pop(parameter.name) or {})
    return args, kwargs, spread


class CallLog:
    """The lines a brick writes to stdout and stderr while it runs, each kept as a LogEntry of its own, as R's bricks
    log theirs (log_stdout in common/workers/r/R/run.R). print writes each argument, separator and line end on its
    own, so what's written is held until its line ends: print("Total:", 42) is the one entry "Total: 42", and print()
    an empty one. What a stream wrote without ending its line becomes an entry when the other stream writes, so that
    stdout and stderr keep their order, and when the call ends."""

    def __init__(self, log_entries):
        self.log_entries = log_entries
        self.pending_type = None
        self.pending = []
        self.pending_time = None

    def write(self, text, log_type):
        if text and self.pending_type is not None and self.pending_type != log_type:
            self.flush()
        *lines, rest = text.split("\n")
        for line in lines:
            self.pending.append(line)
            self.pending_type = log_type
            self.end_line()
        if rest:
            self.start(log_type)
            self.pending.append(rest)

    def start(self, log_type):
        if self.pending_type is None:
            self.pending_type = log_type
            self.pending_time = now()

    def end_line(self):
        self.log_entries.append(
            faasd_pb2.LogEntry(
                message=printable(terminal_line("".join(self.pending))),
                timestamp=self.pending_time or now(),
                type=self.pending_type,
            )
        )
        self.pending = []
        self.pending_type = None
        self.pending_time = None

    def flush(self):
        """Makes what was written since the last line end an entry."""
        if self.pending_type is not None:
            self.end_line()


def terminal_line(line):
    """What a terminal shows of line at its end: the text after its last carriage return. A progress bar redraws
    its line with "\\r" and no line end, so its line holds every frame, where the last is what's meant. A "\\r" at
    the line's end, as from a Windows line end, ends the line like "\\n" alone."""
    return line.rstrip("\r").rpartition("\r")[2]


def printable(text):
    """text, with any lone surrogate as U+FFFD, so that a protobuf string can hold it. Text decoded with
    errors="surrogateescape", as pandas' encoding_errors and open's errors allow, keeps the bytes that aren't UTF-8
    as surrogates, and a brick's log or error mustn't fail its call for them."""
    return SURROGATE.sub("\ufffd", text)


SURROGATE = re.compile("[\ud800-\udfff]")


def now():
    timestamp = timestamp_pb2.Timestamp()
    timestamp.GetCurrentTime()
    return timestamp


class LogWriter(io.TextIOBase):
    """Stands in for stdout or stderr while a brick runs, and writes to the call's CallLog.

    Something the brick set up can keep the LogWriter after its call, such as the StreamHandler that logging.warning()
    or logging.basicConfig() adds to the root logger on the sys.stderr of that moment. So once the call has ended, what
    it's given goes on to the stdout or stderr of the time instead, which is the log of the call running then, if any,
    rather than to the ended call's log."""

    def __init__(self, call_log, log_type):
        self.call_log = call_log
        self.log_type = log_type
        self.ended = False

    def writable(self):
        return True

    def write(self, text):
        if not self.ended:
            self.call_log.write(text, self.log_type)
        else:
            stream = sys.stdout if self.log_type == faasd_pb2.LogEntry.STDOUT else sys.stderr
            if stream is not self and stream is not None:
                stream.write(text)
        return len(text)

    def flush(self):
        pass


@contextlib.contextmanager
def call_output(log_entries):
    """Makes stdout and stderr write to the call's log_entries while it runs, a line to an entry."""
    call_log = CallLog(log_entries)
    writers = [LogWriter(call_log, faasd_pb2.LogEntry.STDOUT), LogWriter(call_log, faasd_pb2.LogEntry.STDERR)]
    try:
        with contextlib.redirect_stdout(writers[0]), contextlib.redirect_stderr(writers[1]):
            yield
    finally:
        for writer in writers:
            writer.ended = True
        call_log.flush()


@contextlib.contextmanager
def call_warnings(fn_name, code):
    """Shows the warnings the brick raises in the call's logs, on every call, as R's bricks do (with_log in
    common/workers/r/R/run.R).

    Python shows a warning once per place in the code, under the default filters, and remembers where in the module's
    __warningregistry__. A library brick's module is imported once for the process, so its warnings would show on its
    first call only. Entering catch_warnings changes the filters' version, which makes every registry start again, so
    each call shows a warning the first time it raises it, as the first call did, and the filters stay as they are.
    The warnings are written to the call's stderr, whatever showwarning the host set, such as logging's.

    A temporary brick's warning names its file as format_stacktrace does, /<fn_name with / for .>.py, with the line
    from code, rather than "<string>"."""
    with warnings.catch_warnings():
        warnings.showwarning = call_showwarning(fn_name, code)
        yield


def call_showwarning(fn_name, code):
    """A warnings.showwarning that writes to sys.stderr, the call's log while it runs. A temporary brick's own
    warnings are shown under its name, and others as Python shows them."""
    lines = code.split("\n") if code is not None else []

    def showwarning(message, category, filename, lineno, file=None, line=None):
        if code is not None and filename == "<string>" and warned_from_brick(code, lineno):
            filename = brick_path(fn_name)
            if line is None and 0 < lineno <= len(lines):
                line = lines[lineno - 1]
        try:
            (file or sys.stderr).write(warnings.formatwarning(message, category, filename, lineno, line))
        except OSError:
            # as warnings' own showwarning: the file is gone
            pass

    return showwarning


def warned_from_brick(code, lineno):
    """Whether the "<string>" code that a warning names at lineno is the brick's own: the nearest frame at that place,
    from where the warning is shown outwards, runs a code object compiled from code. Code that exec or eval compiled is
    "<string>" too."""
    frame = sys._getframe(1)
    while frame is not None:
        if frame.f_code.co_filename == "<string>" and frame.f_lineno == lineno:
            return frame.f_code in brick_code_objects(code)
        frame = frame.f_back
    return False


def brick_path(fn_name):
    """The file name a temporary brick's stack trace and warnings show, as the brick has no file."""
    return "/" + fn_name.replace(".", "/") + ".py"


def log_call(log_entries, env_vars, app_name, fn_name):
    """Masks the secure env vars' values in the call's logs, and writes them to the app.<app_name>.<fn_name> logger
    too. It runs after the redirect, so that a log handler writing to sys.stderr doesn't add entries, and it logs the
    entries the call had, so that one added while it logs isn't logged in turn."""
    mask_log_entries(log_entries, env_vars)
    app_log = getLogger(".".join(part for part in ("app", app_name, fn_name) if part))
    for log_entry in list(log_entries):
        extra = {"timestamp": log_entry.timestamp.seconds + log_entry.timestamp.nanos / 1e9}
        if log_entry.type == faasd_pb2.LogEntry.STDOUT:
            app_log.info(log_entry.message, extra=extra)
        else:
            app_log.error(log_entry.message, extra=extra)


@contextlib.contextmanager
def call_env(env_vars):
    """Makes the call's env vars, and no others, os.environ while it runs. Inside a call_env with the same vars, as in
    compute_tmp_fn, it only puts back what the brick changed.

    The C library keeps the time zone that time.tzset() last read from TZ, whatever os.environ holds after, so a brick
    that sets TZ and calls tzset would move every later call in the process to its zone. tzset is called again once
    os.environ is back, where Python has it: CPython on Unix has it, Pyodide doesn't.

    It puts back the working directory too, which a brick may change with os.chdir: the hosts write the data files
    that bricks read under it, at data/<path>, so every call must start there, whatever a call before it did."""
    environ = {env_var.name: env_var.value for env_var in env_vars}
    old_environ = dict(os.environ)
    old_cwd = working_directory()
    try:
        if old_environ != environ:
            set_environ(environ)
        yield
    finally:
        set_working_directory(old_cwd)
        set_environ(old_environ)
        if hasattr(time, "tzset"):
            time.tzset()


def working_directory():
    """The working directory, or None when it can't be read, as when a brick removed it."""
    try:
        return os.getcwd()
    except OSError:
        return None


def set_working_directory(cwd):
    """Makes cwd, if any, the working directory again, unless it still is. A folder removed since stays left, as
    there is nowhere to go back to."""
    if cwd is None or working_directory() == cwd:
        return
    try:
        os.chdir(cwd)
    except OSError as e:
        log.warning("could not go back to the working directory %s: %s", cwd, e)


def set_environ(environ):
    """Makes environ all of os.environ. os.environ.clear() would take time quadratic in its size, since it removes one
    var at a time and lists them all again for each."""
    for name in [name for name in os.environ if name not in environ]:
        del os.environ[name]
    os.environ.update(environ)


def format_stacktrace(e: Exception, fn_name: str, code: Union[str, None]) -> Tuple[List[str], int]:
    """
    Formats the stack trace of what fn raised, without the runner's own frame, and the line of the brick's code it
    was raised on.

    A temporary brick's code is compiled as "<string>", so traceback finds no file for its frames, and shows neither
    the brick nor the line. Its frames are named after the brick, as /<fn_name with / for .>.py, with the line from
    code. Code that exec, eval or dataclasses compiled while the brick ran is named "<string>" too, but its line
    numbers count in another text: its frames stay as Python shows them. A brick's own frame is told apart
    by its code object, one of those compiled from code.

    As Python's own traceback does, it shows first the exceptions that e was raised from or while handling, each
    followed by the sentence that links it to the next, each exception's notes after its line, and a frame repeated
    in a row RECURSIVE_CUTOFF times, as in a RecursionError, with the further repeats counted rather than shown.
    """
    brick_codes = brick_code_objects(code) if code is not None else frozenset()
    lines = code.split("\n") if code is not None else []
    formatted_stacktrace = []
    for exception, link in reversed(exception_chain(e)):
        # the raised exception's first frame is the runner's own call of fn, which isn't shown
        skip = 1 if exception is e else 0
        formatted_stacktrace.extend(exception_lines(exception, skip, fn_name, brick_codes, lines))
        if link is not None:
            formatted_stacktrace.extend(["", link, ""])
    tb = traceback.extract_tb(e.__traceback__)
    # the call itself raised, as for a missing or unexpected input, so no line of the brick's code ran
    error_on_line = (tb[1].lineno or 0) if len(tb) > 1 else 0
    return formatted_stacktrace, error_on_line


# Python's sentences after an exception that another was raised from, or while handling
CAUSE = "The above exception was the direct cause of the following exception:"
CONTEXT = "During handling of the above exception, another exception occurred:"
# As in traceback: past this many repeats in a row, a frame is counted rather than shown
RECURSIVE_CUTOFF = 3


def exception_chain(e: BaseException) -> List[Tuple[BaseException, Union[str, None]]]:
    """e, then the exception it was raised from or while handling, and so on, newest first, each with the sentence
    that follows it in the stack trace: none for e, and for an earlier one how it led to the one before it in the
    list. An exception met again ends the chain, as in traceback."""
    chain = []
    seen = set()
    current, link = e, None
    while current is not None and id(current) not in seen:
        seen.add(id(current))
        chain.append((current, link))
        if current.__cause__ is not None:
            current, link = current.__cause__, CAUSE
        elif current.__context__ is not None and not current.__suppress_context__:
            current, link = current.__context__, CONTEXT
        else:
            current = None
    return chain


def exception_lines(exception, skip, fn_name, brick_codes, lines) -> List[str]:
    """One exception's part of the stack trace: its frames from the skip-th on, then its line and notes."""
    formatted = ["Traceback (most recent call last):"]
    tb = traceback.extract_tb(exception.__traceback__)
    frame_codes = [frame.f_code for frame, _ in traceback.walk_tb(exception.__traceback__)]
    last, count = None, 0
    for frame, frame_code in list(zip(tb, frame_codes))[skip:]:
        place = (frame.filename, frame.lineno, frame.name)
        if place != last:
            formatted.extend(repeated_line(count))
            last, count = place, 0
        count += 1
        if count > RECURSIVE_CUTOFF:
            continue
        is_brick = frame.filename == "<string>" and frame_code in brick_codes
        filename = brick_path(fn_name) if is_brick else frame.filename
        formatted.append(f'  File "{filename}", Line {frame.lineno}, in {frame.name}')
        if frame.line:
            formatted.append(f"    {frame.line}")
        if is_brick and frame.lineno and 0 < frame.lineno <= len(lines):
            formatted.append(f"    {lines[frame.lineno - 1].lstrip()}")
    formatted.extend(repeated_line(count))
    text = exception_text(exception)
    formatted.append(f"{exception.__class__.__name__}: {text}" if text else exception.__class__.__name__)
    notes = getattr(exception, "__notes__", None)
    if isinstance(notes, (list, tuple)):
        formatted.extend(note if isinstance(note, str) else exception_text(note) for note in notes)
    return formatted


def repeated_line(count: int) -> List[str]:
    """The line that counts a frame's repeats past RECURSIVE_CUTOFF, if any, in traceback's words."""
    more = count - RECURSIVE_CUTOFF
    return [f"  [Previous line repeated {more} more time{'s' if more > 1 else ''}]"] if more > 0 else []


def exception_text(value) -> str:
    """str(value), or what traceback shows when that fails."""
    try:
        return str(value)
    except Exception:
        return "<exception str() failed>"


def brick_code_objects(code: str) -> frozenset:
    """The code objects compiled from a temporary brick's code: its module's, and those of every function, class and
    lambda in it, at any depth. Code objects compare by what they hold, so a new compile of the same code matches."""
    found = set()
    pending = [compile_code(code)]
    while pending:
        current = pending.pop()
        found.add(current)
        pending.extend(const for const in current.co_consts if isinstance(const, types.CodeType))
    return frozenset(found)


def format_error_message(e: Exception, error_on_line: int, fn_name: str, env_vars) -> str:
    """
    The message shown to whoever computed the function, for example in a dagboard: the exception's own text,
    then where it was raised.

    The values of secure environment variables are masked, because the exception text can contain them (an API
    key in a request URL, for example). Masking comes before truncating, so that no part of a secret is left.
    """
    text = printable(str(e))
    text = f"{e.__class__.__name__}: {text}" if text else e.__class__.__name__
    text = mask_secrets(text, env_vars)
    if len(text) > MAX_ERROR_TEXT_LENGTH:
        text = text[: MAX_ERROR_TEXT_LENGTH - 3] + "..."
    return f"{text} (line {error_on_line} in {fn_name})"


def mask_log_entries(log_entries, env_vars):
    """
    Masks the values of secure environment variables in what a function printed, as format_error_message does
    in its exception text, because the logs reach whoever computed the function too.
    """
    for log_entry in log_entries:
        log_entry.message = mask_secrets(log_entry.message, env_vars)


def mask_secrets(text: str, env_vars) -> str:
    secrets = {env_var.value for env_var in env_vars if env_var.secure and env_var.value}
    secrets |= {quote(secret, safe="") for secret in secrets}
    # longest first, so that a secret containing another one is masked whole
    for secret in sorted(secrets, key=len, reverse=True):
        text = text.replace(secret, "***")
    return text
