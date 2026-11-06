# The checker bricks' shared code for the R bridge, as checker.py is the Python bridges'.
# The runner sends this file with one of two handle() functions after it, whose roxygen tags
# declare the data type a vector declares (r-checker.ts):
#
#   #' @param x <type>
#   #' @return character
#   handle <- function(x) describe(x, "<kind>", "<scalar type>")   what a brick declaring <type> receives
#
#   #' @param d character
#   #' @return <type>
#   handle <- function(d) build(d)                                 a brick returning <type>
#
# describe() writes a value in the language-neutral description that README.md defines, as JSON,
# and build() makes the value a description describes. R holds several kinds of value the same
# way, such as a list and a series with a range index, both a vector, so describe() takes the
# declared kind, and the scalar type it declares, which tells an int held as a double from a float
# and a datetime from a timestamp. A brick sees base R, and the bridge's bit64 and nanotime, which
# hold int64s outside R's integers and times with nanoseconds, so this file reads and writes
# JSON itself.

# Describing

describe <- function(x, kind, type = "") {
  switch(kind,
    scalar = .scalar(x, type),
    list = .with_kind("list", .elements(x, type)),
    ndarray = .ndarray(x, type),
    series = .series(x, type),
    dataframe = .dataframe(x),
    map = , orderedmap = , pairs = .map(x, kind, type),
    multimap = .multimap(x, type),
    stop("no description of a ", kind)
  )
}

.object <- function(...) {
  fields <- list(...)
  fields <- fields[!vapply(fields, is.null, TRUE)]
  paste0("{", paste0(.string(names(fields)), ":", unlist(fields), collapse = ","), "}")
}

.array <- function(items) paste0("[", paste(items, collapse = ","), "]")

.string <- function(s) {
  out <- vapply(enc2utf8(as.character(s)), function(one) {
    if (is.na(one)) {
      return("null")
    }
    one <- gsub("\\", "\\\\", one, fixed = TRUE)
    one <- gsub("\"", "\\\"", one, fixed = TRUE)
    one <- gsub("\n", "\\n", one, fixed = TRUE)
    one <- gsub("\r", "\\r", one, fixed = TRUE)
    one <- gsub("\t", "\\t", one, fixed = TRUE)
    chars <- utf8ToInt(one)
    if (any(chars < 32)) {
      one <- paste(vapply(chars, function(c) if (c < 32) sprintf("\\u%04x", c) else intToUtf8(c), ""), collapse = "")
    }
    paste0("\"", one, "\"")
  }, "", USE.NAMES = FALSE)
  out
}

.with_kind <- function(kind, body) sub("^\\{", paste0("{\"kind\":", .string(kind), ","), body)

# The element type of a vector, as a description names it
.dtype <- function(x, type = "") {
  # an empty vector has its type, except logical() and list(), which are R's empties of none
  if (length(x) == 0 && (is.null(x) || (is.logical(x) && !inherits(x, "integer64")) || (is.list(x) && !is.data.frame(x)))) {
    return("object")
  }
  if (inherits(x, "Date")) {
    return("date")
  }
  if (inherits(x, "POSIXt")) {
    return(if (identical(type, "DATETIME")) "datetime" else "timestamp")
  }
  if (inherits(x, "nanotime")) {
    return("timestamp")
  }
  if (inherits(x, "integer64")) {
    return("int")
  }
  if (is.factor(x) || is.character(x)) {
    return("string")
  }
  if (is.logical(x)) {
    return("bool")
  }
  if (is.integer(x)) {
    return("int")
  }
  if (is.double(x)) {
    return(if (identical(type, "INT")) "int" else "float")
  }
  if (is.raw(x)) {
    return("bytes")
  }
  if (is.list(x) && all(vapply(x, function(e) is.raw(e) || is.null(e), TRUE))) {
    return("bytes")
  }
  "object"
}

.time <- function(t) {
  s <- as.double(t)
  whole <- floor(s)
  micros <- round((s - whole) * 1e6)
  carry <- micros >= 1e6
  whole[carry] <- whole[carry] + 1
  micros[carry] <- 0
  base <- format(.POSIXct(whole, tz = "UTC"), "%Y-%m-%dT%H:%M:%S", tz = "UTC")
  fraction <- ifelse(micros > 0, sub("0+$", "", sprintf(".%06d", as.integer(micros))), "")
  ifelse(is.na(s), "null", paste0("\"", base, fraction, "Z\""))
}

