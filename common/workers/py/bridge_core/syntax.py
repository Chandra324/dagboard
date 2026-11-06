"""The syntax check: faasd-worker's ValidateSyntax, without gRPC."""

import faasd_pb2


class InvalidSyntax(Exception):
    """The code doesn't compile. The message says where: "SyntaxError at line <l>, column <c>: <msg>"."""


def validate_syntax(request: faasd_pb2.ExtractTmpFnMetadataRequest) -> None:
    """Compiles request.code without running it. Raises InvalidSyntax if it doesn't compile."""
    try:
        compile(request.code, "<string>", "exec")
    except SyntaxError as e:
        # Python gives the column within the error's line, from 1. An error without a position, as a null
        # byte gives, isn't one the editor can mark, so it's raised as it is.
        if e.lineno is None or e.offset is None:
            raise
        raise InvalidSyntax(f"SyntaxError at line {e.lineno}, column {e.offset}: {e.msg}") from None
