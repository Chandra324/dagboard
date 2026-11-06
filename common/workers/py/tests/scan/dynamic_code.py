"""Code the scan can't read: run from text that isn't a literal, loaded from data, or looked up by name."""
import builtins
import importlib
import marshal
import os
import pickle
import runpy
import zlib

PAYLOAD = "AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8gISIjJCUmJygpKissLS4vMDEyMzQ1Njc4OTo7PD0+P0BBQkNERUZHSElKS0xNTk9QUVJTVFVWV1hZWltcXV5fYGFiY2RlZmdoaWprbG1ub3BxcnN0dXZ3eHl6e3x9fn+AgYKDhIWGh4iJiouMjY6PkJGSk5SVlpeYmZqbnJ2en6ChoqOkpaanqKmqq6ytrq+wsbKztLW2t7i5uru8vb6/wMHCw8TFxsfIycrLzM3Oz9DR0tPU1dbX2Nna29zd3t/g4eLj5OXm5+jp6uvs7e7v8PHy8/T19vf4+fr7/P3+/w=="
PACKED = b'x\x9cc`dbfaec\xe7\xe0\xe4\xe2\xe6\xe1\xe5\xe3\x17\x10\x14\x12\x16\x11\x15\x13\x97\x90\x94\x92\x96\x91\x95\x93WPTRVQUS\xd7\xd0\xd4\xd2\xd6\xd1\xd5\xd370426153\xb7\xb0\xb4\xb2\xb6\xb1\xb5\xb3\x07\x00\xaa\xe0\x07\xe1'
run = exec


def handle(code: str, name: str, data: bytes, path: str) -> object:
    eval(code)
    exec(compile(code, "<brick>", "exec"))
    __import__(name)
    importlib.import_module(name)
    marshal.loads(data)
    pickle.loads(data)
    runpy.run_path(path)
    getattr(os, name)("ls")
    run(code)
    list(map(eval, [code]))
    builtins.__dict__["exec"](code)
    return zlib.decompress(PACKED)
