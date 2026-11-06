"""Serves bridge_core (common/workers/py) to the conformance runner's bridge-core target, in CPython.
The bridge-core-pyodide target imports it in Pyodide instead, and calls answer() itself.

It reads one request per line on stdin, {"method", "request"}, and writes one reply per line on
stdout, {"response"} or {"error": {"code", "message"}}. The methods are the worker's, ComputeTmpFn
and ExtractTmpFnMetadata, with their messages in protojson. An error has faasd-worker's gRPC code:
NOT_FOUND for a missing brick and INTERNAL for the bridge's own failures.

    <python with bridge_core's dependencies> -I bridge_core_host.py
"""

import json
import os
import sys
import time
from pathlib import Path

# Bricks run in UTC, as on the servers: the encoder sends a naive time, such as datetime.now()'s,
# as UTC. Pyodide's time has no tzset: its host starts Python in UTC instead (common/workers/pyodide).
os.environ["TZ"] = "UTC"
if hasattr(time, "tzset"):
    time.tzset()
ROOT = Path(__file__).resolve().parents[4]
sys.path[:0] = [str(ROOT / "common" / "workers" / "py"), str(ROOT / "common" / "contracts" / "shared" / "py")]

import faasd_pb2  # noqa: E402
from google.protobuf import json_format  # noqa: E402

from bridge_core import runner  # noqa: E402
from bridge_core.importer import MissingFunction  # noqa: E402

METHODS = {
    "ComputeTmpFn": (faasd_pb2.ComputeTmpFnRequest, runner.compute_tmp_fn),
    "ExtractTmpFnMetadata": (faasd_pb2.ExtractTmpFnMetadataRequest, runner.extract_tmp_fn_metadata),
}
INVALID_ARGUMENT, NOT_FOUND, UNIMPLEMENTED, INTERNAL = 3, 5, 12, 13


def answer(line):
    call = json.loads(line)
    if call.get("method") not in METHODS:
        return {"error": {"code": UNIMPLEMENTED, "message": f"no method {call.get('method')}"}}
    message, method = METHODS[call["method"]]
    try:
        request = json_format.ParseDict(call.get("request", {}), message())
    except json_format.ParseError as err:
        return {"error": {"code": INVALID_ARGUMENT, "message": str(err)}}
    try:
        response = method(request)
    except MissingFunction as err:
        return {"error": {"code": NOT_FOUND, "message": str(err)}}
    except Exception as err:
        return {"error": {"code": INTERNAL, "message": f"{type(err).__name__}: {err}"}}
    # unpopulated fields too, as the gateway writes them
    return {"response": json_format.MessageToDict(response, always_print_fields_with_no_presence=True)}


def main():
    # replies go to stdout, and anything else printed to stderr
    replies, sys.stdout = sys.stdout, sys.stderr
    for line in sys.stdin:
        if line.strip():
            replies.write(json.dumps(answer(line)) + "\n")
            replies.flush()


if __name__ == "__main__":
    main()