# A nanotime's times, to the nanosecond
.nanotime <- function(t) {
  ns <- bit64::as.integer64(t)
  billion <- bit64::as.integer64(1000000000L)
  whole <- ns %/% billion
  nanos <- as.double(ns - whole * billion)
  base <- format(.POSIXct(as.double(whole), tz = "UTC"), "%Y-%m-%dT%H:%M:%S", tz = "UTC")
  fraction <- ifelse(nanos > 0, sub("0+$", "", sprintf(".%09.0f", nanos)), "")
  ifelse(is.na(ns), "null", paste0("\"", base, fraction, "Z\""))
}

.float <- function(x) {
  x <- as.double(x)
  out <- sprintf("%.17g", x)
  out[is.nan(x)] <- "\"NaN\""
  out[!is.nan(x) & is.na(x)] <- "null"
  out[x %in% Inf] <- "\"Infinity\""
  out[x %in% -Inf] <- "\"-Infinity\""
  out[!is.na(x) & x == 0 & 1 / x < 0] <- "\"-0\""
  out
}

.base64_chars <- c(LETTERS, letters, 0:9, "+", "/")

.base64 <- function(bytes) {
  bytes <- as.integer(bytes)
  n <- length(bytes)
  if (n == 0) {
    return("")
  }
  padded <- c(bytes, rep(0L, (3 - n %% 3) %% 3))
  groups <- matrix(padded, nrow = 3)
  numbers <- groups[1, ] * 65536 + groups[2, ] * 256 + groups[3, ]
  chars <- rbind(numbers %/% 262144, (numbers %/% 4096) %% 64, (numbers %/% 64) %% 64, numbers %% 64)
  out <- .base64_chars[as.vector(chars) + 1]
  pad <- (3 - n %% 3) %% 3
  if (pad > 0) out[(length(out) - pad + 1):length(out)] <- "="
  paste(out, collapse = "")
}

.bytes <- function(b) {
  if (is.null(b)) "null" else .object(typeRef = .string(attr(b, "type_ref") %||% ""), value = .string(.base64(b)))
}

# Each element of x, as JSON, by its dtype
.values <- function(x, dtype) {
  if (length(x) == 0) {
    return(character())
  }
  switch(dtype,
    float = .float(x),
    int = ifelse(is.na(x), "null", paste0("\"", if (inherits(x, "integer64")) as.character(x) else sprintf("%.0f", as.double(x)), "\"")),
    string = .string(as.character(x)),
    bool = ifelse(is.na(x), "null", ifelse(x, "true", "false")),
    timestamp = , datetime = if (inherits(x, "nanotime")) .nanotime(x) else .time(x),
    date = ifelse(is.na(x), "null", paste0("\"", format(x, "%Y-%m-%d"), "\"")),
    bytes = vapply(x, .bytes, ""),
    object = vapply(x, function(e) .scalar(e, ""), "")
  )
}

.elements <- function(x, type = "") {
  dtype <- .dtype(x, type)
  # integer64 and nanotime keep their class, and need nothing else to be read
  if (!inherits(x, "integer64")) attributes(x) <- attributes(x)[intersect(names(attributes(x)), c("class", "tzone", "levels"))]
  .object(dtype = .string(dtype), values = .array(.values(x, dtype)))
}

.scalar <- function(x, type) {
  if (is.null(x)) {
    return(.object(kind = .string("none")))
  }
  if (is.raw(x)) {
    return(.with_kind("bytes", .bytes(x)))
  }
  if (length(x) != 1) {
    stop("a scalar has one value, not ", length(x))
  }
  if (is.na(x) && !is.nan(x)) {
    return(.object(kind = .string("none")))
  }
  dtype <- .dtype(x, type)
  .object(kind = .string(dtype), value = .values(x, dtype))
}

.ndarray <- function(x, type) {
  shape <- dim(x) %||% length(x)
  flat <- if (length(shape) > 1) as.vector(aperm(x)) else as.vector(x)
  .with_kind("ndarray", sub("^\\{", paste0("{\"shape\":", .array(shape), ","), .elements(flat, type)))
}

