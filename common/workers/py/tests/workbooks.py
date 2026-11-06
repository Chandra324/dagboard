"""Builds Excel workbooks (.xlsx) for the reader's tests, writing the package's XML as Excel does,
with the values Excel saves beside formulas, which other writers such as openpyxl leave out.

A sheet's cells map A1 names to a value: text, a number, a bool, a date or a datetime, or F(...),
a formula with the value Excel saved for it. Excel's shared formulas, array formulas, tables, list
validations, merged cells, charts and defined names each have a field.

`python tests/workbooks.py` writes the sample tests/analysis/workbooks/sales.xlsx from sales()."""
import datetime
import io
import pathlib
import sys
import zipfile
from xml.sax.saxutils import escape, quoteattr

MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main"
REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships"
PKG = "http://schemas.openxmlformats.org/package/2006/relationships"
CHART = "http://schemas.openxmlformats.org/drawingml/2006/chart"
DRAWING = "http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing"
A = "http://schemas.openxmlformats.org/drawingml/2006/main"
STRICT_MAIN = "http://purl.oclc.org/ooxml/spreadsheetml/main"
STRICT_REL = "http://purl.oclc.org/ooxml/officeDocument/relationships"

# Cell styles: 0 general, 1 a date, 2 a date and time, 3 a percentage, 4 yyyy-mm-dd, 5 a time
DATE, DATETIME, PERCENT, ISO_DATE, TIME = 1, 2, 3, 4, 5
STYLES = f"""<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="{MAIN}"><numFmts count="1"><numFmt numFmtId="164" formatCode="yyyy\\-mm\\-dd;@"/></numFmts>
<fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="1"><fill><patternFill patternType="none"/></fill></fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="6"><xf numFmtId="0" xfId="0"/><xf numFmtId="14" xfId="0" applyNumberFormat="1"/><xf numFmtId="22" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="10" xfId="0" applyNumberFormat="1"/><xf numFmtId="164" xfId="0" applyNumberFormat="1"/><xf numFmtId="20" xfId="0" applyNumberFormat="1"/></cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>"""


class F:
    """A formula, without its =, and the value Excel saved, or None for none. `shared` is (si, ref)
    for the first cell of a shared formula, or si alone for the others, which hold no text, and
    `array` an array formula's area."""

    def __init__(self, text, value=None, shared=None, array=None, style=0):
        self.text = text
        self.value = value
        self.shared = shared
        self.array = array
        self.style = style


class Styled:
    """A value with a cell style, such as PERCENT."""

    def __init__(self, value, style):
        self.value = value
        self.style = style


class Sheet:
    def __init__(self, name, cells, merged=(), validations=(), tables=(), charts=(), state=None):
        self.name = name
        self.cells = cells
        self.merged = merged
        # (sqref, formula1)
        self.validations = validations
        # (name, ref, [(column name, calculated formula or None)], header rows, totals rows)
        self.tables = tables
        # (kind, title, [(name ref, categories ref, values ref)], anchor (col, row) from 0)
        self.charts = charts
        self.state = state


def serial(value):
    if isinstance(value, datetime.datetime):
        delta = value - datetime.datetime(1899, 12, 30)
        return delta.days + delta.seconds / 86400
    return (value - datetime.date(1899, 12, 30)).days


def split_name(name):
    letters = "".join(ch for ch in name if ch.isalpha())
    return letters, int(name[len(letters):])


def cell_xml(name, value, strings):
    style = 0
    if isinstance(value, Styled):
        value, style = value.value, value.style
    if isinstance(value, F):
        attrs = f' r="{name}"' + (f' s="{value.style}"' if value.style else "")
        f_attrs = ""
        text = escape(value.text or "")
        if value.array:
            f_attrs = f' t="array" ref="{value.array}"'
        elif isinstance(value.shared, tuple):
            f_attrs = f' t="shared" ref="{value.shared[1]}" si="{value.shared[0]}"'
        elif value.shared is not None:
            f_attrs, text = f' t="shared" si="{value.shared}"', ""
        f = f"<f{f_attrs}>{text}</f>" if text else f"<f{f_attrs}/>"
        v = value.value
        if v is None:
            return f"<c{attrs}>{f}</c>"
        if isinstance(v, bool):
            return f'<c{attrs} t="b">{f}<v>{int(v)}</v></c>'
        if isinstance(v, str) and v.startswith("#"):
            return f'<c{attrs} t="e">{f}<v>{escape(v)}</v></c>'
        if isinstance(v, str):
            return f'<c{attrs} t="str">{f}<v>{escape(v)}</v></c>'
        if isinstance(v, (datetime.date, datetime.datetime)):
            v = serial(v)
        return f"<c{attrs}>{f}<v>{v!r}</v></c>"
    if isinstance(value, bool):
        return f'<c r="{name}" t="b"><v>{int(value)}</v></c>'
    if isinstance(value, str):
        if value not in strings:
            strings.append(value)
        return f'<c r="{name}" t="s"><v>{strings.index(value)}</v></c>'
    if isinstance(value, datetime.datetime):
        return f'<c r="{name}" s="{style or DATETIME}"><v>{serial(value)!r}</v></c>'
    if isinstance(value, datetime.date):
        return f'<c r="{name}" s="{style or DATE}"><v>{serial(value)}</v></c>'
    return f'<c r="{name}"' + (f' s="{style}"' if style else "") + f"><v>{value!r}</v></c>"


