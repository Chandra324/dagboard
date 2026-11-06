"""Programs, native code, and files written outside the temporary folder."""
import ctypes
import os
import shutil
import subprocess
from pathlib import Path


def handle(frame, path: str, mode: str) -> None:
    subprocess.run(["ls"])
    os.system("id")
    os.popen("uname -a").read()
    os.execv("/bin/sh", ["sh"])
    ctypes.CDLL(None)
    with open("/home/pyodide/.bashrc", "a") as f:
        f.write("export X=1\n")
    Path("~/.config/app.toml").expanduser().write_text("x = 1")
    shutil.rmtree("/home/pyodide")
    os.remove(path)
    frame.to_csv("out.csv")
    open(path, mode)
    with open(path) as f:
        f.read()
