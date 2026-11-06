# Encoding: the wire_types.Value that a brick's result gives, by the type it declares, as
# bridge-core's encoder.py encodes for Python, written as protojson (json.R). R's own types decide
# where nothing is declared:
#   NULL is none, and a length-one vector a scalar, NA a missing one;
#   numeric, integer, character (and factor), logical, Date and POSIXct vectors are lists, a named
#   one a series indexed by its names, and an array or matrix an ndarray, with bit64's integer64 as
#   ints, nanotime as timestamps, and a difftime or other classed double as its plain numbers;
#   a data.frame is a table, its rows indexed by the columns its "index" attribute names, or by its
#   row names when it has its own, ints when they are, as after subset();
#   a named list is a map, a multimap where a name has several values;
#   raw is bytes, with its "type_ref" attribute, and a condition an error value.

encode_failure <- function(fmt, ...) {
  stop(structure(class = c("mq_encode_error", "error", "condition"), list(message = sprintf(fmt, ...), call = NULL)))
}

# The groups of scalar types that convert to each other, as encoder.py's COMPATIBLE_SCALARS
SCALAR_GROUPS <- c(
  FLOAT = 1, INT = 1, STRING = 2, URL = 2, BOOL = 3,
  TIMESTAMP = 4, DATETIME = 4, DATETIME64 = 4, DATE = 4, EPOCH = 4, ISO8601 = 4, BYTES = 5
)

STRING_TYPES <- c("STRING", "URL", "MARKDOWN", "HTML")

is_time_type <- function(st) st %in% c("TIMESTAMP", "DATETIME", "DATETIME64", "DATE", "EPOCH", "ISO8601")

is_missing_element <- function(e) is.null(e) || (is.atomic(e) && !is.raw(e) && length(e) == 1 && is.na(e))

# The scalar type of an R vector's elements, or NULL when it has none, such as an empty list
vector_type <- function(x) {
  if (is.factor(x) || is.character(x)) return("STRING")
  if (inherits(x, "Date")) return("DATE")
  if (inherits(x, "POSIXt") || inherits(x, "nanotime")) return("TIMESTAMP")
  if (inherits(x, "integer64")) return("INT")
  if (is.raw(x)) return("BYTES")
  if (is.logical(x)) return(if (length(x) > 0 && all(is.na(x))) NULL else "BOOL")
  if (is.integer(x)) return("INT")
  if (is.double(x)) return("FLOAT")
  if (is.list(x)) {
    present <- x[!vapply(x, is_missing_element, TRUE)]
    types <- unique(unlist(lapply(present, function(e) {
      if (!is.atomic(e) || (length(e) != 1 && !is.raw(e))) {
        encode_failure("a list's elements must be scalars, not a %s of length %d", class(e)[[1]], length(e))
      }
      vector_type(e)
    })))
    if (length(types) > 1) encode_failure("a list mixes %s", paste(tolower(types), collapse = " and "))
    return(if (length(types) == 1) types else NULL)
  }
  encode_failure("can't encode a %s", class(x)[[1]])
}

# A list of scalars as one vector, NA where an element is missing
combine <- function(elements) {
  elements <- lapply(elements, function(e) if (is.factor(e)) as.character(e) else e)
  missing <- vapply(elements, is_missing_element, TRUE)
  if (all(missing)) {
    return(rep(NA, length(elements)))
  }
  out <- elements[!missing][[1]][rep(NA_integer_, length(elements))]
  for (i in which(!missing)) out[i] <- elements[[i]]
  out
}

