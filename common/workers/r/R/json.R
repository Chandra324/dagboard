# JSON text, which the bridge answers in: the host's TypeScript reads it as protojson (README.md).
# Base R has no JSON writer, and the bridge needs no reader, since the host gives R its values as R
# objects. Each function returns JSON text, a character(1), or a character vector of them.

# Text as UTF-8: bytes that aren't, such as those of a Latin-1 file read without its encoding, are
# written as <e9>, so that logs and messages that hold them can still be shown
utf8_text <- function(x) {
  x <- enc2utf8(as.character(x))
  bad <- !is.na(x) & !validUTF8(x)
  if (any(bad)) x[bad] <- iconv(x[bad], "UTF-8", "UTF-8", sub = "byte")
  x
}

# Strings, with NA as null. Text that isn't UTF-8 is written as utf8_text writes it, after a
# "mq_non_utf8" condition, which the caller may handle to refuse it instead.
json_string <- function(x) {
  x <- enc2utf8(as.character(x))
  bad <- !is.na(x) & !validUTF8(x)
  if (any(bad)) {
    signalCondition(structure(class = c("mq_non_utf8", "condition"), list(message = "text that isn't UTF-8", call = NULL, text = utf8_text(x[bad][[1]]))))
    x <- utf8_text(x)
  }
  out <- gsub("\\", "\\\\", x, fixed = TRUE)
  out <- gsub("\"", "\\\"", out, fixed = TRUE)
  if (any(grepl("[\001-\037]", out, useBytes = TRUE), na.rm = TRUE)) {
    named <- c("\b" = "\\b", "\f" = "\\f", "\n" = "\\n", "\r" = "\\r", "\t" = "\\t")
    for (code in 1:31) {
      char <- intToUtf8(code)
      escaped <- if (char %in% names(named)) named[[char]] else sprintf("\\u%04x", code)
      out <- gsub(char, escaped, out, fixed = TRUE)
    }
  }
  out <- paste0("\"", out, "\"")
  out[is.na(x)] <- "null"
  out
}

# Doubles, as protojson writes them: the shortest of 15 or 17 digits that reads back the same, and
# NaN and the infinities as strings. -0 stays -0.
json_double <- function(x) {
  x <- as.double(x)
  out <- sprintf("%.15g", x)
  inexact <- is.finite(x) & as.double(out) != x
  out[inexact] <- sprintf("%.17g", x[inexact])
  out[is.nan(x)] <- "\"NaN\""
  out[x == Inf & !is.na(x)] <- "\"Infinity\""
  out[x == -Inf & !is.na(x)] <- "\"-Infinity\""
  out[is.na(x) & !is.nan(x)] <- "null"
  out
}

# int64s, as protojson writes them: decimal strings. x is integer, bit64's integer64, or whole
# doubles within int64
json_int64 <- function(x) {
  out <- if (is.integer(x) || inherits(x, "integer64")) as.character(x) else sprintf("%.0f", x)
  out <- paste0("\"", out, "\"")
  out[is.na(x)] <- "null"
  out
}

json_bool <- function(x) {
  out <- ifelse(x, "true", "false")
  out[is.na(x)] <- "null"
  out
}

# An object from named fragments of JSON text, leaving out the NULL ones
json_object <- function(...) {
  fields <- Filter(Negate(is.null), list(...))
  if (length(fields) == 0) {
    return("{}")
  }
  paste0("{", paste0(json_string(names(fields)), ":", unlist(fields), collapse = ","), "}")
}

# An array of fragments of JSON text
json_array <- function(items) {
  paste0("[", paste0(items, collapse = ","), "]")
}

# Bytes in standard base64, as protojson writes them
json_base64 <- function(bytes) {
  bytes <- as.integer(bytes)
  n <- length(bytes)
  if (n == 0) {
    return("\"\"")
  }
  alphabet <- strsplit("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/", "")[[1]]
  pad <- (3 - n %% 3) %% 3
  bytes <- c(bytes, rep(0L, pad))
  groups <- matrix(bytes, nrow = 3)
  word <- groups[1, ] * 65536 + groups[2, ] * 256 + groups[3, ]
  chars <- rbind(word %/% 262144, (word %/% 4096) %% 64, (word %/% 64) %% 64, word %% 64)
  out <- alphabet[as.vector(chars) + 1]
  if (pad > 0) {
    out[(length(out) - pad + 1):length(out)] <- "="
  }
  paste0("\"", paste0(out, collapse = ""), "\"")
}

# A time, in seconds since 1970 as a double, as protojson writes a Timestamp: RFC 3339 in UTC,
# with 0, 3, 6 or 9 fraction digits. nanos, when given, are the nanoseconds past each second, for
# times that a double can't hold to the nanosecond.
json_timestamp <- function(seconds, nanos = NULL) {
  text <- rfc3339(seconds, nanos)
  out <- paste0("\"", text, "\"")
  out[is.na(text)] <- "null"
  out
}

rfc3339 <- function(seconds, nanos = NULL) {
  missing <- is.na(seconds)
  if (is.null(nanos)) {
    whole <- floor(seconds)
    # a double holds a time of today to about a microsecond
    micros <- round((seconds - whole) * 1e6)
    whole <- whole + (micros == 1e6)
    micros[micros == 1e6] <- 0
    nanos <- micros * 1000
  } else {
    whole <- seconds
  }
  whole[missing] <- 0
  nanos[missing] <- 0
  date <- format(.POSIXct(whole, tz = "UTC"), "%Y-%m-%dT%H:%M:%S", tz = "UTC")
  fraction <- ifelse(
    nanos == 0, "",
    ifelse(nanos %% 1e6 == 0, sprintf(".%03.0f", nanos / 1e6),
      ifelse(nanos %% 1e3 == 0, sprintf(".%06.0f", nanos / 1e3), sprintf(".%09.0f", nanos))
    )
  )
  out <- paste0(date, fraction, "Z")
  out[missing] <- NA_character_
  out
}
