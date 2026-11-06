"""The Python bridge: imports, describes, runs and encodes Python bricks, with the same code in
CPython and in Pyodide.

- importer, meta and encoder are the modules faasd-worker runs bricks with, too.
  encoder's code is in the encoding package, one module per kind of value.
- runner and syntax are what a host calls. They take and return the shared messages in faasd.proto.

The generated *_pb2 modules come from common/contracts/shared/py, which the host puts on sys.path.
"""
