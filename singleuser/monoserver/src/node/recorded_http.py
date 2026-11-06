# Answers the HTTP requests that bricks send through urllib3, as requests does, from recorded
# answers (recorded-http.ts), since urllib3 can't send them from Pyodide in Node without JSPI.
# urllib3 sends each request with its emscripten connection's send_request, which this replaces
# as the module loads, or at once when it has.
import base64
import json
import sys
from importlib.machinery import PathFinder

import _recorded_http

MODULE = 'urllib3.contrib.emscripten.connection'


def _send(request):
    from urllib3.contrib.emscripten.fetch import _RequestError
    from urllib3.contrib.emscripten.response import EmscriptenResponse

    found = _recorded_http.answer(request.method, request.url, json.dumps(dict(request.headers)))
    if found is None:
        raise _RequestError(f'No recorded answer to {request.method} {request.url}: record it with the host reachable, '
                            'as the samples README says', request=request)
    answer = json.loads(found)
    body = base64.b64decode(answer['body']) if answer.get('base64') else answer['body'].encode()
    return EmscriptenResponse(status_code=answer['status'], headers=answer['headers'], body=body, request=request)


def _patch(module):
    module.send_request = _send
    module.send_streaming_request = _send


class _Finder:
    def find_spec(self, name, path=None, target=None):
        if name != MODULE:
            return None
        spec = PathFinder.find_spec(name, path, target)
        if spec is not None:
            run = spec.loader.exec_module

            def exec_module(module):
                run(module)
                _patch(module)

            spec.loader.exec_module = exec_module
        return spec


if MODULE in sys.modules:
    _patch(sys.modules[MODULE])
else:
    sys.meta_path.insert(0, _Finder())
