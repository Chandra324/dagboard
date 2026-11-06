"""The page's JavaScript, reached from a brick."""
import pyodide_js
from js import document, localStorage
from pyodide.code import run_js
from pyodide.ffi import to_js


def handle(key: str) -> str:
    run_js("console.log('hello')")
    document.title = to_js(key)
    return localStorage.getItem(key) or pyodide_js.version