# x as a vector of the declared scalar type st, when its own type converts to it: a list of raws
# for bytes, and an atomic vector otherwise
as_scalar_type <- function(x, st) {
  have <- vector_type(x)
  if (identical(have, "BYTES") || identical(st, "BYTES")) {
    if (!is.null(have) && have != "BYTES") encode_failure("type %s instead of expected type BYTES", have)
    return(if (is.raw(x)) list(x) else x)
  }
  if (is.list(x)) x <- combine(x)
  if (is.factor(x)) x <- as.character(x)
  if (is.null(have) || is.null(st)) {
    return(x)
  }
  group <- SCALAR_GROUPS[st]
  if (!is.na(group) && !is.na(SCALAR_GROUPS[have]) && group != SCALAR_GROUPS[[have]]) {
    encode_failure("type %s instead of expected type %s", have, st)
  }
  if (st == "INT" && is.double(x) && !inherits(x, "integer64")) {
    bad <- !is.na(x) & (!is.finite(x) | x != floor(x))
    if (any(bad)) encode_failure("type FLOAT instead of expected type INT: %s isn't whole", format(x[bad][[1]]))
  }
  if (st == "FLOAT" && (is.integer(x) || inherits(x, "integer64"))) x <- as.double(x)
  x
}

# A column's elements as a wire_types.Array's parts: the oneof's field, each item's protojson, and
# which items are missing. NULL when there's nothing to encode, a vector with no type, such as an
# empty list; an empty vector of a type has its field with no items, as encoder.py sends it.
array_parts <- function(x, st = NULL) {
  st <- st %||% vector_type(x)
  x <- as_scalar_type(x, st)
  if (is.null(st)) {
    return(NULL)
  }
  if (length(x) == 0) {
    field <- if (st == "FLOAT") "floats" else if (st == "INT") "ints" else if (st %in% STRING_TYPES) "strings" else if (st == "BOOL") "bools" else if (is_time_type(st)) "timestamps" else "bytes"
    return(list(field = field, items = character(), missing = logical()))
  }
  missing <- if (is.list(x)) vapply(x, is_missing_element, TRUE) else is.na(x) & !(is.double(x) & is.nan(x))
  if (st == "FLOAT") {
    # a classed double, such as a difftime or an I() vector, goes as its plain numbers, in its units
    x <- as.double(unclass(x))
    x[missing] <- NaN
    list(field = if (fits_float32(x)) "floats" else "doubles", items = json_double(x), missing = missing)
  } else if (st == "INT") {
    list(field = "ints", items = encode_ints(x, missing), missing = missing)
  } else if (st %in% STRING_TYPES) {
    x[missing] <- ""
    list(field = "strings", items = json_string(x), missing = missing)
  } else if (st == "BOOL") {
    x[missing] <- FALSE
    list(field = "bools", items = json_bool(x), missing = missing)
  } else if (is_time_type(st)) {
    time <- time_parts(x)
    time$seconds[missing] <- 0
    if (!is.null(time$nanos)) time$nanos[missing] <- 0
    list(field = "timestamps", items = json_timestamp(time$seconds, time$nanos), missing = missing)
  } else if (st == "BYTES") {
    list(field = "bytes", items = vapply(seq_along(x), function(i) if (missing[[i]]) "{}" else encode_bytes(x[[i]]), ""), missing = missing)
  } else {
    encode_failure("can't encode a %s as %s", class(x)[[1]], st)
  }
}

# An object with a field whose name is in a variable
json_field <- function(name, value) paste0("{", json_string(name), ":", value, "}")

# A wire_types.Array, with its null mask. Elements that are all missing, with no type of their own,
# such as NA or a list of NULLs, are strings, every one masked, as encoder.py sends them.
encode_array <- function(x, st = NULL) {
  if (is.null(st) && length(x) > 0 && is.null(vector_type(x))) st <- "STRING"
  parts <- array_parts(x, st)
  if (is.null(parts)) {
    return("{}")
  }
  values <- json_field(parts$field, json_object(items = json_array(parts$items)))
  if (!any(parts$missing)) {
    return(values)
  }
  masked <- paste0("\"", which(parts$missing) - 1, "\":\"NULL\"")
  paste0(substr(values, 1, nchar(values) - 1), ",\"masked\":{", paste(masked, collapse = ","), "}}")
}

