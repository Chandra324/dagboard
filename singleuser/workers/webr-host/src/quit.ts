// R's quit() and q() ends R, which no condition handler catches: in webR it ends the worker's R, so
// the call fails UNAVAILABLE, the pool runs it again in another worker, which it ends too, and the
// user sees only "Program terminated". The host puts a `quit` and a `q` on R's search path
// that stop with the brick's error instead, so the bridge gives it as any other, with its line, and
// the worker lives on, as a Python brick's sys.exit() fails only its call.
//
// A brick's code runs in an environment under the global one, and a library's package code is
// attached on the search path before these, so both find the shims before `package:base`.
// `base::quit()` stays out of reach, as `base::library()` is for the package shims (packages.ts).

/** The name R's search path gives the quit shims. */
export const QUIT_SHIM_NAME = 'mq:quit';

/** The error a brick that calls `name()`, quit or q, gets. */
export const quitMessage = (name: string): string => `${name}() ends R, which a brick can't do: return its result instead`;

/** R that puts the quit shims on the search path. It answers "", as the host's evalRString needs. */
export const QUIT_SHIM = `{
  local({
    refuse <- function(message) function(...) stop(message, call. = FALSE)
    shims <- new.env(parent = emptyenv())
    shims$quit <- refuse("${quitMessage('quit')}")
    shims$q <- refuse("${quitMessage('q')}")
    attach(shims, name = "${QUIT_SHIM_NAME}", warn.conflicts = FALSE)
  })
  ""
}`;
