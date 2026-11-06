# Builds each description on stdin with the checker's build() and describes the value back with
# describe(), for test/encoder-checker.test.ts. Run as: python3 -I checker-roundtrip.py <checker.py>
# A stand-in for wire_types_pb2 holds bytes, since the checker only needs Any's two fields.

import json
import sys
import types


class Any:
    def __init__(self, type_ref="", value=b""):
        self.type_ref = type_ref
        self.value = value


sys.modules["wire_types_pb2"] = types.SimpleNamespace(Any=Any)
checker = {}
with open(sys.argv[1]) as f:
    exec(compile(f.read(), sys.argv[1], "exec"), checker)
out = []
for native in json.load(sys.stdin):
    try:
        out.append({"ok": json.loads(checker["describe"](checker["build"](json.dumps(native))))})
    except Exception as err:
        out.append({"error": f"{type(err).__name__}: {err}"})
json.dump(out, sys.stdout)
