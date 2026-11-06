"""Reads a CSV file as a workbook with one sheet that holds one table, so that a CSV alone
converts as a workbook does: its first row names the columns, and each value is a number, a
boolean, an ISO date or date and time, or text. It reads UTF-8, with or without a BOM, and finds
whether a comma, a semicolon or a tab parts the values. With semicolons, a number's decimal mark
may be a comma, as where a comma is the decimal mark, and then a dot groups its thousands, as in
1.234,56. Each column reads one way, from the decimal marks its values show, or the file's
where its own show none; a value such as 1.200, which reads either way, stays text where neither
says which. The sheet and the table are named after the file."""
import csv
import datetime
import io
import posixpath
import re

from bridge_core.analysis import xlsx

EXTENSIONS = (".csv",)
# How much of the file finds what parts its values
SNIFF = 64 * 1024
DELIMITERS = ",;\t"
NUMBER = re.compile(r"[+-]?([0-9]+\.?[0-9]*|\.[0-9]+)([eE][+-]?[0-9]+)?")
INTEGER = re.compile(r"[+-]?[0-9]+")
# A decimal comma, after a dot that groups thousands or none
DECIMAL_COMMA = re.compile(r"[+-]?([1-9][0-9]{0,2}(\.[0-9]{3})+|[0-9]+),[0-9]+")
# A whole number whose thousands a dot groups, or a dot decimal with three places
GROUPED = re.compile(r"[+-]?[1-9][0-9]{0,2}(\.[0-9]{3})+")
# A number with a leading zero, such as the code 007, stays text
LEADING_ZERO = re.compile(r"[+-]?0[0-9]")
DATE = re.compile(r"[0-9]{4}-[0-9]{2}-[0-9]{2}")
DATETIME = re.compile(r"[0-9]{4}-[0-9]{2}-[0-9]{2}[T ][0-9]{2}:[0-9]{2}(:[0-9]{2}(\.[0-9]{1,6})?)?")


def is_csv(filename):
    return filename.lower().endswith(EXTENSIONS)


def read(filename, data):
    """The CSV file as a workbook, from its name and bytes. Raises xlsx.WorkbookError for a file it
    can't read."""
    if len(data) > xlsx.MAX_SIZE:
        raise xlsx.WorkbookError(f"{filename} is {len(data) / 2**20:.1f} MB, over the {xlsx.MAX_SIZE // 2**20} MB a file can be")
    try:
        text = data.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise xlsx.WorkbookError(f"{filename} isn't UTF-8 text, which is what a CSV file can be read in: save it as CSV UTF-8") from None
    if "\0" in text:
        raise xlsx.WorkbookError(f"{filename} isn't a CSV file: it holds binary data")
    try:
        delimiter = delimiter_of(text)
        rows = list(csv.reader(io.StringIO(text, newline=""), delimiter=delimiter, strict=True))
    except csv.Error as err:
        raise xlsx.WorkbookError(f"{filename} isn't a valid CSV file: {err}") from None
    # Without the empty lines it may end with
    while rows and not any(value.strip() for value in rows[-1]):
        rows.pop()
    if not rows or not any(value.strip() for value in rows[0]):
        raise xlsx.WorkbookError(f"{filename} has no header row naming its columns")
    name = posixpath.basename(filename).rsplit(".", 1)[0] or "Sheet1"
    book = xlsx.Workbook()
    sheet = xlsx.Sheet(name, 0, "worksheet", True)
    book.sheets.append(sheet)
    width = max(len(row) for row in rows)
    marks = decimal_marks(rows[1:], width) if delimiter == ";" else ["."] * width
    count = 0
    for r, row in enumerate(rows, start=1):
        for c, value in enumerate(row, start=1):
            cell = header_cell(value) if r == 1 else cell_of(value, marks[c - 1])
            if cell is not None:
                sheet.cells[(r, c)] = cell
                count += 1
                if count > xlsx.MAX_CELLS:
                    raise xlsx.WorkbookError(f"{filename} has more than {xlsx.MAX_CELLS:,} cells, which is more than can be read")
    columns = [(text_of(rows[0], c), None) for c in range(width)]
    sheet.tables.append(xlsx.Table(name, (1, 1, len(rows), width), 1, 0, columns))
    return book


def delimiter_of(text):
    """What parts the values: a comma, unless the first lines say a semicolon or a tab."""
    sample = text[:SNIFF]
    try:
        return csv.Sniffer().sniff(sample, delimiters=DELIMITERS).delimiter
    except csv.Error:
        header = sample.split("\n", 1)[0]
        return max(DELIMITERS, key=lambda d: (header.count(d), d == ","))


def decimal_marks(rows, width):
    """Each column's decimal mark in a file with semicolons: "," or ".", from the numbers that
    show one, or the file's where the column's show none, or None where neither tells."""
    seen = [set() for _ in range(width)]
    for row in rows:
        for c, value in enumerate(row):
            mark = mark_of(value.strip())
            if mark:
                seen[c].add(mark)
    found = set().union(*seen)
    whole = found.pop() if len(found) == 1 else None
    return [next(iter(marks)) if len(marks) == 1 else None if marks else whole for marks in seen]


def mark_of(text):
    """The decimal mark a number shows, or None for one that shows none, such as 12 or 1.200."""
    if LEADING_ZERO.match(text):
        return None
    if DECIMAL_COMMA.fullmatch(text):
        return ","
    if NUMBER.fullmatch(text) and "." in text and not GROUPED.fullmatch(text):
        return "."
    return None


def header_cell(value):
    value = value.strip()
    return xlsx.Cell(value, "text") if value else None


def cell_of(value, mark="."):
    """A value's cell, of the kind its text has, or None for an empty one. `mark` is its column's
    decimal mark, or None where the file doesn't say which."""
    text = value.strip()
    if not text:
        return None
    if mark != "." and not LEADING_ZERO.match(text):
        if DECIMAL_COMMA.fullmatch(text):
            return xlsx.Cell(float(text.replace(".", "").replace(",", ".")), "number")
        if GROUPED.fullmatch(text):
            return xlsx.Cell(int(text.replace(".", "")), "number") if mark == "," else xlsx.Cell(text, "text")
    if NUMBER.fullmatch(text) and not LEADING_ZERO.match(text):
        return xlsx.Cell(int(text) if INTEGER.fullmatch(text) else float(text), "number")
    if text.upper() in ("TRUE", "FALSE"):
        return xlsx.Cell(text.upper() == "TRUE", "boolean")
    try:
        if DATE.fullmatch(text):
            return xlsx.Cell(datetime.date.fromisoformat(text), "date")
        if DATETIME.fullmatch(text):
            return xlsx.Cell(datetime.datetime.fromisoformat(text), "datetime")
    except ValueError:
        pass
    return xlsx.Cell(text, "text")


def text_of(row, index):
    return row[index].strip() if index < len(row) else ""
