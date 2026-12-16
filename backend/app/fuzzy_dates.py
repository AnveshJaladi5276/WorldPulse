"""Dates that only claim what is known: "1970" (year), "2010-07" (month), "2015-12-12" (day)."""

import calendar
import re
from datetime import date

_PATTERNS = {"year": re.compile(r"^\d{4}$"), "month": re.compile(r"^\d{4}-\d{2}$"), "day": re.compile(r"^\d{4}-\d{2}-\d{2}$")}


def validate(value: str, precision: str) -> None:
    pattern = _PATTERNS.get(precision)
    if pattern is None or not pattern.match(value):
        raise ValueError(f"date {value!r} does not match precision {precision!r}")
    start_of(value, precision)  # raises for impossible dates such as 2023-02-30


def start_of(value: str, precision: str) -> date:
    if precision == "year":
        return date(int(value), 1, 1)
    if precision == "month":
        y, m = map(int, value.split("-"))
        return date(y, m, 1)
    return date.fromisoformat(value)


def end_of(value: str, precision: str) -> date:
    if precision == "year":
        return date(int(value), 12, 31)
    if precision == "month":
        y, m = map(int, value.split("-"))
        return date(y, m, calendar.monthrange(y, m)[1])
    return date.fromisoformat(value)