# Whether every finite double has a float32 equal, so that floats hold them, as encode_floats
# chooses in encoder.py
fits_float32 <- function(x) {
  finite <- x[is.finite(x)]
  if (length(finite) == 0) {
    return(TRUE)
  }
  rounded <- readBin(writeBin(finite, raw(), size = 4), "double", size = 4, n = length(finite))
  all(rounded == finite)
}

# int64s: R's integers, bit64's integer64, and whole doubles, which hold an int64 exactly up to
# 2^53
encode_ints <- function(x, missing) {
  if (is.double(x) && !inherits(x, "integer64")) {
    outside <- !missing & (x >= 2^63 | x < -2^63)
    if (any(outside)) encode_failure("%s is outside an int64", sprintf("%.0f", x[outside][[1]]))
  }
  x[missing] <- 0L
  json_int64(x)
}

# A time as json_timestamp() takes it: its seconds since 1970, and for a nanotime its whole seconds
# and the nanoseconds past them, which a double can't hold
time_parts <- function(x) {
  if (!inherits(x, "nanotime")) {
    return(list(seconds = time_seconds(x), nanos = NULL))
  }
  ns <- bit64::as.integer64(x)
  billion <- bit64::as.integer64(1000000000L)
  seconds <- ns %/% billion
  list(seconds = as.double(seconds), nanos = as.double(ns - seconds * billion))
}

# A time's seconds since 1970, as a double
time_seconds <- function(x) {
  if (inherits(x, "Date")) {
    return(as.double(unclass(x)) * 86400)
  }
  if (inherits(x, "POSIXlt")) {
    x <- as.POSIXct(x)
  }
  if (inherits(x, "POSIXct")) {
    return(as.double(unclass(x)))
  }
  if (inherits(x, "nanotime")) {
    return(as.double(bit64::as.integer64(x)) / 1e9)
  }
  encode_failure("a %s isn't a time", class(x)[[1]])
}

encode_bytes <- function(b) {
  json_object(typeRef = json_string(attr(b, "type_ref") %||% ""), value = json_base64(b))
}

# A wire_types.Scalar, or none for a missing one
encode_scalar <- function(x, st = NULL) {
  if (is.list(x) && !is.raw(x) && length(x) == 1) x <- x[[1]]
  if (length(x) != 1 && !is.raw(x)) encode_failure("a scalar must have one element, not %d", length(x))
  st <- st %||% vector_type(x)
  x <- as_scalar_type(x, st)
  if (is.null(st) || (!is.list(x) && is.na(x) && !is.nan(x))) {
    return(json_object(none = "{}"))
  }
  field <- if (st == "FLOAT") {
    json_object(float = json_double(x))
  } else if (st == "INT") {
    json_object(int = encode_ints(x, FALSE))
  } else if (st %in% STRING_TYPES) {
    json_object(string = json_string(x))
  } else if (st == "BOOL") {
    json_object(bool = json_bool(x))
  } else if (is_time_type(st)) {
    time <- time_parts(x)
    json_object(timestamp = json_timestamp(time$seconds, time$nanos))
  } else {
    json_object(bytes = encode_bytes(x[[1]]))
  }
  json_object(scalar = field)
}

# A dimension of an index: a range, or a level's values
encode_range <- function(n) if (n == 0) "{}" else json_object(size = as.character(n))

encode_level <- function(values, name = NULL, st = NULL) {
  json_object(
    name = if (!is.null(name) && name != "") json_string(name),
    values = encode_array(values, st),
    size = if (length(values) > 0) as.character(length(values))
  )
}

# An index level's name on the wire, from its column's name: none for the name decode.R gives an
# unnamed level, as pandas' reset_index() names it: index alone, and level_<i> among several
level_name <- function(name, i, n) {
  if (name == (if (n == 1) "index" else paste0("level_", i - 1))) NULL else name
}

encode_index <- function(dimensions) json_object(dimensions = json_array(dimensions))

