"""How the workbook reader reads a number cell: what its style's number format shows, a date, a
time, both, a percent or a plain number, and the date and time of an Excel serial number."""
import datetime
import re

from bridge_core.analysis.ooxml import child, children

# Excel's built-in number formats that show dates, times or both, and percentages, by id.
# 46, [h]:mm:ss, shows elapsed hours, such as 30:00:00, so it isn't a time of day: its cells
# read as numbers of days, as those of a custom [h], [m] or [s] code do
BUILTIN_DATES = {14, 15, 16, 17, 22, 27, 28, 29, 30, 31, 34, 35, 36, 50, 51, 52, 53, 54, 57, 58}
BUILTIN_DATETIMES = {22}
BUILTIN_TIMES = {18, 19, 20, 21, 32, 33, 45, 47, 55, 56}
BUILTIN_PERCENTS = {9, 10}
# What a format code shows, once its quoted text, escapes and [colours] are left out
FORMAT_NOISE = re.compile(r'"[^"]*"|\\.|_.|\*.|\[(?![hms]+\])[^\]]*\]', re.IGNORECASE)
LAST_DAY = 2958465  # 9999-12-31


def read_formats(package, part):
    """What each cell style's number format shows: date, datetime, time, percent or None, by index."""
    root = None if part is None else package.xml(part)
    if root is None:
        return []
    codes = {}
    numbers = child(root, "numFmts")
    for entry in [] if numbers is None else children(numbers, "numFmt"):
        if (entry.get("numFmtId") or "").isdigit():
            codes[int(entry.get("numFmtId"))] = entry.get("formatCode") or ""
    meanings = []
    styles = child(root, "cellXfs")
    for xf in [] if styles is None else children(styles, "xf"):
        id = int(xf.get("numFmtId") or 0) if (xf.get("numFmtId") or "0").isdigit() else 0
        meanings.append(format_meaning(id, codes.get(id)))
    return meanings


def format_meaning(id, code):
    """What a number format shows, by its id and its custom code, or None for a built-in one:
    date, datetime, time, percent or None."""
    if code is None:
        if id in BUILTIN_DATETIMES:
            return "datetime"
        if id in BUILTIN_DATES:
            return "date"
        if id in BUILTIN_TIMES:
            return "time"
        return "percent" if id in BUILTIN_PERCENTS else None
    shown = FORMAT_NOISE.sub("", code.split(";")[0]).lower()
    has_date = "d" in shown or "y" in shown or ("m" in shown and "h" not in shown and "s" not in shown)
    has_time = "h" in shown or "s" in shown
    if "[h]" in shown or "[m]" in shown or "[s]" in shown:
        return None
    if has_date and has_time:
        return "datetime"
    if has_date:
        return "date"
    if has_time:
        return "time"
    return "percent" if "%" in shown else None


def serial_date(serial, date1904):
    """The date and time of an Excel serial number, or None outside the dates Excel shows."""
    if serial < 0 or serial > LAST_DAY:
        return None
    if date1904:
        base = datetime.datetime(1904, 1, 1)
    elif serial < 60:
        base = datetime.datetime(1899, 12, 31)
    elif serial < 61:
        # Excel's 29 February 1900, which never was
        return datetime.datetime(1900, 2, 28)
    else:
        base = datetime.datetime(1899, 12, 30)
    moment = base + datetime.timedelta(days=serial)
    # To the nearest millisecond, as Excel keeps times, carrying a rounded-up second into the
    # minute, hour and day: 45292.12499999999, a sum of 1/24s, is 03:00:00, not 02:59:59
    rounded = datetime.timedelta(microseconds=round(moment.microsecond, -3))
    return moment.replace(microsecond=0) + rounded


def number_value(text, meaning, date1904):
    """A number cell's (value, kind, format), with dates and times as Python's."""
    try:
        number = float(text)
    except ValueError:
        return text, "text", None
    if meaning in ("date", "datetime", "time"):
        moment = serial_date(number, date1904)
        if moment is not None:
            if meaning == "time":
                return moment.time(), "time", None
            if meaning == "date" and moment.time() == datetime.time(0):
                return moment.date(), "date", None
            return moment, "datetime", None
    if number.is_integer() and abs(number) < 2**53:
        number = int(number)
    return number, "number", meaning if meaning == "percent" else None


def iso_value(text):
    """A cell saved as an ISO 8601 date (t="d"): (value, kind)."""
    try:
        moment = datetime.datetime.fromisoformat(text.rstrip("Z"))
    except ValueError:
        return text, "text"
    if moment.time() == datetime.time(0) and "T" not in text:
        return moment.date(), "date"
    return moment, "datetime"