def workbook(sheets, names=(), date1904=False, macros=False, strict=False, external=0):
    """The workbook's bytes. `names` are (name, text, local sheet index or None, hidden)."""
    main, rel = (STRICT_MAIN, STRICT_REL) if strict else (MAIN, REL)
    out = io.BytesIO()
    strings = []
    parts = {}
    workbook_rels = []
    sheet_entries = []
    table_number = chart_number = 0
    for index, sheet in enumerate(sheets, start=1):
        rows = {}
        for name, value in sheet.cells.items():
            letters, row = split_name(name)
            rows.setdefault(row, []).append((len(letters), letters, name, value))
        body = []
        for row in sorted(rows):
            cells = "".join(cell_xml(name, value, strings) for _, _, name, value in sorted(rows[row]))
            body.append(f'<row r="{row}">{cells}</row>')
        extra = ""
        if sheet.merged:
            extra += f'<mergeCells count="{len(sheet.merged)}">' + "".join(f'<mergeCell ref="{m}"/>' for m in sheet.merged) + "</mergeCells>"
        if sheet.validations:
            extra += f'<dataValidations count="{len(sheet.validations)}">' + "".join(
                f'<dataValidation type="list" allowBlank="1" sqref="{sqref}"><formula1>{escape(f1)}</formula1></dataValidation>'
                for sqref, f1 in sheet.validations
            ) + "</dataValidations>"
        sheet_rels = []
        if sheet.charts:
            chart_refs = []
            anchors = []
            for kind, title, series, anchor in sheet.charts:
                chart_number += 1
                chart_refs.append((f"rId{len(chart_refs) + 1}", f"../charts/chart{chart_number}.xml"))
                parts[f"xl/charts/chart{chart_number}.xml"] = chart_xml(kind, title, series)
                col, row = anchor
                anchors.append(
                    f'<xdr:twoCellAnchor><xdr:from><xdr:col>{col}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>{row}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from>'
                    f'<xdr:to><xdr:col>{col + 6}</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>{row + 15}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to>'
                    f'<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="{len(anchors) + 2}" name="Chart"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr>'
                    f'<xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm><a:graphic><a:graphicData uri="{CHART}">'
                    f'<c:chart xmlns:c="{CHART}" r:id="rId{len(anchors) + 1}"/></a:graphicData></a:graphic></xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>'
                )
            parts[f"xl/drawings/drawing{index}.xml"] = (
                f'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><xdr:wsDr xmlns:xdr="{DRAWING}" xmlns:a="{A}" xmlns:r="{rel}">'
                + "".join(anchors) + "</xdr:wsDr>"
            )
            parts[f"xl/drawings/_rels/drawing{index}.xml.rels"] = rels_xml(
                [(id, f"{rel}/chart", target) for id, target in chart_refs]
            )
            sheet_rels.append((f"rId{len(sheet_rels) + 1}", f"{rel}/drawing", f"../drawings/drawing{index}.xml"))
            extra += f'<drawing r:id="rId{len(sheet_rels)}"/>'
        if sheet.tables:
            table_parts = []
            for table in sheet.tables:
                table_number += 1
                name, ref, columns, header_rows, totals_rows = (*table, 1, 0)[:5] if len(table) < 5 else table
                sheet_rels.append((f"rId{len(sheet_rels) + 1}", f"{rel}/table", f"../tables/table{table_number}.xml"))
                table_parts.append(f'<tablePart r:id="rId{len(sheet_rels)}"/>')
                cols = "".join(
                    f'<tableColumn id="{i + 1}" name={quoteattr(col)}>'
                    + (f"<calculatedColumnFormula>{escape(calc)}</calculatedColumnFormula>" if calc else "")
                    + "</tableColumn>"
                    for i, (col, calc) in enumerate(columns)
                )
                parts[f"xl/tables/table{table_number}.xml"] = (
                    f'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><table xmlns="{main}" id="{table_number}" name="{name}" displayName="{name}" '
                    f'ref="{ref}" headerRowCount="{header_rows}" totalsRowCount="{totals_rows}"><tableColumns count="{len(columns)}">{cols}</tableColumns></table>'
                )
            extra += f'<tableParts count="{len(table_parts)}">' + "".join(table_parts) + "</tableParts>"
        parts[f"xl/worksheets/sheet{index}.xml"] = (
            f'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="{main}" xmlns:r="{rel}">'
            f"<sheetData>{''.join(body)}</sheetData>{extra}</worksheet>"
        )
        if sheet_rels:
            parts[f"xl/worksheets/_rels/sheet{index}.xml.rels"] = rels_xml(sheet_rels)
        workbook_rels.append((f"rId{index}", f"{rel}/worksheet", f"worksheets/sheet{index}.xml"))
        state = f' state="{sheet.state}"' if sheet.state else ""
        sheet_entries.append(f'<sheet name={quoteattr(sheet.name)} sheetId="{index}"{state} r:id="rId{index}"/>')
    n = len(sheets)
    workbook_rels.append((f"rId{n + 1}", f"{rel}/sharedStrings", "sharedStrings.xml"))
    workbook_rels.append((f"rId{n + 2}", f"{rel}/styles", "styles.xml"))
    for i in range(external):
        workbook_rels.append((f"rId{n + 3 + i}", f"{rel}/externalLink", f"externalLinks/externalLink{i + 1}.xml"))
    if macros:
        workbook_rels.append((f"rId{n + 3 + external}", "http://schemas.microsoft.com/office/2006/relationships/vbaProject", "vbaProject.bin"))
        parts["xl/vbaProject.bin"] = b"\0" * 16
    defined = ""
    if names:
        defined = "<definedNames>" + "".join(
            f"<definedName name={quoteattr(name)}" + ("" if local is None else f' localSheetId="{local}"')
            + (' hidden="1"' if hidden else "") + f">{escape(text)}</definedName>"
            for name, text, local, hidden in names
        ) + "</definedNames>"
    parts["xl/workbook.xml"] = (
        f'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="{main}" xmlns:r="{rel}">'
        + ('<workbookPr date1904="1"/>' if date1904 else "<workbookPr/>")
        + f"<sheets>{''.join(sheet_entries)}</sheets>{defined}</workbook>"
    )
    parts["xl/_rels/workbook.xml.rels"] = rels_xml(workbook_rels)
    parts["xl/sharedStrings.xml"] = (
        f'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><sst xmlns="{main}" count="{len(strings)}" uniqueCount="{len(strings)}">'
        + "".join(f'<si><t xml:space="preserve">{escape(s)}</t></si>' for s in strings) + "</sst>"
    )
    parts["xl/styles.xml"] = STYLES.replace(MAIN, main)
    office = "http://purl.oclc.org/ooxml/officeDocument/relationships/officeDocument" if strict else f"{REL}/officeDocument"
    parts["_rels/.rels"] = rels_xml([("rId1", office, "xl/workbook.xml")])
    overrides = "".join(
        f'<Override PartName="/{path}" ContentType="{content_type(path, macros)}"/>' for path in sorted(parts) if content_type(path, macros)
    )
    parts["[Content_Types].xml"] = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
        '<Default Extension="xml" ContentType="application/xml"/><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
        f"{overrides}</Types>"
    )
    with zipfile.ZipFile(out, "w") as package:
        for path in ["[Content_Types].xml", "_rels/.rels", *sorted(p for p in parts if p not in ("[Content_Types].xml", "_rels/.rels"))]:
            data = parts[path]
            # With a fixed time, so the same workbook gives the same bytes
            entry = zipfile.ZipInfo(path, date_time=(2024, 1, 1, 0, 0, 0))
            entry.compress_type = zipfile.ZIP_DEFLATED
            package.writestr(entry, data if isinstance(data, bytes) else data.encode())
    return out.getvalue()


