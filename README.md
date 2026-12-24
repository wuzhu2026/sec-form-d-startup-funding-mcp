# SEC Form D Startup Funding MCP — by Wuzhu

[![Apify Store](https://img.shields.io/badge/Apify%20Store-wuzhu%2Fsec--form--d--startup--funding--mcp-00B2FF?logo=apify&logoColor=white)](https://apify.com/wuzhu/sec-form-d-startup-funding-mcp)

Part of the [Wuzhu MCP Hub](https://wuzhu2026.github.io/mcp.html) (`io.github.wuzhu2026/sec-form-d-startup-funding-mcp`).

Find private issuers reporting new securities sales on EDGAR. Each run searches the live SEC full-text index, reads the underlying Form D XML, and returns ranked leads with filing links. Indexing can lag submission. Schedule repeated runs for monitoring and deduplicate on `accessionNumber`.

[Free SEC Form D sample](https://wuzhu2026.github.io/notes/sec-form-d-startup-leads.html) — You can read the original filings for free on SEC EDGAR. Hosted bulk extraction is billed per returned lead.

## Quick Try — 1 funding lead

1. Open the [Apify Store listing](https://apify.com/wuzhu/sec-form-d-startup-funding-mcp), click **Try** or **Start** and sign in to Apify. No MCP setup is needed.
2. In **Input → JSON**, replace the entire input with this query.

```json
{"daysBack":7,"maxLeads":1}
```

**Base price** (pay per event) — $0.008/lead ($8/1,000 leads). Eligible Apify subscribers may see Store rates starting at $5.60/1,000. The live Store price for your account applies. No matches means no event charge.

Click **Start** and open **Output → Funding leads** or the default dataset. Check the reported sale in `totalAmountSoldUsd` against the original filing at `filingUrl`. If no issuer qualifies, check **Filter audit** for warnings and try a longer lookback.

### Real filing — ROOSTR INC (selected fields)

This historical filing illustrates the output. The rolling seven-day search may return a different issuer.

```json
{
  "companyName": "ROOSTR INC",
  "cik": "0002171155",
  "industryGroup": "Other Technology",
  "signalScore": 100,
  "signalTier": "hot",
  "totalAmountSoldUsd": 250000,
  "totalOfferingAmountUsd": 250000,
  "descriptionOfOtherType": "Simple Agreement for Future Equity (SAFE)",
  "leadExecutive": "Christopher Richard John Anderson",
  "issuerLocation": "San Diego, CA",
  "fileDate": "2026-12-18",
  "filingUrl": "https://www.sec.gov/Archives/edgar/data/2171155/000217115526000001/0002171155-26-000001-index.html"
}
```

**Reported sales can differ from cash received.** Check `salesClarification` in the filing.

## MCP quick start

**Official MCP Registry ID** [`io.github.wuzhu2026/sec-form-d-startup-funding-mcp`](https://registry.modelcontextprotocol.io/v0.1/servers?search=io.github.wuzhu2026/sec-form-d-startup-funding-mcp)

The Apify **Streamable HTTP** endpoint requires `Authorization: Bearer <token>`. Anonymous calls are not supported. OAuth clients supply the token after sign-in. Never put tokens in the URL.

After setup, call `tools/list` to find `wuzhu--sec-form-d-startup-funding-mcp`, then run it with the Quick Try JSON above.

## Quick Setup (Claude Desktop / Cursor / Windsurf / Claude Code)

Choose one client. For token-based setup, replace `<YOUR_APIFY_TOKEN>` with your [Apify API token](https://console.apify.com/settings/integrations) locally. Keep credentials out of version control. If you already have `mcpServers`, merge only the new entry.

### Claude Desktop

For token access, install Node.js with `npx`. Open **Settings → Developer → Edit Config**, add this to `claude_desktop_config.json` and fully restart Claude Desktop. The local `mcp-remote` bridge connects to Apify over Streamable HTTP.

```json
{
  "mcpServers": {
    "sec-form-d-funding": {
      "command": "npx",
      "args": [
        "-y", "mcp-remote",
        "https://mcp.apify.com/?actors=wuzhu/sec-form-d-startup-funding-mcp",
        "--transport", "http-only",
        "--header", "Authorization:${AUTH_HEADER}"
      ],
      "env": { "AUTH_HEADER": "Bearer <YOUR_APIFY_TOKEN>" }
    }
  }
}
```

Alternatively, for OAuth, in **Settings → Connectors**, add a custom connector named `sec-form-d-funding`. Paste this URL and sign in with Apify via OAuth.

```text
https://mcp.apify.com/?actors=wuzhu/sec-form-d-startup-funding-mcp
```

### Cursor (native remote HTTP)

Save in `~/.cursor/mcp.json` and enable the server in Cursor.

```json
{
  "mcpServers": {
    "sec-form-d-funding": {
      "url": "https://mcp.apify.com/?actors=wuzhu/sec-form-d-startup-funding-mcp",
      "headers": { "Authorization": "Bearer <YOUR_APIFY_TOKEN>" }
    }
  }
}
```

### Windsurf

Save in `~/.codeium/windsurf/mcp_config.json` and refresh Cascade’s MCP servers.

```json
{
  "mcpServers": {
    "sec-form-d-funding": {
      "serverUrl": "https://mcp.apify.com/?actors=wuzhu/sec-form-d-startup-funding-mcp",
      "headers": { "Authorization": "Bearer <YOUR_APIFY_TOKEN>" }
    }
  }
}
```

### Claude Code

Run from your project directory, then check the connection with `/mcp` in Claude Code.

```sh
claude mcp add --transport http sec-form-d-funding "https://mcp.apify.com/?actors=wuzhu/sec-form-d-startup-funding-mcp" --header "Authorization: Bearer <YOUR_APIFY_TOKEN>"
```

## Who uses these leads?

- **B2B SDRs** can filter by office state and reported sales, then check the named officer and filing before outreach.
- **VC analysts** can track SAFE descriptions, first-sale dates, reported sales and remaining capacity in a sector.
- **AI agents** can cite the filing and surface `salesClarification`. For example, ROOSTR reported $250,000 sold and clarified that it had received $125,000 to date.

## Why a search can contain 75%+ fund noise

A Form D search includes private funds, feeder vehicles and individual series alongside operating companies. One manager can file separately for multiple vehicles. Keywords common in asset management concentrate these filings further.

For December 12–18, 2026 UTC, the first 20 inspected filings for `query: "Capital"` included 19 fund or SPV matches (95%) and one property or energy match. The unqualified smoke run flagged 14 of 30 (47%) as funds or SPVs. These are small, ordered samples from a changing index. Measure your own mix with `filteredOutFunds / inspectedFilings` when the default filters are on and the denominator is positive.

The default screen checks four independent signals. Any one excludes a filing.

1. Pooled Investment Fund industry or a populated investment fund type.
2. A pooled investment fund security.
3. Any exemption beginning with `3C`, including `3C.1` and `3C.7`.
4. Fund, SPV, feeder, offshore, partnership or numbered-series name patterns. Explicit technology and biomedical industries bypass this name check. Partnership or trust status alone is insufficient.

A separate switch removes Residential, Commercial, Construction, REITS and Finance, Other Real Estate, Oil and Gas, Energy Conservation and Coal Mining. Classification is heuristic. An operating issuer can be mature, and a vehicle can slip through. Verify the source before relying on a lead.

## Run locally

Use Node.js 22 and npm. The only direct runtime dependency is Apify. The parser targets X0708 XML with no browser or external XML parser.

```sh
npm ci
npm test
npm run smoke:live
npm run --silent cli -- --days 7 --max-leads 10 --json
npm run cli -- --states CA,NY --industries Technology,Biotechnology --min-amount-sold 250000
```

For the Actor entry point put input JSON in `storage/key_value_stores/default/INPUT.json` and run `npm run build && npm start`. The CLI prints leads and summary together. The Actor writes rows to the default dataset and the audit summary to the default key-value store under `OUTPUT`.

## Example input

```json
{
  "startDate": "2026-12-12",
  "endDate": "2026-12-18",
  "industries": ["Technology", "Biotechnology"],
  "states": ["CA"],
  "minAmountSold": 250000,
  "maxLeads": 8,
  "maxFilingsToInspect": 30
}
```

| Input | Default and behavior |
| --- | --- |
| daysBack, startDate, endDate | Seven inclusive UTC dates ending today. Use 1–90 days or specify a start date. |
| query, includeAmendments | Optional EFTS full-text query. D only unless D/A is enabled. Each accession is separate. |
| excludeFunds, excludeRealEstateAndEnergy | Both true. Disable individually to retain those categories and inspect their noise reasons. |
| industries, states | Any case-insensitive substring within the industry list and any exact two-letter office code within the state list. Empty lists allow all. |
| minAmountSold, minOfferingAmount | Both 0 USD. Indefinite offerings use sales for the offering threshold and retain a null offering amount. |
| maxLeads, maxFilingsToInspect | Return 25 rows at most from up to 80 XML documents. Hard maxima are 100 and 250 respectively. |
| minSignalScore | 0 through 100, default 0. |
| userAgent | Defaults to `WuzhuSecFormDMcp/1.0 (wuzhu2026@gmail.com)`. Supply your own organization and monitored contact email for deployments. |

## Reading the score and audit

The score starts at 20. New filings add 15, growth industries add 15 and other operating industries add 6. The larger of sales and offering size earns 20 for $250k–$50M inclusive or 10 for other amounts of at least $50k. Positive sales add 10, reaching half of a known positive offering adds 5, recent or pending incorporation adds 10 and an executive role adds 5. Scores cap at 100. Hot begins at 75, warm at 55 and standard covers lower scores. Filing date breaks ties, newest first. The score ranks research priority and does not predict investment returns.

`totalHits` describes the search. `inspectedFilings` counts attempted XML reads. `filteredOutOther` includes user filters and failed reads, with errors in `warnings`. `truncated` counts qualifying rows beyond the output cap. `matchedLeads` and `topIndustries` describe the final rows. Review warnings even on an empty run.

## MCP and Apify deployment

Published on Apify Store: **[apify.com/wuzhu/sec-form-d-startup-funding-mcp](https://apify.com/wuzhu/sec-form-d-startup-funding-mcp)**

Ask an agent to find California technology issuers with at least $250k sold and cite each filing. Apify hosts the MCP transport. This repository runs a batch Actor with standby disabled.

### Billing

In [Apify monetization settings](https://docs.apify.com/actors/monetize), configure the event from [.actor/pay_per_event.json](.actor/pay_per_event.json) at **$0.008 per returned lead**. The file records intended pricing. Configure the same rate in Console with no start fee or separate usage pass-through for zero-cost empty runs. Only final rows trigger `startup-funding-lead`. Eight rows cost $0.064 at this rate. Filtered records, truncated candidates and empty results generate no lead events. Disabling exclusions makes retained fund or property rows billable too. Verification here means parsing and screening a public filing. Executive identities and cash receipts are self-reported.

### SEC access and reproducibility

Search and XML requests share a process-wide interval of at least 170 ms, a 15-second timeout and up to three retries with 1, 2 and 4 seconds of backoff for throttling, temporary unavailability and network failures. Coordinate parallel deployments to stay within the [SEC fair access guidelines](https://www.sec.gov/search-filings/edgar-search-assistance/accessing-edgar-data). Use public contact data responsibly.

Offline tests use SEC filings [ROOSTR](https://www.sec.gov/Archives/edgar/data/2171155/000217115526000001/primary_doc.xml), [Sands Capital](https://www.sec.gov/Archives/edgar/data/2171160/000217116026000001/primary_doc.xml) and [UG FTW Highline](https://www.sec.gov/Archives/edgar/data/2171184/000217118426000001/primary_doc.xml). The live smoke test needs network access and at least one qualifying issuer in the first 30 filings from the latest seven UTC days.