# An index level's description: a column of a data.frame, unnamed when its name is the one
# decode.R gives an unnamed level, as pandas' reset_index() does
.level <- function(values, name, i, n) {
  unnamed <- name == (if (n == 1) "index" else paste0("level_", i - 1))
  body <- .elements(values)
  if (unnamed) body else sub("^\\{", paste0("{\"name\":", .string(name), ","), body)
}

.levels <- function(df, index) {
  .array(vapply(seq_along(index), function(i) .level(df[[index[[i]]]], index[[i]], i, length(index)), ""))
}

.series <- function(x, type) {
  if (is.data.frame(x)) {
    index <- attr(x, "index") %||% names(x)[-ncol(x)]
    values <- x[[setdiff(names(x), index)]]
    levels <- .levels(x, index)
  } else if (!is.null(names(x))) {
    values <- unname(x)
    levels <- .array(.elements(names(x)))
  } else {
    values <- x
    levels <- .array(.object(range = length(x)))
  }
  .with_kind("series", sub("^\\{", paste0("{\"index\":", levels, ","), .elements(values, type)))
}

.dataframe <- function(x) {
  index <- intersect(attr(x, "index") %||% character(), names(x))
  # by position, since a column name can repeat
  positions <- which(!(names(x) %in% index))
  columns <- names(x)[positions]
  rows <- if (length(index) > 0) {
    .levels(x, index)
  } else if (.row_names_info(x) > 0) {
    .array(.elements(rownames(x)))
  } else {
    .array(.object(range = nrow(x)))
  }
  levels <- attr(x, "columns")
  cols <- if (length(columns) == 0) {
    .object(range = 0)
  } else if (is.list(levels) && length(levels) > 0 && all(lengths(levels) == length(columns))) {
    # a column index of several levels, which decode.R keeps in the "columns" attribute
    names <- names(levels) %||% rep("", length(levels))
    vapply(seq_along(levels), function(i) .level(levels[[i]], names[[i]], i, length(levels)), "")
  } else {
    .elements(columns)
  }
  .object(
    kind = .string("dataframe"),
    index = rows,
    columns = .array(cols),
    arrays = .array(vapply(positions, function(i) .elements(x[[i]]), "", USE.NAMES = FALSE))
  )
}

.common_dtype <- function(elements, type) {
  dtypes <- unique(vapply(elements, function(e) .dtype(e, type), ""))
  dtypes <- setdiff(dtypes, "object")
  if (length(dtypes) == 1) dtypes else "object"
}

.map <- function(x, kind, type) {
  elements <- unname(as.list(x))
  dtype <- .common_dtype(elements, type)
  items <- vapply(seq_along(elements), function(i) {
    .array(c(.string(names(x)[[i]]), .values(elements[[i]], dtype)))
  }, "")
  .object(kind = .string(kind), dtype = .string(dtype), items = .array(items))
}

.multimap <- function(x, type) {
  elements <- unname(as.list(x))
  dtype <- .common_dtype(elements, type)
  items <- vapply(seq_along(elements), function(i) {
    .array(c(.string(names(x)[[i]]), .array(.values(elements[[i]], dtype))))
  }, "")
  .object(kind = .string("multimap"), dtype = .string(dtype), items = .array(items))
}

# Reading JSON: objects are named lists, arrays unnamed ones, null NULL

.json_parse <- function(text) {
  pattern <- "\"(?:[^\"\\\\]|\\\\.)*\"|-?[0-9][0-9.eE+-]*|true|false|null|[][{}:,]"
  tokens <- regmatches(text, gregexpr(pattern, text, perl = TRUE))[[1]]
  pos <- 1L
  take <- function() {
    token <- tokens[[pos]]
    pos <<- pos + 1L
    token
  }
  value <- function() {
    token <- take()
    if (token == "{") {
      out <- structure(list(), names = character())
      if (tokens[[pos]] == "}") {
        pos <<- pos + 1L
        return(out)
      }
      repeat {
        key <- .unstring(take())
        take()
        out[length(out) + 1] <- list(value())
        names(out)[length(out)] <- key
        if (take() == "}") break
      }
      return(out)
    }
    if (token == "[") {
      out <- list()
      if (tokens[[pos]] == "]") {
        pos <<- pos + 1L
        return(out)
      }
      repeat {
        out[length(out) + 1] <- list(value())
        if (take() == "]") break
      }
      return(out)
    }
    if (startsWith(token, "\"")) {
      return(.unstring(token))
    }
    switch(token, true = TRUE, false = FALSE, null = NULL, as.double(token))
  }
  value()
}