# A vector, an array's elements in C order. A 1-d array, such as table() or tapply() gives, keeps
# its dimnames as its names.
flatten <- function(x) {
  if (length(dim(x)) > 1) {
    flat <- aperm(x)
    attributes(flat) <- NULL
    return(structure(flat, class = oldClass(x), tzone = attr(x, "tzone")))
  }
  if (!is.null(dim(x))) {
    labels <- dimnames(x)[[1]]
    dim(x) <- NULL
    names(x) <- labels
  }
  x
}

# The name of a 1-d array's dimnames, as table(g = ...) gives it, or NULL
dimnames_name <- function(x) {
  if (length(dim(x)) == 1 && !is.null(names(dimnames(x)))) names(dimnames(x))[[1]]
}

# A series: a vector, indexed by its names, or a data.frame, indexed by the columns its "index"
# attribute names, or by all but its last, which holds the values
encode_series <- function(x, st) {
  container <- st$container %||% "SERIES"
  if (is.data.frame(x) && container %in% c("LIST", "NDARRAY")) {
    encode_failure("a %s must be a vector, not a data.frame", tolower(container))
  }
  if (is.list(x) && !is.data.frame(x) && !is.null(names(x))) {
    encode_failure("a %s must be a vector or an unnamed list, not a named list", tolower(container))
  }
  if (container == "LIST") {
    return(json_object(series = json_object(values = encode_array(unname(flatten(x)), st$values))))
  }
  if (container == "NDARRAY") {
    sizes <- dim(x) %||% length(x)
    dims <- vapply(sizes, function(n) json_object(size = as.character(n)), "")
    return(json_object(series = json_object(index = encode_index(dims), values = encode_array(unname(flatten(x)), st$values))))
  }
  index_types <- st$index %||% list()
  if (!is.data.frame(x)) {
    label <- dimnames_name(x)
    x <- flatten(x)
    dim <- if (is.null(names(x))) encode_range(length(x)) else encode_level(names(x), label, index_types[1][[1]])
    return(json_object(series = json_object(index = encode_index(dim), values = encode_array(unname(x), st$values))))
  }
  index <- attr(x, "index") %||% names(x)[-ncol(x)]
  # by position, since the values' column may have an index level's name, as value_counts() gives it
  value_column <- setdiff(seq_along(x), index_positions(x, index))
  if (length(value_column) != 1 || length(index) == 0 || !all(index %in% names(x))) {
    encode_failure("a series as a data.frame has its index, then one column of values")
  }
  values <- x[[value_column]]
  if (length(index) == 1) {
    levels <- list(x[[index]])
  } else {
    # its values over every combination of the levels' values, as align_series_index does in
    # encoder.py
    levels <- lapply(index, function(name) unique(x[[name]]))
    keys <- do.call(paste, c(lapply(index, function(name) as.character(x[[name]])), sep = "\r"))
    product <- level_product(levels, seq_along(levels))
    values <- values[match(do.call(paste, c(lapply(product, as.character), sep = "\r")), keys)]
    if (is.double(values) && !inherits(values, "integer64")) values[is.na(values)] <- NaN
  }
  dims <- unlist(Map(function(level, name, i) encode_level(level, level_name(name, i, length(index)), index_types[i][[1]]), levels, index, seq_along(index)))
  json_object(series = json_object(index = encode_index(dims), values = encode_array(values, st$values)))
}

