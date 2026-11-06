# Describing a brick: an R function, handle() by default, whose inputs and outputs come from the
# roxygen tags above it (README.md), as bridge-core's meta.py reads a Python brick's annotations.
# A type here is a type_system.DataType, as an R list shaped as its protojson: list(scalar =
# "FLOAT"), list(series = list(values = "FLOAT", container = "LIST")), and so on. NULL is unknown.

# The scalar types by the names a tag gives them: R's classes, and the type system's names
SCALAR_TYPES <- c(
  numeric = "FLOAT", double = "FLOAT", float = "FLOAT",
  integer = "INT", int = "INT",
  character = "STRING", string = "STRING", str = "STRING",
  url = "URL", markdown = "MARKDOWN", html = "HTML",
  logical = "BOOL", bool = "BOOL",
  POSIXct = "TIMESTAMP", timestamp = "TIMESTAMP",
  datetime = "DATETIME", datetime64 = "DATETIME64", epoch = "EPOCH", iso8601 = "ISO8601",
  Date = "DATE", date = "DATE",
  raw = "BYTES", bytes = "BYTES"
)

# The containers by name, with the type system's message and container
CONTAINERS <- list(
  vector = c("series", "LIST"), array = c("series", "NDARRAY"), matrix = c("series", "NDARRAY"),
  series = c("series", "SERIES"), timeseries = c("series", "TIMESERIES"),
  data.frame = c("dataframe", ""),
  list = c("multimap", "MAP"), map = c("multimap", "MAP"), orderedmap = c("multimap", "ORDEREDMAP"),
  multimap = c("multimap", "MULTIMAP"), pairs = c("multimap", "ORDEREDMULTIMAP")
)

# A timeseries' index, as meta.py declares one: a time and two strings
TIMESERIES_INDEX <- c("TIMESTAMP", "STRING", "STRING")

type_error <- function(text, why) {
  stop(sprintf("the type %s %s", text, why), call. = FALSE)
}

# The scalar type a symbol names, or NULL
scalar_type <- function(e) {
  if (!is.name(e)) {
    return(NULL)
  }
  name <- as.character(e)
  if (name %in% names(SCALAR_TYPES)) SCALAR_TYPES[[name]] else NULL
}

# Scalar types: one, or several in c(...)
scalar_types <- function(e, text) {
  if (is.call(e) && identical(e[[1]], as.name("c"))) {
    return(vapply(as.list(e)[-1], function(x) scalar_types(x, text), ""))
  }
  st <- scalar_type(e)
  if (is.null(st)) {
    type_error(text, sprintf("names %s, which isn't a scalar type", deparse1(e)))
  }
  st
}

# The DataType a tag's type text declares. Throws for text that isn't a type.
parse_type <- function(text) {
  e <- tryCatch(str2lang(text), error = function(err) type_error(text, "doesn't parse"))
  st <- scalar_type(e)
  if (!is.null(st)) {
    return(list(scalar = st))
  }
  name <- if (is.name(e)) as.character(e) else if (is.call(e) && is.name(e[[1]])) as.character(e[[1]]) else ""
  container <- CONTAINERS[[name]]
  if (is.null(container)) {
    type_error(text, "isn't a type")
  }
  args <- if (is.call(e)) as.list(e)[-1] else list()
  arg_names <- names(args) %||% rep("", length(args))
  values <- args[arg_names == ""]
  named <- args[arg_names != ""]
  allowed <- switch(container[[1]], series = if (container[[2]] == "SERIES") "index" else character(), dataframe = c("index", "columns"), character())
  unknown <- setdiff(names(named), allowed)
  if (length(unknown) > 0) {
    type_error(text, sprintf("takes no %s", paste(unknown, collapse = ", ")))
  }
  if (container[[1]] == "series") {
    if (length(values) > 1) {
      type_error(text, "takes one type of values")
    }
    series <- list()
    if (length(values) == 1) series$values <- scalar_types(values[[1]], text)
    if (!is.null(named$index)) series$index <- as.list(scalar_types(named$index, text))
    if (container[[2]] == "TIMESERIES") series$index <- as.list(TIMESERIES_INDEX)
    series$container <- container[[2]]
    return(list(series = series))
  }
  if (container[[1]] == "dataframe") {
    df <- list()
    if (!is.null(named$index)) df$rowsIndex <- as.list(scalar_types(named$index, text))
    if (!is.null(named$columns)) df$colsIndex <- as.list(scalar_types(named$columns, text))
    if (length(values) > 0) df$arrays <- as.list(vapply(values, function(v) scalar_types(v, text), ""))
    return(list(dataframe = df))
  }
  if (length(values) > 1) {
    type_error(text, "takes one type of values")
  }
  mm <- list()
  if (length(values) == 1) mm$values <- scalar_types(values[[1]], text)
  mm$container <- container[[2]]
  list(multimap = mm)
}