.unstring <- function(token) {
  s <- substr(token, 2, nchar(token) - 1)
  if (!grepl("\\", s, fixed = TRUE)) {
    return(s)
  }
  chars <- strsplit(s, "")[[1]]
  out <- integer()
  i <- 1
  while (i <= length(chars)) {
    c <- chars[[i]]
    if (c != "\\") {
      out <- c(out, utf8ToInt(c))
      i <- i + 1
      next
    }
    e <- chars[[i + 1]]
    if (e == "u") {
      code <- strtoi(paste(chars[(i + 2):(i + 5)], collapse = ""), 16L)
      # a surrogate pair is one character
      if (code >= 0xD800 && code < 0xDC00 && i + 7 <= length(chars) && chars[[i + 6]] == "\\" && chars[[i + 7]] == "u") {
        low <- strtoi(paste(chars[(i + 8):(i + 11)], collapse = ""), 16L)
        code <- 0x10000 + (code - 0xD800) * 1024 + (low - 0xDC00)
        i <- i + 6
      }
      out <- c(out, code)
      i <- i + 6
      next
    }
    out <- c(out, utf8ToInt(switch(e, b = "\b", f = "\f", n = "\n", r = "\r", t = "\t", e)))
    i <- i + 2
  }
  intToUtf8(out)
}

# Building

build <- function(text) .build(.json_parse(text))

.build <- function(d) {
  switch(d$kind,
    list = .vector(d$values, d$dtype),
    ndarray = {
      values <- .vector(d$values, d$dtype)
      shape <- as.integer(unlist(d$shape))
      if (length(shape) > 1) aperm(array(values, dim = rev(shape))) else array(values, dim = shape)
    },
    series = .build_series(d),
    dataframe = .build_dataframe(d),
    map = , orderedmap = , pairs = {
      out <- lapply(d$items, function(item) .vector(list(item[[2]]), d$dtype))
      out <- lapply(out, function(v) if (is.list(v) && length(v) == 1) v[[1]] else v)
      names(out) <- vapply(d$items, function(item) item[[1]], "")
      out
    },
    multimap = {
      out <- lapply(d$items, function(item) .vector(item[[2]], d$dtype))
      names(out) <- vapply(d$items, function(item) item[[1]], "")
      out
    },
    .build_scalar(d)
  )
}

.FLOATS <- c("NaN" = NaN, "Infinity" = Inf, "-Infinity" = -Inf, "-0" = -0)

# A time's whole seconds since 1970 and the nanoseconds past them
.parse_time <- function(s) {
  m <- regmatches(s, regexec("^(\\d{4}-\\d\\d-\\d\\dT\\d\\d:\\d\\d:\\d\\d)(\\.\\d+)?(Z|[+-]\\d\\d:\\d\\d)?$", s))[[1]]
  seconds <- as.double(as.POSIXct(m[[2]], format = "%Y-%m-%dT%H:%M:%S", tz = "UTC"))
  nanos <- if (m[[3]] == "") 0 else as.double(substr(paste0(substring(m[[3]], 2), "000000000"), 1, 9))
  zone <- m[[4]]
  if (zone != "" && zone != "Z") {
    sign <- if (startsWith(zone, "-")) -1 else 1
    seconds <- seconds - sign * (as.double(substr(zone, 2, 3)) * 3600 + as.double(substr(zone, 5, 6)) * 60)
  }
  c(seconds, nanos)
}

# Times as a POSIXct, or as a nanotime when one has nanoseconds a POSIXct can't hold, as decode.R
# gives them
.times <- function(values) {
  parts <- vapply(values, function(v) if (is.null(v)) c(NA_real_, 0) else .parse_time(v), c(0, 0))
  seconds <- parts[1, ]
  nanos <- parts[2, ]
  if (any(nanos %% 1000 != 0, na.rm = TRUE)) {
    billion <- bit64::as.integer64(1000000000L)
    return(nanotime::as.nanotime(bit64::as.integer64(seconds) * billion + bit64::as.integer64(nanos)))
  }
  .POSIXct(seconds + nanos / 1e9, tz = "UTC")
}

