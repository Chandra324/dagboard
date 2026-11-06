"""A brick's requests through urllib3, which requests uses, in the browser. FetchPatcher patches
urllib3's module that sends a request with the browser's fetch or XHR as it loads, so that every
route leaves User-Agent to the browser, as its XHR route does, and fails as a connection error in
every browser where the browser can't load the URL. The package puts it first on sys.meta_path."""

import importlib.machinery
from importlib.machinery import ModuleSpec
from types import ModuleType
from typing import Any

# urllib3's module that sends a request with the browser's fetch or XHR
URLLIB3_FETCH = "urllib3.contrib.emscripten.fetch"


def failing_without_status(send_request: Any, request_error: type[Exception]) -> Any:
    """urllib3's XHR route, failing where the browser couldn't load the URL. It counts on a
    synchronous XMLHttpRequest throwing a NetworkError then, as Chromium's and WebKit's do. In a
    worker, Firefox's ends with status 0 instead, for a host it can't reach as for one whose CORS
    policy refuses the page, and urllib3 would hand that on as an answer, which requests doesn't
    raise for. No server answers with status 0, so it fails here as the other browsers' does, as a
    request error, which requests raises as a ConnectionError."""

    def send(request: Any) -> Any:
        response = send_request(request)
        if response.status_code == 0:
            raise request_error(
                f"A network error occurred: the browser couldn't load {request.url}; its host may be unreachable, "
                "or not let other sites read its answers (CORS)",
                request=request,
            )
        return response

    return send


class FetchPatcher:
    """Patches urllib3's module that sends a request with the browser's fetch or XHR as it loads.

    - **User-Agent** goes in the headers its fetch routes leave out. urllib3 2.5 leaves out
      "user-agent" but stores "User-agent": its XHR route compares names in lower case and drops
      it, but its fetch routes send it. The browser then asks the server for it with a CORS
      preflight, in Firefox, which a server that allows any origin rarely answers, so the request
      fails; Chromium drops the header. The app's worker could only take the XHR route before the
      frame, whose policy lets urllib3 start the worker its fetch route needs.
    - **Status 0** from its XHR route fails the request (failing_without_status)."""

    def find_spec(self, name: str, path: Any, target: Any = None) -> ModuleSpec | None:
        """The spec of urllib3's fetch module, with a loader that patches it once it has run, or
        None for any other module, which the next finder looks for."""
        if name != URLLIB3_FETCH:
            return None
        spec = importlib.machinery.PathFinder.find_spec(name, path)
        if spec is not None and spec.loader is not None:
            exec_module = spec.loader.exec_module

            def exec_and_patch(module: ModuleType) -> None:
                exec_module(module)
                module.HEADERS_TO_IGNORE = (*module.HEADERS_TO_IGNORE, "User-agent")
                module.send_request = failing_without_status(module.send_request, module._RequestError)

            spec.loader.exec_module = exec_and_patch
        return spec
