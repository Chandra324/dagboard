// R's packages, mounted on a brick's first `library()`: the recommended ones, and the
// bridge's own, bit64 and nanotime, when the bridge first gives a value one. The assets
// hold each package as webR's package repository builds it, a `.tgz` that carries an Emscripten
// filesystem index, so webR mounts it in R's library without unpacking it (`webr::mount`). The
// files stay lazy in the release that way: a page that runs no R brick fetches none of them, and
// the first brick that loads a package fetches only that package and the ones R loads with it.
//
// The host puts the shims on R's search path, so a brick's `library(MASS)`, `require()`,
// `requireNamespace()` and `MASS::ginv()` each mount the package first, and so do the calls that
// look a package up in R's library without loading it, `data(Boston, package = "MASS")`,
// `loadNamespace()`, `attachNamespace()` and `system.file(package = )`. A brick's code runs in an
// environment whose parent is the global one (the bridge's load_brick), so R finds the shims there
// before `package:base`. R itself, inside a package's namespace, reaches `base::library` and
// `base::"::"` instead, and base's bindings are locked, so the shims can't catch those: a package's
// own `needs` are mounted with it, up front.
//
// A package the environment doesn't hold, neither installed nor in the assets, fails a brick's
// `library()`, `pkg::fn` or `pkg:::fn` with an error that says so, named in the brick's own call, and
// `require()` warns so and gives FALSE, as R's do. Bricks can't install packages: `install.packages()`
// and webr's `install()` refuse, as Python's environment never holds micropip.
//
// The shims keep the managed R environment (environment.ts): while a library's code runs,
// its bricks' or its package code's, they refuse a package of the assets that the library didn't
// declare, by name, before mounting it. The host says whose code runs (USE_PACKAGES), and the
// workspace's own code, a temporary brick, loads any.
//
// webR's worker reads the file with a synchronous XMLHttpRequest, which the shim relays to the host
// and the host to the window (shim.ts, browser.ts), so a package is fetched through the window's
// caches and an R brick runs offline once its packages are cached.

import { R_ASSET_PACKAGES, type RPackage } from './runtime.ts';

/** Where the assets hold the packages, under the assets' folder. */
export const PACKAGES_FOLDER = 'packages/';

/** The name R's search path gives the host's shims. */
export const SHIM_NAME = 'mq:packages';

/** The file the assets hold for a package, under PACKAGES_FOLDER, as webR's repository names it. */
export const packageFile = ({ name, version }: RPackage): string => `${name}_${version}.tgz`;

