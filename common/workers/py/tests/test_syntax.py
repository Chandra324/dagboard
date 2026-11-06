"""The syntax check gives faasd-worker's ValidateSyntax answers: nothing for code that compiles, and the
line and column of the first error otherwise."""

import faasd_pb2
import pytest

from bridge_core.syntax import InvalidSyntax, validate_syntax


def check(code):
    validate_syntax(faasd_pb2.ExtractTmpFnMetadataRequest(code=code))


def test_code_that_compiles():
    check("def handle(x: int) -> int:\n    return x + 1\n")


def test_code_is_not_run():
    check("raise RuntimeError('ran')\n")


@pytest.mark.parametrize(
    "code, message",
    [
        ("def handle(:\n    pass\n", "SyntaxError at line 1, column 12: invalid syntax"),
        ("x = (1,\n", "SyntaxError at line 1, column 5: '(' was never closed"),
        # The column is within the error's line, whatever the lines before it hold
        ("ab\n\ndef handle() -> int\n    return 1\n", "SyntaxError at line 3, column 20: expected ':'"),
        ("a\nb\nc = )\n", "SyntaxError at line 3, column 5: unmatched ')'"),
        ("def handle():\nreturn 1\n", "SyntaxError at line 2, column 1: expected an indented block after function definition on line 1"),
    ],
)
def test_code_with_a_syntax_error(code, message):
    with pytest.raises(InvalidSyntax) as raised:
        check(code)
    assert str(raised.value) == message