def content_type(path, macros):
    """A part's content type, as Excel declares it, or None for the default."""
    sheetml = "application/vnd.openxmlformats-officedocument.spreadsheetml"
    if path == "xl/workbook.xml":
        return "application/vnd.ms-excel.sheet.macroEnabled.main+xml" if macros else f"{sheetml}.sheet.main+xml"
    for folder, kind in (
        ("xl/worksheets/sheet", f"{sheetml}.worksheet+xml"), ("xl/tables/table", f"{sheetml}.table+xml"),
        ("xl/drawings/drawing", "application/vnd.openxmlformats-officedocument.drawing+xml"),
        ("xl/charts/chart", "application/vnd.openxmlformats-officedocument.drawingml.chart+xml"),
    ):
        if path.startswith(folder) and path.endswith(".xml"):
            return kind
    return {
        "xl/sharedStrings.xml": f"{sheetml}.sharedStrings+xml", "xl/styles.xml": f"{sheetml}.styles+xml",
        "xl/vbaProject.bin": "application/vnd.ms-office.vbaProject",
    }.get(path)


def rels_xml(rels):
    return (
        f'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="{PKG}">'
        + "".join(f'<Relationship Id="{id}" Type="{kind}" Target="{target}"/>' for id, kind, target in rels)
        + "</Relationships>"
    )