# int64s as R's integers when each fits one, as bit64's integer64 when each fits one, and as doubles
# otherwise, the nearest R has to an int outside int64. integer64's NA is int64's smallest, which
# isn't one.
.ints <- function(values) {
  text <- vapply(values, function(v) if (is.null(v)) NA_character_ else as.character(v), "")
  numbers <- as.double(text)
  if (all(is.na(numbers) | abs(numbers) <= .Machine$integer.max)) {
    return(as.integer(numbers))
  }
  wide <- suppressWarnings(bit64::as.integer64(text))
  if (any(is.na(wide) & !is.na(text))) numbers else wide
}

.unbase64 <- function(s) {
  chars <- strsplit(gsub("=", "", s, fixed = TRUE), "")[[1]]
  if (length(chars) == 0) {
    return(raw())
  }
  sextets <- match(chars, .base64_chars) - 1
  bits <- as.vector(vapply(sextets, function(v) as.integer(intToBits(v))[6:1], integer(6)))
  bits <- bits[seq_len(length(bits) %/% 8 * 8)]
  bytes <- matrix(bits, nrow = 8)
  as.raw(colSums(bytes * c(128, 64, 32, 16, 8, 4, 2, 1)))
}

.raw <- function(e) structure(.unbase64(e$value), type_ref = e$typeRef)

# The values of a description's container as an R vector of their dtype, NA for a missing one
.vector <- function(values, dtype) {
  missing <- vapply(values, is.null, TRUE)
  fill <- function(f, na) vapply(values, function(v) if (is.null(v)) na else f(v), na)
  switch(dtype,
    float = fill(function(v) if (is.character(v)) .FLOATS[[v]] else as.double(v), NA_real_),
    int = .ints(values),
    string = fill(as.character, NA_character_),
    bool = fill(as.logical, NA),
    timestamp = , datetime = .times(values),
    date = as.Date(fill(as.character, NA_character_)),
    bytes = lapply(values, function(v) if (is.null(v)) NULL else .raw(v)),
    object = lapply(values, .build_scalar),
    stop("no dtype ", dtype)
  )
}

.build_scalar <- function(d) {
  switch(d$kind,
    none = NULL,
    bytes = .raw(d),
    .vector(list(d$value), d$kind)
  )
}

# An index's levels as columns, named as decode.R names them
.level_columns <- function(levels) {
  n <- length(levels)
  columns <- lapply(levels, function(level) .vector(level$values, level$dtype))
  names(columns) <- vapply(seq_len(n), function(i) levels[[i]]$name %||% (if (n == 1) "index" else paste0("level_", i - 1)), "")
  columns
}

.build_series <- function(d) {
  values <- .vector(d$values, d$dtype)
  levels <- d$index
  if (length(levels) == 1 && !is.null(levels[[1]]$range)) {
    return(values)
  }
  if (length(levels) == 1 && is.null(levels[[1]]$name) && levels[[1]]$dtype == "string") {
    names(values) <- .vector(levels[[1]]$values, "string")
    return(values)
  }
  columns <- .level_columns(levels)
  index <- names(columns)
  columns$value <- values
  df <- as.data.frame(columns, stringsAsFactors = FALSE, optional = TRUE)
  attr(df, "index") <- index
  df
}

.build_dataframe <- function(d) {
  arrays <- lapply(d$arrays, function(a) {
    v <- .vector(a$values, a$dtype)
    if (is.list(v)) I(v) else v
  })
  labels <- lapply(d$columns, function(level) if (is.null(level$range)) as.character(.vector(level$values, level$dtype)) else as.character(seq_len(level$range) - 1))
  names(arrays) <- if (length(labels) == 0) character() else do.call(paste, c(labels, sep = "."))
  # a column index of several levels goes in the "columns" attribute, as decode.R puts it
  column_levels <- if (length(d$columns) > 1) .level_columns(d$columns)
  index <- character()
  if (!(length(d$index) == 1 && !is.null(d$index[[1]]$range))) {
    rows <- .level_columns(d$index)
    index <- names(rows)
    arrays <- c(rows, arrays)
  }
  df <- as.data.frame(arrays, stringsAsFactors = FALSE, optional = TRUE)
  if (length(index) > 0) attr(df, "index") <- index
  if (!is.null(column_levels)) attr(df, "columns") <- column_levels
  df
}
