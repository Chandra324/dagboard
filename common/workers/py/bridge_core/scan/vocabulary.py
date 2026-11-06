"""The tables of what the scan looks for: the modules and calls that reach other hosts, the page's
JavaScript or the system, the calls that write files, and those that run code or load it from data."""
from bridge_core.analysis.python import PATH_KEYWORDS

# Modules that reach other hosts: importing one, or a module under it, is a finding
NETWORK_MODULES = {
    "requests": "sends HTTP requests",
    "urllib.request": "opens URLs",
    "urllib3": "sends HTTP requests",
    "http.client": "sends HTTP requests",
    "httpx": "sends HTTP requests",
    "aiohttp": "sends HTTP requests",
    "socket": "opens network connections",
    "ftplib": "connects to FTP servers",
    "smtplib": "sends email",
    "poplib": "reads email",
    "imaplib": "reads email",
    "telnetlib": "opens network connections",
    "xmlrpc.client": "calls remote servers",
    "websocket": "opens WebSockets",
    "websockets": "opens WebSockets",
    "pyodide.http": "fetches URLs from the browser",
    "pyodide_http": "fetches URLs from the browser",
    "micropip": "installs packages from the network, whose code then runs",
}
# Calls that contact a host, with the position of their URL, host or address argument
NETWORK_CALLS = {
    **{f"{m}.{verb}": 0 for m in ("requests", "httpx") for verb in ("get", "post", "put", "patch", "delete", "head", "options", "stream")},
    "requests.request": 1,
    "httpx.request": 1,
    "urllib3.request": 1,
    "urllib.request.urlopen": 0,
    "urllib.request.Request": 0,
    "urllib.request.urlretrieve": 0,
    "http.client.HTTPConnection": 0,
    "http.client.HTTPSConnection": 0,
    "socket.create_connection": 0,
    "socket.getaddrinfo": 0,
    "socket.gethostbyname": 0,
    "pyodide.http.pyfetch": 0,
    "pyodide.http.open_url": 0,
    "micropip.install": None,
    "js.fetch": 0,
    "js.XMLHttpRequest": None,
    "js.WebSocket": 0,
    "js.EventSource": 0,
    "js.navigator.sendBeacon": 0,
}
# The calls of those whose argument is a host or a (host, port) address, not a URL
HOST_CALLS = {"http.client.HTTPConnection", "http.client.HTTPSConnection", "socket.create_connection", "socket.getaddrinfo", "socket.gethostbyname"}
# The keywords that can name a URL, a host or an address
URL_KEYWORDS = {"url", "uri", "host", "hostname", "address", "input", "resource", "endpoint", "href", *PATH_KEYWORDS}
# Methods that may fetch a URL they're given, on objects the scan can't follow
FETCH_METHODS = {
    "get", "post", "put", "patch", "delete", "head", "request", "fetch", "urlopen", "open", "download", "connect",
    "read_csv", "read_json", "read_parquet", "read_excel", "read_html", "read_table", "read_xml", "read_pickle",
}
# Functions that handle URLs without fetching them
URL_TOOLS = ("urllib.parse.", "re.", "logging.", "warnings.", "string.", "textwrap.", "html.", "json.", "os.path.", "posixpath.")

BROWSER_MODULES = {
    "js": "reaches the page's JavaScript and the browser's APIs",
    "pyodide.ffi": "reaches the page's JavaScript",
    "pyodide_js": "reaches Pyodide's JavaScript",
}
BROWSER_CALLS = {"pyodide.code.run_js": "runs JavaScript in the page"}

SYSTEM_MODULES = {
    "subprocess": "runs programs",
    "_posixsubprocess": "runs programs",
    "pty": "runs programs",
    "multiprocessing": "starts processes",
    "ctypes": "calls native code",
    "_ctypes": "calls native code",
    "cffi": "calls native code",
}
SYSTEM_CALLS = {
    "os.system": "runs a shell command",
    "os.popen": "runs a shell command",
    "os.fork": "starts a process",
    "os.forkpty": "starts a process",
    "os.posix_spawn": "runs a program",
    "os.posix_spawnp": "runs a program",
    "os.kill": "signals a process",
    "os.killpg": "signals processes",
    "os.startfile": "opens a file with its program",
}
SYSTEM_PREFIXES = {"os.exec": "runs a program in place of Python", "os.spawn": "runs a program"}

