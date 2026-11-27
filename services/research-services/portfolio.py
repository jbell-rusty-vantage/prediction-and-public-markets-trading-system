"""Summarize reported USD purchases from a private, editable CSV journal."""
import argparse
import csv
from collections import defaultdict
from datetime import date
from decimal import Decimal, InvalidOperation
from pathlib import Path

DEFAULT_JOURNAL = Path(__file__).resolve().parent / "private" / "purchases.csv"
COLUMNS = "reference broker symbol reported_on amount_usd shares fill_price_usd trade_date".split()


def positive(value: str) -> Decimal:
    number = Decimal(value)
    if not number.is_finite() or number <= 0:
        raise ValueError("expected a positive finite number")
    return number


def summarize(path: Path) -> str:
    amounts: dict[str, Decimal] = defaultdict(Decimal)
    references: set[tuple[str, str]] = set()
    details = []
    with path.open(encoding="utf-8-sig", newline="") as stream:
        reader = csv.DictReader(stream)
        if reader.fieldnames != COLUMNS:
            raise ValueError("expected columns " + ",".join(COLUMNS))
        for row in reader:
            try:
                if None in row or None in row.values():
                    raise ValueError("incorrect number of columns")
                broker = row["broker"].strip()
                reference = row["reference"].strip()
                symbol = row["symbol"].strip().upper()
                key = (broker.casefold(), reference)
                if not all((broker, reference, symbol)) or key in references:
                    raise ValueError("missing broker, symbol or unique purchase reference")
                references.add(key)
                date.fromisoformat(row["reported_on"])
                amount = positive(row["amount_usd"])
                if amount != amount.quantize(Decimal(".01")):
                    raise ValueError("amount_usd must be in whole cents")
                fill = [row[name].strip() for name in ("shares", "fill_price_usd", "trade_date")]
                status = "awaiting fill details"
                if any(fill):
                    shares, price = positive(fill[0]), positive(fill[1])
                    traded = date.fromisoformat(fill[2])
                    status = f"{shares} shares at ${price} on {traded}"
                details.append(f"{broker} {reference}: {symbol} ${amount:.2f} | {status}")
                amounts[symbol] += amount
            except (ValueError, InvalidOperation) as exc:
                raise ValueError(f"line {reader.line_num}: invalid purchase ({exc})") from exc

    total = sum(amounts.values(), Decimal(0))
    details.append(f"Total reported purchases: ${total:.2f}")
    for symbol, amount in sorted(amounts.items()):
        details.append(f"{symbol}: {amount / total:.1%} of purchase dollars")
    return "\n".join(details)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--journal", type=Path, default=DEFAULT_JOURNAL)
    args = parser.parse_args()
    try:
        print(summarize(args.journal))
    except (ValueError, OSError) as exc:
        parser.exit(1, f"{exc}\n")