# A data.frame: its columns, after the columns its "index" attribute names, which index its rows,
# or after its own row names. Its columns' index is their names, or the levels its "columns"
# attribute holds, as decode.R gives them, each level's distinct values once, as encoder.py
# encodes a MultiIndex.
encode_dataframe <- function(x, dt) {
  if (!is.data.frame(x)) encode_failure("a table must be a data.frame, not a %s", class(x)[[1]])
  index <- intersect(attr(x, "index") %||% character(), names(x))
  # by position, since a column name can repeat, and a column can have an index level's name, as
  # set_index(drop = False) gives it
  positions <- setdiff(seq_along(x), index_positions(x, index))
  columns <- names(x)[positions]
  row_types <- dt$rowsIndex %||% list()
  if (length(index) > 1) x <- align_rows(x, index)
  if (length(index) > 0) {
    levels <- if (length(index) == 1) list(x[[index]]) else lapply(index, function(name) unique(x[[name]]))
    rows <- unlist(Map(function(level, name, i) encode_level(level, level_name(name, i, length(index)), row_types[i][[1]]), levels, index, seq_along(index)))
  } else if (.row_names_info(x) > 0) {
    # integers, as R keeps them after subset(), na.omit() or x[order(...), ], as the labels pandas
    # keeps after a filter or a sort, and text for a table's names of its rows
    labels <- attr(x, "row.names")
    rows <- encode_level(if (is.integer(labels)) labels else rownames(x), NULL, row_types[1][[1]])
  } else {
    rows <- encode_range(nrow(x))
  }
  types <- dt$arrays %||% list()
  if (length(types) > 0 && length(types) != length(columns)) {
    encode_failure("the table has %d columns, not the %d its type declares", length(columns), length(types))
  }
  column_levels <- attr(x, "columns")
  has_levels <- length(columns) > 0 && is_column_levels(column_levels, length(columns))
  # each column the wire sends, by its place in columns: those of several levels in the order of
  # their product, NA for a combination the table lacks, which is a column of NaN
  slots <- if (has_levels && length(column_levels) > 1) product_slots(column_levels, "the table's columns repeat a combination of their levels") else seq_along(columns)
  arrays <- vapply(slots, function(i) {
    if (is.na(i)) {
      return(encode_array(rep(NaN, nrow(x)), "FLOAT"))
    }
    column <- x[[positions[[i]]]]
    # a column with no type of its own, empty or all missing, is strings, as encoder.py makes it
    encode_array(column, types[i][[1]] %||% vector_type(column) %||% "STRING")
  }, "")
  cols <- if (length(columns) == 0) {
    character()
  } else if (has_levels) {
    level_names <- names(column_levels) %||% rep("", length(column_levels))
    unlist(Map(function(level, name, i) encode_level(unique(level), level_name(name, i, length(column_levels))), column_levels, level_names, seq_along(column_levels)))
  } else {
    encode_level(columns)
  }
  json_object(dataframe = json_object(
    rowsIndex = encode_index(rows),
    colsIndex = encode_index(cols),
    arrays = json_array(arrays)
  ))
}

# For each combination of the levels' distinct values, in the order of their product, the position
# of the item that has it, or NA when none has. Each level is a vector over the same items. Items
# that repeat a combination are refused, with the message failure.
product_slots <- function(levels, failure) {
  distinct <- lapply(levels, unique)
  sizes <- vapply(distinct, length, 1)
  position <- rep(1, length(levels[[1]]))
  for (i in seq_along(levels)) position <- position + (match(levels[[i]], distinct[[i]]) - 1) * prod(sizes[-seq_len(i)])
  if (anyDuplicated(position)) encode_failure("%s", failure)
  match(seq_len(prod(sizes)), position)
}

# A data.frame whose rows are indexed by several columns, its rows in the order of the product of
# each index column's distinct values, as the wire reads them. A combination it lacks is a
# row of missing values, NaN for doubles as encode_series fills a series; a repeated one is refused.
align_rows <- function(x, index) {
  rows <- product_slots(
    lapply(index, function(name) x[[name]]),
    sprintf("the table's rows repeat a combination of its index %s", paste(index, collapse = ", "))
  )
  if (nrow(x) == length(rows) && identical(rows, seq_along(rows))) {
    return(x)
  }
  aligned <- x[rows, , drop = FALSE]
  product <- level_product(lapply(index, function(name) unique(x[[name]])), index)
  for (name in index) aligned[[name]] <- product[[name]]
  for (i in setdiff(seq_along(x), index_positions(x, index))) {
    column <- aligned[[i]]
    if (is.double(column) && !inherits(column, "integer64") && !inherits(column, c("Date", "POSIXt"))) {
      column[is.na(rows)] <- NaN
      aligned[[i]] <- column
    }
  }
  attr(aligned, "index") <- attr(x, "index")
  attr(aligned, "columns") <- attr(x, "columns")
  rownames(aligned) <- NULL
  aligned
}

