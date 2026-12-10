"""Reading an uploaded CSV file into rows. Knows nothing about items or stock.

A problem with the file as a whole (not CSV, wrong columns, too big) raises AppError, so nothing
is imported. A problem with one row is kept on that row, so the other rows can still be imported.
"""

import csv
import io
from dataclasses import dataclass

from app.errors import AppError

MAX_FILE_BYTES = 2 * 1024 * 1024
MAX_ROWS = 5_000


@dataclass
class CsvRow:
    number: int  # as in Excel: the header is row 1
    values: dict[str, str]  # column name -> trimmed text, "" where empty
    problem: str | None = None  # set when the row itself is malformed


def _column_name(cell: str) -> str:
    """' Reorder Level ' -> 'reorder_level'."""
    return "_".join(cell.lower().split())


def _read_header(cells: list[str], required: list[str], optional: list[str]) -> list[str]:
    columns = [_column_name(cell) for cell in cells]
    while columns and columns[-1] == "":  # Excel leaves empty columns at the end
        columns.pop()
    if not columns:
        raise AppError("The first row must contain the column names")

    unknown = [c or "(empty)" for c in columns if c not in required + optional]
    missing = [c for c in required if c not in columns]
    repeated = sorted({c for c in columns if columns.count(c) > 1})
    if missing:
        raise AppError(f"Missing column: {', '.join(missing)}")
    if unknown:
        raise AppError(f"Unknown column: {', '.join(unknown)}")
    if repeated:
        raise AppError(f"Column appears more than once: {', '.join(repeated)}")
    return columns


def _read_row(number: int, cells: list[str], columns: list[str]) -> CsvRow | None:
    """None for a blank row."""
    cells = [cell.strip() for cell in cells]
    if not any(cells):
        return None
    padded = cells + [""] * (len(columns) - len(cells))
    row = CsvRow(number, dict(zip(columns, padded)))
    if any(cells[len(columns):]):
        row.problem = "More values than columns; put double quotes around a value that contains a comma"
    return row


def read_rows(data: bytes, required: list[str], optional: list[str]) -> list[CsvRow]:
    if len(data) > MAX_FILE_BYTES:
        raise AppError(f"The file is larger than {MAX_FILE_BYTES // (1024 * 1024)} MB")
    try:
        text = data.decode("utf-8-sig")  # also accepts the invisible mark Excel puts at the start
    except UnicodeDecodeError:
        text = "\0"
    if "\0" in text:  # not text, and Postgres cannot store this character
        raise AppError('The file is not UTF-8 text. In Excel, save it as "CSV UTF-8"')

    # strict: a quote that is never closed is an error, instead of swallowing the rows after it
    reader = csv.reader(io.StringIO(text, newline=""), strict=True)
    rows: list[CsvRow] = []
    try:
        columns = _read_header(next(reader, []), required, optional)
        for number, cells in enumerate(reader, start=2):
            row = _read_row(number, cells, columns)
            if row is None:
                continue
            rows.append(row)
            if len(rows) > MAX_ROWS:
                raise AppError(f"The file has more than {MAX_ROWS:,} rows; split it into smaller files")
    except csv.Error:
        raise AppError(f"The file is not valid CSV near line {reader.line_num}; check the quotation marks")
    if not rows:
        raise AppError("The file has no rows to import")
    return rows
