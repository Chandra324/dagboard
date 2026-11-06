"""The Pyodide host's Python side: it answers faasd-worker's four WorkerService methods
for bricks with bridge_core (common/workers/py), as faasd-worker's servicer does, on the shared
messages of faasd.proto in binary protobuf, one call at a time.

The worker (src/host.ts) imports this package and calls the functions it exports:
- use_lock() gives it the lock the worker started from, and use_environment() the managed
  environment, where the host's wheel doesn't hold it;
- imports() gives the code that the worker loads the Pyodide packages from before a brick's call,
  and answer() then answers the call;
- code() answers the analyser's methods, and scan() ScanCode;
- put_data() writes the workspace's data files, and put_packages() Start's packages.

Its modules, each of which imports only those above it:

| Module | What it holds |
|---|---|
| protocol | The methods, the status codes, and the helpers for a call's bytes and an answer's text |
| fetch | The patch of urllib3's fetch module for a brick's requests in the browser |
| parsing | What a module's source imports, read from its syntax tree |
| locating | Modules found on sys.path without importing them, and what code reaches through them |
| managed | The managed Python environment's rules, and the environment, lock and library in use |
| logs | A brick's logs while its call runs |
| bricks | answer(): the four WorkerService methods |
| needs | imports(): what the worker loads before a brick's call |
| analyser | code() and scan(): the calls that read code without running it |
| files | put_data() and put_packages() |

Importing it puts the patch of urllib3 first on sys.meta_path, and reads the managed environment
from the host's wheel where it holds one. It needs bridge_core and the generated *_pb2 modules on
sys.path, and Python in UTC.
"""

import sys

from pyodide_host.analyser import code, scan
from pyodide_host.bricks import answer
from pyodide_host.fetch import FetchPatcher
from pyodide_host.files import put_data, put_packages
from pyodide_host.managed import Refused, use_environment, use_environment_file, use_lock
from pyodide_host.needs import imports
from pyodide_host.protocol import Answer

__all__ = ["Answer", "Refused", "answer", "code", "imports", "put_data", "put_packages", "scan", "use_environment", "use_lock"]

sys.meta_path.insert(0, FetchPatcher())
use_environment_file()
