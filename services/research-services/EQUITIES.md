# Equity research

From research-services, run `python portfolio.py` to summarize buy-side spending. The private journal is `private/purchases.csv`. Use one row per purchase and a stable reference per broker. The report date records when a purchase was reported. Reconcile the existing row with shares, USD execution price and trade date from the broker. Keep all three fields empty until the fill is available. The report measures purchase dollars, including historical purchases if you subsequently sell. Market value and performance require additional data.

SoFi's self-directed account shows individual transactions under **Recent activity → View all**. Use the filled transaction details or broker statement to update the journal. The CSV is this project's input format. [SoFi activity guide](https://support.sofi.com/hc/en-us/articles/how-do-i-view-the-transaction-history-for-my-self-directed-account)

For Robinhood, the project Codex MCP configuration enables company lookup, fundamentals, financial statements and portfolio reads. Open research-services as a trusted Codex project and authenticate the Robinhood connection. Check the server's enabled tools before using it. [Robinhood onboarding](https://robinhood.com/us/en/support/articles/agentic-trading-overview/)

## Research watchlist

Set the SEC_USER_AGENT environment variable to your application name and contact email. Run `python filings.py ANT` or `python filings.py SPCX` for recent filings and direct document links. The SEC request contains only the public issuer identifier and configured contact information.

- **Anthropic (ANT).** Start with whether growing Claude usage produces durable cash flow. Each quarter, record revenue, gross margin, operating cash flow and compute purchase commitments. A weakening gross margin alongside rising commitments would challenge a thesis based on improving compute economics. Compare the resulting cash-flow outlook with the valuation before deciding whether to add. [IPO prospectus](https://www.sec.gov/Archives/edgar/data/2130357/000162828026074944/anthropicpbc-424b4.htm)
- **SpaceX (SPCX).** Track connectivity and launch operating results separately from investment in AI infrastructure. In its September quarter filing, SpaceX attributed higher capital spending to both data centers and launch infrastructure. Compare operating cash flow with capital spending as capacity comes online. This also makes AI infrastructure spending a common exposure across the two names. [Third-quarter filing](https://www.sec.gov/Archives/edgar/data/1181412/000162828026066880/spcx-20260930.htm)

Keep shareable issuer filings and metrics in the research service when hosted storage is needed. Keep broker fills and account data in the private journal. A private Neon database with its own credentials is a future destination if multiple clients need the journal.

For Codex CLI, run `.\robinhood-codex.ps1 mcp login robinhood_research` from research-services, then `.\robinhood-codex.ps1` to start a session with the project tool allowlist. Use `.\robinhood-codex.ps1 mcp get robinhood_research` to inspect the effective settings.