/** `text` as an R string literal. */
const rString = (text: string): string => `"${text.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

/** `values` as an R character vector, or `character()` when there are none. */
const rStrings = (values: readonly string[]): string => (values.length === 0 ? 'character()' : `c(${values.map(rString).join(', ')})`);

/**
 * R that says whose code the shims load packages for, from `library` and `allowed` in its env: a
 * library's name, whose code loads only the assets' packages that `allowed` names
 * (environment.ts's loadablePackages), or "", the workspace's own code, which loads any. It answers "".
 */
export const USE_PACKAGES = `{ get(".mq_packages", envir = as.environment(${rString(SHIM_NAME)}))$use(library, allowed); "" }`;

/** `values` as a named R character vector, or `character()` when there are none. */
const rNamed = (values: readonly [string, string][]): string =>
  values.length === 0 ? 'character()' : `c(${values.map(([name, value]) => `${rString(name)} = ${rString(value)}`).join(', ')})`;

/**
 * R that puts the host's shims on the search path, so that a brick mounts a package from `assets`,
 * ending in `/`, the first time it loads it. `packages` defaults to R_ASSET_PACKAGES. It answers "",
 * as the host's evalRString needs, and a package the shims don't name is left to R.
 */
export function packagesShim(assets: string, packages: readonly (RPackage & { needs: readonly string[] })[] = R_ASSET_PACKAGES): string {
  const urls = rNamed(packages.map((pkg) => [pkg.name, `${assets}${PACKAGES_FOLDER}${packageFile(pkg)}`]));
  const needs = `list(${packages.map((pkg) => `${rString(pkg.name)} = ${rStrings(pkg.needs)}`).join(', ')})`;
  return `{
  local({
    urls <- ${urls}
    needs <- ${needs}
    from_base <- function(name) get(name, envir = baseenv())
    real_library <- from_base("library")
    real_require <- from_base("require")
    real_require_namespace <- from_base("requireNamespace")
    real_exported <- from_base("getExportedValue")
    real_namespace <- from_base("asNamespace")
    real_load_namespace <- from_base("loadNamespace")
    real_attach_namespace <- from_base("attachNamespace")
    real_system_file <- from_base("system.file")
    real_data <- real_exported("utils", "data")
    mount <- real_exported("webr", "mount")
    mounted <- character()
    # Whose code runs: a library's, which loads only the packages allowed, or the workspace's own, ""
    scope <- list(library = "", allowed = character())
    use <- function(library, allowed) {
      scope <<- list(library = library, allowed = allowed)
      invisible(NULL)
    }
    # Mounts the package named, and the ones R loads with it, unless it's mounted
    mount_with <- function(name) {
      if (name %in% mounted) {
        return(invisible(NULL))
      }
      for (dep in needs[[name]]) mount_with(dep)
      tryCatch(
        mount(file.path(.libPaths()[[1L]], name), urls[[name]]),
        error = function(e) stop(sprintf("could not load the R package %s: %s", name, conditionMessage(e)), call. = FALSE)
      )
      mounted <<- c(mounted, name)
      invisible(NULL)
    }
    # Mounts the package a brick loads, unless it isn't one of ours, and refuses one its library didn't declare
    ensure <- function(name) {
      if (length(name) != 1L || is.na(name) || !(name %in% names(urls))) {
        return(invisible(NULL))
      }
      if (scope$library != "" && !(name %in% scope$allowed)) {
        stop(sprintf("there is no package called '%s' for %s's bricks: add %s to Imports in its DESCRIPTION", name, scope$library, name), call. = FALSE)
      }
      mount_with(name)
    }
    # A package that's neither installed nor in the assets: one the environment doesn't hold
    absent <- function(name) {
      length(name) == 1L && is.character(name) && !is.na(name) && nzchar(name) && !(name %in% names(urls)) &&
        !nzchar(real_system_file(package = name))
    }
    absence <- function(name) sprintf("there is no package called '%s': it isn't in dagboard.ai's environment", name)
    # As R's own, packageNotFoundError, but named in the brick's call, such as library(dplyr), and
    # saying why, as the Python host names the environment for a module it doesn't hold
    not_found <- function(name, call) {
      stop(errorCondition(absence(name), package = name, lib.loc = NULL, class = "packageNotFoundError", call = call))
    }
    # Bricks load the environment's packages and can't install others, as micropip is never in
    # Python's environment
    no_install <- function(call) {
      stop(simpleError(sprintf(
        "R bricks can't install packages: they load the packages of dagboard.ai's environment, R's base packages and %s",
        paste(sort(names(urls)), collapse = ", ")
      ), call = call))
    }
    INSTALLS <- c("utils::install.packages", "webr::install")
    shims <- new.env(parent = emptyenv())
    shims$library <- function(package, ..., character.only = FALSE) {
      name <- if (character.only) package else as.character(substitute(package))
      if (absent(name)) not_found(name, sys.call())
      ensure(name)
      real_library(name, ..., character.only = TRUE)
    }
    shims$require <- function(package, ..., character.only = FALSE) {
      name <- if (character.only) package else as.character(substitute(package))
      if (absent(name)) {
        warning(simpleWarning(absence(name), call = sys.call()))
        return(invisible(FALSE))
      }
      ensure(name)
      real_require(name, ..., character.only = TRUE)
    }
    shims$install.packages <- function(...) no_install(sys.call())
    shims$requireNamespace <- function(package, ...) {
      ensure(package)
      real_require_namespace(package, ...)
    }
    # The calls that look a package up without library(): data(), utils', and base's others
    shims$data <- function(..., package = NULL) {
      for (name in package) ensure(name)
      real_data(..., package = package)
    }
    shims$loadNamespace <- function(package, ...) {
      if (is.character(package)) ensure(package)
      real_load_namespace(package, ...)
    }
    shims$attachNamespace <- function(ns, ...) {
      if (is.character(ns)) ensure(ns)
      real_attach_namespace(ns, ...)
    }
    shims$system.file <- function(..., package = "base", lib.loc = NULL, mustWork = FALSE) {
      if (is.character(package)) ensure(package)
      real_system_file(..., package = package, lib.loc = lib.loc, mustWork = mustWork)
    }
    shims[["::"]] <- function(pkg, name) {
      package <- as.character(substitute(pkg))
      name <- as.character(substitute(name))
      if (paste0(package, "::", name) %in% INSTALLS) {
        # the function, which refuses when the brick calls it
        return(function(...) no_install(sys.call()))
      }
      if (absent(package)) not_found(package, sys.call())
      ensure(package)
      real_exported(package, name)
    }
    shims[[":::"]] <- function(pkg, name) {
      package <- as.character(substitute(pkg))
      if (absent(package)) not_found(package, sys.call())
      ensure(package)
      get(as.character(substitute(name)), envir = real_namespace(package), inherits = FALSE)
    }
    # What the host's tests mount with, and read what's mounted from
    shims$.mq_packages <- list(ensure = ensure, mounted = function() mounted, names = names(urls), use = use)
    attach(shims, name = ${rString(SHIM_NAME)}, warn.conflicts = FALSE)
  })
  ""
}`;
}