def chart_xml(kind, title, series):
    def ref(tag, f, number=True):
        if f is None:
            return ""
        inner = "numRef" if number else "strRef"
        return f"<c:{tag}><c:{inner}><c:f>{escape(f)}</c:f></c:{inner}></c:{tag}>"

    plot_kind, extra = kind, ""
    if kind in ("bar", "column"):
        plot_kind, extra = "bar", f'<c:barDir val="{"bar" if kind == "bar" else "col"}"/>'
    sers = "".join(
        f'<c:ser><c:idx val="{i}"/><c:order val="{i}"/>' + ref("tx", name, number=False)
        + (ref("xVal", cat) + ref("yVal", val) if kind == "scatter" else ref("cat", cat, number=False) + ref("val", val))
        + "</c:ser>"
        for i, (name, cat, val) in enumerate(series)
    )
    title_xml = f"<c:title><c:tx><c:rich><a:p><a:r><a:t>{escape(title)}</a:t></a:r></a:p></c:rich></c:tx></c:title>" if title else ""
    return (
        f'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><c:chartSpace xmlns:c="{CHART}" xmlns:a="{A}">'
        f"<c:chart>{title_xml}<c:plotArea><c:{plot_kind}Chart>{extra}{sers}</c:{plot_kind}Chart></c:plotArea></c:chart></c:chartSpace>"
    )


def sales():
    """Orders with a shared formula and a column that reads a name, inputs, a summary and a chart."""
    orders = {"A1": "Date", "B1": "Region", "C1": "Units", "D1": "Price", "E1": "Revenue", "F1": "With tax"}
    for i in range(2, 22):
        units, price = i, 2.5
        orders[f"A{i}"] = datetime.date(2024, 1, 1) + datetime.timedelta(days=i)
        orders[f"B{i}"] = "North" if i % 2 else "South"
        orders[f"C{i}"] = units
        orders[f"D{i}"] = price
        orders[f"E{i}"] = F("C2*D2" if i == 2 else None, units * price, shared=(0, "E2:E21") if i == 2 else 0)
        orders[f"F{i}"] = F(f"E{i}*(1+Rate)", units * price * 1.25)
    inputs = {"A1": "Assumptions", "A3": "Tax rate", "B3": Styled(0.25, PERCENT), "A4": "Region", "B4": "North"}
    summary = {
        "A1": "Total revenue", "B1": F("SUM(Orders!E2:E21)", 575.0),
        "A2": "North revenue", "B2": F("SUMIF(Orders!B2:B21,Inputs!B4,Orders!E2:E21)", 300.0),
    }
    return workbook([
        Sheet("Orders", orders, charts=[("line", "Revenue", [("Orders!$E$1", "Orders!$A$2:$A$21", "Orders!$E$2:$E$21")], (7, 1))]),
        Sheet("Inputs", inputs, validations=[("B4", '"North,South"')]),
        Sheet("Summary", summary),
    ], names=[("Rate", "Inputs!$B$3", None, False)])


def regions():
    """The regions' targets, constants under a header row with no formula, which a project keeps as data."""
    return workbook([Sheet("Regions", {"A1": "Region", "B1": "Target", "A2": "North", "B2": 300, "A3": "South", "B3": 275})])


if __name__ == "__main__":
    sample = pathlib.Path(__file__).resolve().parent / "analysis" / "workbooks" / "sales.xlsx"
    sample.parent.mkdir(exist_ok=True)
    sample.write_bytes(sales())
    sys.stdout.write(f"wrote {sample}\n")