# Where the columns that index a data.frame's rows are: the first column of each name, as decode.R
# puts the index's levels before the columns, so a later column of the same name is a column
index_positions <- function(x, index) match(index, names(x))

# Whether a "columns" attribute holds levels for a data.frame's n columns: a list of vectors,
# each with a value for every column. One a brick's changes to its columns left behind doesn't.
is_column_levels <- function(levels, n) {
  is.list(levels) && length(levels) > 0 && all(vapply(levels, function(level) is.atomic(level) && length(level) == n, TRUE))
}

# A map: a named list's names and values, in order, a name once for each of its values, so that a
# multimap's values are vectors and an ordered multimap's names repeat
encode_multimap <- function(x, mt) {
  if (!is.data.frame(x) && length(x) == 0) {
    return(empty_multimap(mt$values))
  }
  if (is.data.frame(x) || is.null(names(x)) || any(names(x) == "")) {
    encode_failure("a map must be a named list, not a %s", if (is.data.frame(x)) "data.frame" else "list without names")
  }
  elements <- if (is.list(x)) unname(x) else as.list(unname(x))
  counts <- vapply(elements, function(v) if (is.raw(v)) 1L else length(v), 1L)
  keys <- rep(names(x), counts)
  values <- do.call(c, lapply(elements, function(v) if (is.raw(v)) list(v) else as.list(v)))
  if (length(values) == 0) {
    return(empty_multimap(mt$values))
  }
  parts <- array_parts(values, mt$values)
  if (is.null(parts)) {
    return("{}")
  }
  # maps hold floats, never doubles
  field <- if (parts$field == "doubles") "floats" else parts$field
  items <- paste0("{\"name\":", json_string(keys), ",\"value\":", parts$items, "}")
  json_object(multimap = json_field(field, json_object(items = json_array(items))))
}

# An empty map, of the values declared or of strings, so that the next brick gets an empty map
# rather than no value at all, as encoder.py sends an empty dict
empty_multimap <- function(st) {
  field <- array_parts(list(), st %||% "STRING")$field
  json_object(multimap = json_field(field, "{}"))
}

# The type R's own types give x, where none is declared
infer_type <- function(x) {
  if (is.data.frame(x)) return(list(dataframe = list()))
  if (is.list(x) && !is.null(names(x))) return(list(multimap = list()))
  if (!is.atomic(x) && !is.list(x)) encode_failure("can't encode a %s", class(x)[[1]])
  if (length(dim(x)) > 1) return(list(series = list(container = "NDARRAY")))
  if (!is.null(names(x))) return(list(series = list(container = "SERIES")))
  if (length(x) == 1 && !is.list(x) || is.raw(x)) return(list(scalar = NULL))
  list(series = list(container = "LIST"))
}

# A wire_types.Value, by the declared type, or by x's own
encode_value <- function(x, type = NULL) {
  if (is.null(x)) {
    return(json_object(none = "{}"))
  }
  if (inherits(x, "condition")) {
    return(json_object(error = json_object(code = json_string("INTERNAL"), message = json_string(conditionMessage(x)))))
  }
  type <- type %||% infer_type(x)
  switch(names(type)[[1]],
    scalar = encode_scalar(x, type$scalar),
    series = encode_series(x, type$series),
    dataframe = encode_dataframe(x, type$dataframe),
    multimap = encode_multimap(x, type$multimap),
    none = json_object(none = "{}"),
    encode_failure("can't encode a %s as %s", class(x)[[1]], names(type)[[1]])
  )
}