# Calls that write files, with the position of the path they change. open-like calls write only
# with a mode that does, at the position given.
OPEN_CALLS = {"open": 1, "io.open": 1, "codecs.open": 1, "gzip.open": 1, "bz2.open": 1, "lzma.open": 1, "tarfile.open": 1, "zipfile.ZipFile": 1}
WRITE_CALLS = {
    **{f"os.{name}": 0 for name in (
        "remove", "unlink", "rmdir", "removedirs", "makedirs", "mkdir", "chmod", "chown", "lchown", "truncate",
        "utime", "mkfifo", "mknod",
    )},
    **{f"os.{name}": 1 for name in ("rename", "renames", "replace", "symlink", "link")},
    **{f"shutil.{name}": 0 for name in ("rmtree", "chown", "make_archive")},
    **{f"shutil.{name}": 1 for name in ("move", "copy", "copy2", "copyfile", "copytree", "copymode", "copystat", "unpack_archive")},
    **{f"numpy.{name}": 0 for name in ("save", "savetxt", "savez", "savez_compressed")},
    "matplotlib.pyplot.savefig": 0,
}
# Methods that write a file whatever they're called on, and those that do when called on a path
WRITE_METHODS = {"write_text", "write_bytes", "symlink_to", "hardlink_to", "extractall"}
PATH_WRITE_METHODS = {"unlink", "rmdir", "mkdir", "touch", "chmod", "rename", "replace"}
PATH_CALLS = {"pathlib.Path", "pathlib.PurePath", "pathlib.PosixPath", "pathlib.PurePosixPath"}
PATH_METHODS = {"with_name", "with_suffix", "with_stem", "joinpath", "resolve", "absolute", "expanduser"}
JOIN_CALLS = {"os.path.join", "posixpath.join", *PATH_CALLS}
# Files in memory, which writing changes no file
MEMORY_CALLS = {"io.BytesIO", "io.StringIO"}
# os.open's flags that write
WRITE_FLAGS = {"O_WRONLY", "O_RDWR", "O_CREAT", "O_APPEND", "O_TRUNC"}

CODE_BUILTINS = {"eval", "exec", "compile", "__import__"}
UNPICKLES = "unpickles data, which can run any code"
# Calls that unpickle only when an argument lets them, with its position and keyword
PICKLE_FLAGS = {"numpy.load": (2, "allow_pickle")}
IMPORT_CALLS = {"__import__", "importlib.import_module", "importlib.__import__"}
# Calls that run code they load from data or files, whatever their arguments
CODE_CALLS = {
    **dict.fromkeys(("marshal.loads", "marshal.load"), "loads compiled code from data"),
    **dict.fromkeys(
        ("pickle.loads", "pickle.load", "pickle.Unpickler", "_pickle.loads", "_pickle.load", "dill.loads", "dill.load",
         "cloudpickle.loads", "cloudpickle.load", "joblib.load", "pandas.read_pickle", "pandas.io.pickle.read_pickle",
         "shelve.open", "shelve.Shelf", "shelve.BsdDbShelf", "shelve.DbfilenameShelf"),
        UNPICKLES,
    ),
    **dict.fromkeys(("runpy.run_path", "runpy.run_module"), "runs another module's code"),
    **dict.fromkeys(
        ("importlib.util.spec_from_file_location", "importlib.util.spec_from_loader", "importlib.util.module_from_spec",
         "importlib.machinery.SourceFileLoader", "importlib.machinery.SourcelessFileLoader", "importlib.reload"),
        "loads a module's code by hand",
    ),
    **dict.fromkeys(("types.FunctionType", "types.CodeType"), "builds a function from code objects"),
    **dict.fromkeys(("pyodide.code.eval_code", "pyodide.code.eval_code_async"), "runs code given as text"),
    **dict.fromkeys(("code.interact", "code.InteractiveInterpreter", "code.InteractiveConsole", "codeop.compile_command"), "runs code given as text"),
}
# Modules whose attributes looked up by a computed name hide what the code uses
HIDING_MODULES = {
    "builtins", "os", "sys", "subprocess", "importlib", "socket", "ctypes", "marshal", "pickle", "js", "pyodide",
    "requests", "urllib", "http",
}