# The type a tag's words start with, and the rest: list(type, rest), or NULL when the first word
# isn't a type, as in roxygen's own @param name description. A type is a word, then any
# arguments in balanced parentheses: data.frame(numeric, index = POSIXct).
split_type <- function(text) {
  text <- trimws(text)
  word <- regmatches(text, regexpr("^[A-Za-z][A-Za-z0-9._]*", text))
  if (length(word) == 0) {
    return(NULL)
  }
  end <- nchar(word)
  if (substr(text, end + 1, end + 1) == "(") {
    chars <- strsplit(text, "")[[1]]
    depth <- 0
    for (i in (end + 1):length(chars)) {
      depth <- depth + (chars[[i]] == "(") - (chars[[i]] == ")")
      if (depth == 0) break
    }
    if (depth != 0) {
      return(NULL)
    }
    end <- i
  }
  type_text <- substr(text, 1, end)
  if (!(word %in% c(names(SCALAR_TYPES), names(CONTAINERS)))) {
    return(NULL)
  }
  list(text = type_text, rest = trimws(substr(text, end + 1, nchar(text))))
}

# A @return's type: list(name = type, ...) gives named outputs
parse_return <- function(text) {
  e <- tryCatch(str2lang(text), error = function(err) NULL)
  if (is.call(e) && identical(e[[1]], as.name("list")) && length(e) > 1 && !is.null(names(e)) && all(names(e)[-1] != "")) {
    outputs <- lapply(as.list(e)[-1], function(x) parse_type(deparse1(x)))
    return(outputs)
  }
  list(parse_type(text))
}

# The roxygen block above the line `first`, without its #' marks
roxygen_block <- function(lines, first) {
  i <- first - 1
  while (i >= 1 && grepl("^\\s*#'", lines[[i]])) i <- i - 1
  if (i == first - 1) {
    return(character())
  }
  sub("^\\s*#' ?", "", lines[(i + 1):(first - 1)])
}

# The tags whose text is the doc's, as roxygen's explicit title, description and details
DOC_TAGS <- c("title", "description", "details")

# The block's tags and its text: list(doc, params = list(name = list(type, text)), returns). The
# doc is the text before the first tag, then each @title, @description and @details, a paragraph
# each, with their lines' breaks kept.
read_roxygen <- function(block) {
  doc <- character()
  tags <- list()
  in_doc <- TRUE
  for (line in block) {
    m <- regmatches(line, regexec("^\\s*@([A-Za-z]+)\\s*(.*)$", line))[[1]]
    if (length(m) > 0 && m[[2]] %in% DOC_TAGS) {
      # a paragraph of its own, after any text before it
      if (length(doc) > 0 && doc[[length(doc)]] != "") doc <- c(doc, "")
      if (m[[3]] != "") doc <- c(doc, m[[3]])
      in_doc <- TRUE
    } else if (grepl("^\\s*@", line)) {
      tags[[length(tags) + 1]] <- line
      in_doc <- FALSE
    } else if (in_doc) {
      doc <- c(doc, line)
    } else {
      # a tag's text goes on over the lines that follow it
      tags[[length(tags)]] <- paste(tags[[length(tags)]], line)
    }
  }
  params <- list()
  returns <- NULL
  for (tag in tags) {
    m <- regmatches(tag, regexec("^\\s*@([A-Za-z]+)\\s*(.*)$", tag))[[1]]
    name <- m[[2]]
    rest <- m[[3]]
    if (name == "param") {
      who <- regmatches(rest, regexpr("^[^[:space:]]+", rest))
      if (length(who) == 0) next
      rest <- substr(rest, nchar(who) + 1, nchar(rest))
      split <- split_type(rest)
      type <- if (is.null(split)) NULL else tryCatch(parse_type(split$text), error = function(e) {
        stop(sprintf("@param %s: %s", who, conditionMessage(e)), call. = FALSE)
      })
      for (param in strsplit(who, ",", fixed = TRUE)[[1]]) {
        params[[param]] <- list(type = type)
      }
    } else if (name %in% c("return", "returns")) {
      split <- split_type(rest)
      if (!is.null(split)) {
        returns <- parse_return(split$text)
      }
    }
  }
  # the doc is the block's text, without its blank lines at either end
  text <- trimws(doc, which = "right")
  keep <- which(text != "")
  doc <- if (length(keep) == 0) "" else paste(text[min(keep):max(keep)], collapse = "\n")
  list(doc = doc, params = params, returns = returns)
}
