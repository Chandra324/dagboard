"""probe_url's probe, common/contracts/ai/probe-url.json, run as both engines run it: a temporary
brick on the url input, here through the runner as a worker runs ComputeCode. It reads a server on
127.0.0.1 that sends CORS headers on some paths and not on others, with requests where the runtime has
it and with the standard library where it doesn't."""

import json
import sys
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import faasd_pb2
import pytest

import bridge_core.runner as runner

pytestmark = pytest.mark.skipif(sys.platform == "emscripten", reason="Pyodide can't serve HTTP or reach it from Node")

PROBE = Path(__file__).resolve().parents[3] / "contracts" / "ai" / "probe-url.json"
CODE = "\n".join(json.loads(PROBE.read_text(encoding="utf-8"))["code"]) + "\n"
RATES = json.dumps({"base": "EUR", "rates": {"USD": 1.1}})


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        path = self.path.split("?")[0]
        status, headers, body = 200, {"Content-Type": "application/json"}, RATES.encode()
        if path == "/cors/latest":
            headers["Access-Control-Allow-Origin"] = "*"
            headers["Set-Cookie"] = "session=abc"
        elif path == "/origin/latest":
            headers["Access-Control-Allow-Origin"] = "https://app.example.com"
        elif path == "/long":
            headers["Content-Type"] = "text/plain; charset=utf-8"
            body = ("é" * 1000).encode()
        elif path == "/moved":
            status, headers, body = 302, {"Location": "/cors/latest"}, b""
        elif path == "/missing":
            status, body = 404, b'{"message": "not found"}'
        self.send_response(status)
        for name, value in headers.items():
            self.send_header(name, value)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *args):
        pass


@pytest.fixture(scope="module")
def base():
    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    yield f"http://127.0.0.1:{server.server_address[1]}"
    server.shutdown()
    server.server_close()


@pytest.fixture(params=["requests", "urllib"])
def client(request, monkeypatch):
    """Runs each test with requests, when the runtime has it, and without it."""
    if request.param == "requests":
        pytest.importorskip("requests")
    else:
        # An import of a module that sys.modules maps to None raises ImportError
        monkeypatch.setitem(sys.modules, "requests", None)
    return request.param


def probe(url):
    """The probe's answer for url: its JSON, or the response's error message."""
    response = runner.compute_tmp_fn(
        faasd_pb2.ComputeTmpFnRequest(
            code=CODE,
            function_name="probe_url",
            inputs={"items": [{"name": "url", "value": {"scalar": {"string": url}}}]},
        )
    )
    if response.HasField("error"):
        return response.error.message
    (output,) = response.outputs.items
    return json.loads(output.value.scalar.string)


def test_a_host_that_lets_any_page_read_it(base, client):
    result = probe(f"{base}/cors/latest?base=EUR")
    assert result["checkedIn"] == "server"
    assert (result["reached"], result["status"], result["finalUrl"], result["error"]) == (True, 200, None, None)
    assert result["cors"] == {"allowOrigin": "*", "browserCanRead": True}
    assert result["contentType"] == "application/json"
    assert json.loads(result["body"]) == json.loads(RATES)
    assert result["truncated"] is False
    # The names in lower case, and not the host's cookie
    assert result["headers"]["access-control-allow-origin"] == "*"
    assert "set-cookie" not in result["headers"]


def test_a_host_without_cors_headers_or_for_another_origin(base, client):
    assert probe(f"{base}/plain/latest")["cors"] == {"allowOrigin": None, "browserCanRead": False}
    assert probe(f"{base}/origin/latest")["cors"] == {"allowOrigin": "https://app.example.com", "browserCanRead": False}


def test_the_first_kb_of_a_long_body_and_where_a_redirect_ends(base, client):
    long = probe(f"{base}/long")
    assert long["truncated"] is True
    # 1024 bytes of two-byte characters, as text
    assert long["body"] == "é" * 512
    moved = probe(f"{base}/moved")
    assert (moved["status"], moved["finalUrl"]) == (200, f"{base}/cors/latest")


def test_an_error_status_is_an_answer(base, client):
    missing = probe(f"{base}/missing")
    assert (missing["reached"], missing["status"], missing["error"]) == (True, 404, None)
    assert "not found" in missing["body"]


def test_a_host_that_cant_be_reached(client):
    # A port that nothing listens on
    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    port = server.server_address[1]
    server.server_close()
    result = probe(f"http://127.0.0.1:{port}/")
    assert (result["reached"], result["status"]) == (False, None)
    assert result["error"].startswith("The URL couldn't be reached: ")


@pytest.mark.parametrize(
    "url, refusal",
    [
        ("ftp://example.com/data", "takes an http or https URL"),
        ("https://user:abc@example.com/data", "without its user name and password"),
        ("https://example.com/data?symbol=AAPL&apikey=abc", "without its apikey parameter"),
        ("https://example.com/data?API-KEY=abc&token=def", "without its API-KEY, token parameter"),
    ],
)
def test_it_sends_no_secrets(url, refusal):
    message = probe(url)
    assert isinstance(message, str) and refusal in message
    # The secret isn't in the refusal
    assert "abc" not in message
