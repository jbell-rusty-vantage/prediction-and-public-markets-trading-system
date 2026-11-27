"""Show recent primary-source SEC filings for the equity research watchlist."""
import argparse
import json
import os
from urllib.error import URLError
from urllib.request import Request, urlopen

ISSUERS = {"ANT": 2130357, "SPCX": 1181412}
FORMS = {"424B4", "10-Q", "10-K", "8-K"}


def filings(symbol: str, user_agent: str) -> list[str]:
    cik = ISSUERS[symbol]
    url = f"https://data.sec.gov/submissions/CIK{cik:010}.json"
    request = Request(url, headers={"User-Agent": user_agent})
    with urlopen(request, timeout=15) as response:
        recent = json.load(response)["filings"]["recent"]
    rows = zip(*(recent[key] for key in ("filingDate", "form", "accessionNumber", "primaryDocument")), strict=True)
    results = []
    for filed, form, accession, document in rows:
        if form in FORMS:
            path = f"{cik}/{accession.replace('-', '')}/{document}"
            results.append(f"{filed} {form} https://www.sec.gov/Archives/edgar/data/{path}")
        if len(results) == 5:
            break
    return results


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("symbol", choices=ISSUERS)
    args = parser.parse_args()
    contact = os.getenv("SEC_USER_AGENT")
    if not contact:
        parser.exit(2, "Set SEC_USER_AGENT to your application name and contact email.\n")
    try:
        print("\n".join(filings(args.symbol, contact)) or "No matching filings returned.")
    except (URLError, TimeoutError, ValueError, KeyError) as exc:
        parser.exit(1, f"SEC filings unavailable: {exc}\n")
