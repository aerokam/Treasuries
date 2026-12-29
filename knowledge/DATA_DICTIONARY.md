# Treasury Investors Portal Data Dictionary (DD)

**Scope:** Global — Covers all apps and pipelines in the Treasuries repo.
**Authority:** This document is the primary source of truth for all data definitions. It supersedes all other documentation for variable meanings and data structures.

---

<!-- DD-INDEX:START -->

## Index

*Every term below, alphabetically, including synonyms. The entries themselves are grouped by category in the sections that follow.*

**#** &nbsp; [5.1 Issuance-Dependent Values](#5.1-issuance-dependent-values)

**A** &nbsp; [AA](#aa) &middot; [Accrued Interest (Adjusted)](#accrued-interest-adjusted) &middot; [Accrued Interest (Nominal)](#accrued-interest-nominal) &middot; [Acquisition Date](#acquisition-date) &middot; [Active Lower Bracket](#active-lower-bracket) &middot; [adjusted ask price](#adjusted-price) *(see Adjusted Price)* &middot; [adjusted bid price](#adjusted-price) *(see Adjusted Price)* &middot; [Adjusted Price](#adjusted-price) &middot; [amount](#ara) *(see ARA)* &middot; [Annual Interest (Nominal)](#annual-interest-nominal) &middot; [Annual Interest (Real)](#annual-interest-real) &middot; [App Inputs](#app-inputs) &middot; [App Outputs](#app-outputs) &middot; [ARA](#ara) &middot; [Ask / Bid](#ask) &middot; [Auction Results](#auction-results) &middot; [Auction results (S5)](#s5) &middot; [Available Cash](#available-cash) &middot; [Axis Scales](#axis-scales)

**B** &nbsp; [Before-State Preview](#before-state-preview) &middot; [bei](#breakeven-inflation) *(see Breakeven Inflation (BEI))* &middot; [bid](#ask) *(see Ask / Bid)* &middot; [Bid and Ask Spreads](#bid-and-ask-spreads) &middot; [Bid and ask spreads (S15)](#s15) &middot; [BlackRock iShares (E12)](#e12) &middot; [BLS (E4)](#e4) &middot; [Bond Holiday](#bond-holiday) &middot; [Bond holidays (S16)](#s16) &middot; [Bond Ladder](#bond-ladder) &middot; [BondBloxx product-page holdings table (E11)](#e11) &middot; [bracket maturity](#bracket-year-tips) *(see Bracket Year TIPS)* &middot; [Bracket Weight](#bracket-weight) &middot; [Bracket Year](#bracket-year) &middot; [Bracket Year TIPS](#bracket-year-tips) &middot; [Breakeven Inflation (BEI)](#breakeven-inflation) &middot; [Breakeven inflation (S14)](#s14) &middot; [Broker Positions Export](#broker-positions-export) &middot; [Build Result](#build-result)

**C** &nbsp; [Cash Flow Calendar](#cash-flow-calendar) &middot; [Charts and Tables](#charts-and-tables) &middot; [clean price](#price) *(see Price)* &middot; [CMT Rates](#cmt-rates) &middot; [CMT rates (S24)](#s24) &middot; [CNBC (E5)](#e5) &middot; [constant maturity treasury](#cmt) *(see Constant Maturity Treasury (CMT))* &middot; [Constant Maturity Treasury (CMT)](#cmt) &middot; [Construction Parameters](#construction-parameters) &middot; [Cost per TIPS](#cost-per-tips) &middot; [Coupon Rate](#coupon-rate) &middot; [Cover Excess](#cover-excess) &middot; [cover maturity](#cover-year-tips) *(see Cover Year TIPS)* &middot; [Cover Weight](#cover-weight) &middot; [Cover Year](#cover-year) &middot; [Cover Year TIPS](#cover-year-tips) &middot; [CPI (S8)](#s8) &middot; [CPI CAGR](#cpi-cagr) &middot; [CPI Change (Month-over-Month)](#cpi-change-mom) &middot; [CPI Change (Point-to-Point)](#cpi-change-p2p) &middot; [CPI Change (Year-over-Year)](#cpi-change-yoy) &middot; [CPI Release Schedule](#cpi-release-schedule) &middot; [CPI release schedule (S19)](#s19) &middot; [CPI Series](#cpi-series) &middot; [CPI-U NSA](#cpi-nsa) &middot; [CPI-U SA](#cpi-sa) &middot; [Credibility Factor](#credibility-factor) &middot; [CUSIP](#cusip)

**D** &nbsp; [DAA](#daa) &middot; [Daily Ref CPI](#daily-ref-cpi) &middot; [DARA](#dara) &middot; [DARA Plan](#dara-plan) &middot; [DARA Plan File](#dara-plan-file) &middot; [Dated Date](#dated-date) &middot; [Day Change](#day-change) &middot; [Deck Pages](#deck-pages) &middot; [Disposition Date](#disposition-date) &middot; [Document Selection](#document-selection) &middot; [Document Text](#document-text) &middot; [Download Date](#download-date) &middot; [Downloaded Data Sets](#downloaded-data-sets) &middot; [Drill Popup](#drill-popup) &middot; [Drill Request](#drill-request) &middot; [Duration](#duration) &middot; [Duration Matching](#duration-matching)

**E** &nbsp; [End Date](#end-date) &middot; [Excess TIPS](#excess-tips) &middot; [Expected Excess](#expected-excess)

**F** &nbsp; [Face Value](#face-value) &middot; [FACP](#facp) &middot; [Federal Reserve FEDS 2008-05 (E13)](#e13) &middot; [FedInvest (E1)](#e1) &middot; [FedInvest Daily Price List](#fedinvest-daily-price-list) &middot; [FedInvestPriceYieldHistory (S26)](#s26) &middot; [Fidelity Export](#fidelity-export) &middot; [FiscalData (E3)](#e3) &middot; [fminvest.com (E8)](#e8) &middot; [Forward Rate](#forward-rate) &middot; [Fund Holdings](#fund-holdings) &middot; [Fund holdings (S11)](#s11) &middot; [Funded Year](#funded-year) &middot; [Funded Year TIPS](#funded-year-tips)

**G** &nbsp; [Gap Coverage](#gap-coverage) &middot; [Gap Years](#gap-years) &middot; [GSW Curve Parameters](#gsw-curve-parameters) &middot; [GSW curve parameters (S12)](#s12)

**H** &nbsp; [Holdings](#holdings) &middot; [Holdings Export](#holdings-export-format) &middot; [Holdings File](#holdings-file) &middot; [Holiday Recommendations](#holiday-recommendations)

**I** &nbsp; [Index Ratio](#index-ratio) &middot; [Index Ratio Rounding](#index-ratio-rounding) &middot; [Inflation Compensation](#inflation-compensation) &middot; [Inflation-Adjusted Principal](#inflation-adjusted-principal) &middot; [Intraday archive (S18)](#s18) &middot; [IQR Clip](#iqr-clip)

**L** &nbsp; [Ladder](#ladder) &middot; [ladder eligible tips](#outstanding-tips) *(see Outstanding TIPS)* &middot; [Ladder Export](#ladder-export) &middot; [Ladder Parameters](#ladder-parameters) &middot; [ladder period](#ladder) *(see Ladder)* &middot; [Ladder Table](#ladder-table) &middot; [Last-Year Interest](#last-year-interest) &middot; [Live Quotes](#live-quotes) &middot; [LMI](#lmi)

**M** &nbsp; [Market Quotes](#market-quotes) &middot; [Market quotes (S7)](#s7) &middot; [Market quotes source (E6)](#e6) &middot; [Market Yields](#market-yields) &middot; [Maturity Date](#maturity-date) &middot; [Maturity SA Factor](#maturity-sa-factor) &middot; [Maturity Year](#maturity-year) &middot; [Monthly CPI-U](#monthly-cpi-u)

**N** &nbsp; [Naive Maturity SA Factor](#naive-maturity-sa-factor) &middot; [Net Cash](#net-cash)

**O** &nbsp; [OID](#oid) &middot; [OID Calculator User Selections](#oid-calculator-user-selections) &middot; [OID Entry](#oid-entry) &middot; [OID Range](#oid-range) &middot; [Original Issue Date](#original-issue-date) &middot; [Outstanding TIPS](#outstanding-tips)

**P** &nbsp; [P+I](#pi) &middot; [P+I per TIPS](#pi-per-tips) &middot; [Par](#par) &middot; [par value](#par) *(see Par)* &middot; [par value nominal](#par) *(see Par)* &middot; [Par Yield](#par-yield) &middot; [Pass 1](#pass-1) &middot; [Pass 2](#pass-2) &middot; [Per-Year DARA](#per-year-dara) &middot; [PIMCO (E9)](#e9) &middot; [Plain CUSIP/Quantity Format](#plain-format) &middot; [pre ladder interest](#pre-ladder-credit) *(see Pre-Ladder Interest (PLI))* &middot; [Pre-Ladder Interest (PLI)](#pre-ladder-credit) &middot; [Price](#price)

**Q** &nbsp; [Quantity](#quantity)

**R** &nbsp; [R-CMT rates (S25)](#s25) &middot; [R2 Read Access](#r2-read-access) &middot; [Real Constant Maturity Treasury (R-CMT)](#r-cmt) &middot; [Rebalance Result](#rebalance-result) &middot; [Ref CPI](#ref-cpi) &middot; [Ref CPI NSA and SA snapshot (S23)](#s23) &middot; [RefCPI (S3)](#s3) &middot; [Reference Data](#reference-data) &middot; [Reference Date](#reference-date) &middot; [Retained Bracket Excess](#retained-bracket-excess) &middot; [Retained Lower Bracket](#retained-lower-bracket) &middot; [Rolling CPI Change](#rolling-cpi-change) &middot; [Rung](#rung)

**S** &nbsp; [SA Factor](#sa-factor) &middot; [SA Price](#sa-price) &middot; [SA Price Factor](#sa-price-factor) &middot; [SA Yield](#sa-yield) &middot; [SA Yield Series](#sa-yield-series) &middot; [SA Yields](#sa-yields) &middot; [SACP](#sacp) &middot; [same year excess interest](#same-maturity-excess-interest) *(see Same-Maturity Excess Interest)* &middot; [Same-Maturity Excess Interest](#same-maturity-excess-interest) &middot; [SAO Blend Weight](#sao-blend-weight) &middot; [SAO Yield](#sao-yield) &middot; [SAO Yields](#sao-yields) &middot; [Schwab Asset Management holdings export (E10)](#e10) &middot; [Schwab Export](#schwab-export) &middot; [Seasonal Amplitude](#seasonal-amplitude) &middot; [Seasonal Factor Drift](#seasonal-factor-drift) &middot; [Settlement Date](#settlement-date) &middot; [Settlement Ref CPI](#settlement-ref-cpi) &middot; [SIFMA U.S. Holiday Recommendations (E17)](#e17) &middot; [Simulated](#simulated) &middot; [simulated future 30y tips](#simulated-outstanding-future-30y-tips) *(see Simulated Outstanding Future 30Y TIPS)* &middot; [Simulated Outstanding Future 10Y TIPS](#simulated-outstanding-future-10y-tips) &middot; [Simulated Outstanding Future 30Y TIPS](#simulated-outstanding-future-30y-tips) &middot; [Simulated Outstanding TIPS](#simulated-outstanding-tips) &middot; [Source Data](#source-data) &middot; [Spot Yield](#spot-yield) &middot; [Spot Yield Curves](#spot-yield-curves) &middot; [Start Date](#start-date) &middot; [Static](#static) &middot; [Synthetic TIPS](#synthetic-tips)

**T** &nbsp; [Taxation documents (S20)](#s20) &middot; [Tentative Auction Schedule](#tentative-auction-schedule) &middot; [Tentative auction schedule (S9)](#s9) &middot; [Term](#term) &middot; [TIPS](#tips) &middot; [TIPS Ladder](#tips-ladder) &middot; [TIPS Market Data](#tips-market-data) &middot; [TIPS Prices](#tips-prices) &middot; [TIPS Quotes](#tips-quotes) &middot; [TIPS Reference Data](#tips-reference-data) &middot; [TIPS reference data (S2)](#s2) &middot; [TIPS Reference Rows](#tips-reference-rows) &middot; [TIPS Transactions File](#tips-transactions-file) &middot; [TIPS Yields](#tips-yields) &middot; [tipsladder.com Format](#tipsladdercom-format) &middot; [Total Cost](#total-cost) &middot; [Trade Date](#trade-date) &middot; [Trade Ticket](#trade-ticket) &middot; [Treasury Bill](#treasury-bill) &middot; [Treasury Bond](#treasury-bond) &middot; [Treasury Note](#treasury-note) &middot; [Treasury Par Yield Curve Rates (E16)](#e16) &middot; [Treasury Prices](#treasury-prices) &middot; [Treasury Quotes](#treasury-quotes) &middot; [Treasury Tentative Auction Schedule (E14)](#e14) &middot; [Treasury Yields](#treasury-yields) &middot; [TreasuryDirect (E15)](#e15) &middot; [TreasuryDirect SecIndex (E2)](#e2)

**U** &nbsp; [Upcoming Auctions](#upcoming-auctions) &middot; [Use Current Excess](#use-current-excess)

**V** &nbsp; [Vanguard Advisors (E7)](#e7) &middot; [Vanguard Export](#vanguard-export) &middot; [View Selections](#view-selections)

**W** &nbsp; [Within-Year Allocation Policy](#within-year-allocation-policy)

**Y** &nbsp; [years to maturity](#term) *(see Term)* &middot; [Yield](#yield) &middot; [Yield Curve](#yield-curve) &middot; [Yield curves (S13)](#s13) &middot; [Yield curves snapshot (S22)](#s22) &middot; [Yield history (S6)](#s6) &middot; [Yield Series](#yield-series) &middot; [YieldsFromFedInvestPrices (S1)](#s1)

**Z** &nbsp; [zero coupon yield](#spot-yield) *(see Spot Yield)*

---

<!-- DD-INDEX:END -->

## 0.0 DD Notation

| Symbol | Meaning |
|---|---|
| `=` | is composed of / is defined as |
| `+` | AND |
| `[ x \| y ]` | Selection (either x or y) |
| `{ x }` | Iteration (zero or more of x) |
| `( x )` | Optional (x may or may not be present) |
| `* x *` | Comment / Narrative definition |
| `@ x` | Identifier (Key field) |

---

<a id="1.0-external-entities-e"></a>
## 1.0 External Entities (E)
*External sources providing data to the system. Click these in the Context Diagram to see their data structures.*

- <a id="e1"></a>**FedInvest (E1)** = `Prices_For + { CUSIP + SECURITY_TYPE + RATE + MATURITY_DATE + CALL_DATE + BUY + SELL + END_OF_DAY }`
  *TreasuryDirect’s daily price list for marketable Treasury securities, one row per security. For a `MARKET BASED FRN` row, `RATE` is the interest rate of the day (index rate plus spread) × 365/360, as measured 2026-11-30. The page states the date its prices are for on a `Prices For:` line, and its price table has the eight columns above, named as the page names them. Prices are published for the current business day and, on a separate page, for a past date. The three prices, and how Treasury derives them, are described in [FedInvest Treasury Pricing Methodology](../YieldCurves/knowledge/FedInvest_Treasury_Pricing_Methodology.md).*
- <a id="e2"></a>**TreasuryDirect SecIndex (E2)** = `CUSIP + Index_Date + Ref_CPI`
  *Authority for daily interpolated RefCPI. Provides values for every day of the month. [Check daily Ref CPI (1.17)](./1.17_Check_Daily_Ref_CPI.md) compares it with [RefCPI (S3)](#s3).*
- <a id="e3"></a>**FiscalData (E3)** = `CUSIP + Auction_Date + Security_Type + High_Yield + Bid_to_Cover + ...`
  *U.S. Treasury official auction results and immutable security metadata (Coupons, Dated Dates). Each table has an endpoint under `https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v1/accounting/od/`, which requires no authentication. The tables, and the query every table answers, follow.*
  - <a id="e3-auctions"></a>**Auctions table** = `treasury_securities_auctions_v2`
    *Titled "Treasury Securities Auctions Data (Updated)", at `https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v1/accounting/od/treasury_securities_auctions_v2`. One record per auction of a security, including an auction announced and not yet held, whose result fields state `null`. Every value is returned as a string, and a missing value is the string `null`. Measured 2026-11-10, it states 181 fields, which are the columns of [Auction results (S5)](#s5); measured 2026-10-28, it states 367 auctions from 2025-12-29. It replaces the `auctions_query` table, which FiscalData stopped updating after the auction of 2026-10-22 and decommissions in Spring 2027.*
    - A TIPS is stated as a `Note` or a `Bond`, so `security_type:eq:TIPS` returns no rows. `inflation_protected:eq:Yes` selects the TIPS.
    - `security_type` and its usual `security_term` values: `Bill` (`4-Week`, `8-Week`, `13-Week`, `17-Week`, `26-Week`, `52-Week`), `Note` (`2-Year`, `3-Year`, `5-Year`, `7-Year`, `10-Year`) and `Bond` (`20-Year`, `30-Year`).
    - A reopening states its remaining term in `security_term` (`9-Year 10-Month` for a reopened 10-Year TIPS) and the term it was issued with in `original_security_term`. The term is also stated as a number in the column of its unit: `security_term_day`, `security_term_week`, `security_term_month` or `security_term_year`.
  - <a id="e3-upcoming"></a>**Upcoming auctions table** = `upcoming_auctions_v2`
    *Titled "Treasury Securities Upcoming Auctions (Updated)", at `https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v1/accounting/od/upcoming_auctions_v2`. One record per announced auction not yet held. It replaces the `upcoming_auctions` table, whose latest announcement date is 2026-10-22 (measured 2026-10-28), and states the same 9 fields with `auction_date` renamed `comp_auction_close_date`. Source of the [Upcoming Auctions](#upcoming-auctions).*

    | Field | Label FiscalData states | Type |
    |---|---|---|
    | `record_date` | Record Date | DATE |
    | `security_type` | Security Type | STRING |
    | `security_term` | Security Term | STRING |
    | `reopening` | Reopening | STRING |
    | `cusip` | CUSIP | STRING |
    | `offering_amt` | Offering Amount | CURRENCY |
    | `announcemt_date` | Announcement Date | DATE |
    | `comp_auction_close_date` | Competitive Auction Close Date | DATE |
    | `issue_date` | Issue Date | DATE |

  - <a id="e3-query"></a>**Query** = `( fields ) + ( filter ) + ( sort ) + ( format ) + ( page[number] ) + ( page[size] )`
    *Appended to the endpoint of a table as `?name=value&name=value`. Every table answers it.*

    | Parameter | Example | Behavior |
    |---|---|---|
    | `fields` | `fields=cusip,comp_auction_close_date,security_type` | Comma-separated. Omitted, every field is returned. A `sort` or `filter` field must be among the `fields`, or the request fails with `Field '...' does not exist`. |
    | `filter` | `filter=security_type:eq:Bill,reopening:eq:No` | Comma-separated conditions, all of which must hold. |
    | `sort` | `sort=-comp_auction_close_date` | A `-` prefix sorts descending. |
    | `format` | `format=json` | `json` (the default), `csv` or `xml`. The CSV writes an apostrophe before a negative number. |
    | `page[number]` | `page[number]=1` | Starts at 1. |
    | `page[size]` | `page[size]=10000` | 100 rows when omitted. A value above 10000 returns HTTP 400 (`Invalid Query Param`), so a larger result is read by increasing `page[number]`. |

    - A filter operator is `eq`, `lt`, `lte`, `gt`, `gte` or `in`, with `in` taking `(val1,val2)`. `neq` and `nin` return HTTP 400.
    - A date is written `YYYY-MM-DD`: `comp_auction_close_date:gte:2026-01-01`.
    - A name that is not a field of the table, in `fields`, `filter` or `sort`, returns HTTP 400.
    - A request whose user agent names HeadlessChrome returns HTTP 500 without an `Access-Control-Allow-Origin` header, which a browser reports as a CORS error; the same request with an ordinary Chrome user agent returns 200 (measured 2026-10-28).
- <a id="e4"></a>**BLS (E4)** = `Year + Month + Value + Seasonal_Adjustment_Flag + { Reference_Month + Release_Date + Release_Time }`
  *Consumer Price Index (CPI-U) monthly data, and the schedule on which BLS releases it. Used to derive SA factors by comparing NSA vs. SA values. The schedule is the release table of `www.bls.gov/schedule/news_release/cpi.htm`: one row per release, under the page's column names Reference Month, Release Date and Release Time. Source of [CPI release schedule (S19)](#s19).*
- <a id="e5"></a>**CNBC (E5)** — one source, two independent services, each a flow rather than a mechanism of the other:
  - **Chart-bar feed** = `Symbol + TimeRange + { TradeTime + Close }`
    *The feed behind CNBC's Treasury/TIPS charts (`webql-redesign.cnbcfm.com/graphql`, operation `getQuoteChartData`), sourced from Tradeweb. One bar per `TradeTime` at the resolution `TimeRange` selects (`1D` down to one minute, `5D` to five, coarser tiers to a day or a quarter), `Close` the yield at that bar. Symbols include `US10Y`, `US30YTIPS`, and every other maturity [Yields Monitor](../YieldsMonitor/knowledge/2.1_Assemble_Range_Data.md) tracks. Compared against broker quotes on the same securities, the values sit closer to the bid than to the ask wherever the two differ — an observation from that comparison, not a documented property of the feed (see [Close Price Investigation §4](../YieldsMonitor/knowledge/Close_Price_Investigation.md#4-provenance)), so this is not a mid-price feed as an earlier version of this entry stated. Source of [Market Yields](#market-yields).*
  - **Quote service** = `Symbol + Last + LastTime + PreviousDayClosing + MaturityDate + Coupon`
    *A batched REST endpoint (`quote.cnbc.com/quote-html-webservice/restQuote/symbolType/symbol`, one request for every symbol via a `|`-separated list), independent of the chart-bar feed above — a different mechanism CNBC exposes, not a different source. `Last`/`LastTime` are the latest yield and its quote time, current even when the chart-bar feed is frozen. `PreviousDayClosing` is an official settlement-quote reference distinct from either the chart-bar feed's daily close or [Yields Monitor](../YieldsMonitor/knowledge/2.3_Calculate_Day_Change.md)'s 17:05 ET session-close reference. `MaturityDate`/`Coupon` identify the one real TIPS a canonical-maturity symbol (e.g. `US2YTIPS`) is quoting today. Source of [Live Quotes](#live-quotes).*
- <a id="e6"></a>**Market quotes source (E6)** = `{ Product + Cusip + Coupon + Maturity date + Ask price + Bid price + ( Adjusted ask price ) + ( Adjusted bid price ) } + Date downloaded`
  *Broker ask and bid quotes, one combined download of the Treasury rows (Bills, Notes, Bonds and STRIPS) and the TIPS rows, told apart by `Product`: `Treasury` or `TIPS`. Only a TIPS row has the adjusted prices. A price is stated with the quantity quoted beside it; [1.2 Download market quotes](./1.2_Download_Market_Quotes.md) keeps the price alone. The fields above are the ones that process reads, and the download is kept on the local machine and is not published. How the download is obtained is out of scope for this entry; see [1.2 Download market quotes](./1.2_Download_Market_Quotes.md).*
- <a id="e7"></a>**Vanguard Advisors (E7)** = `CUSIP + Holding_Name + Ticker + Category + ( Quantity | Face_Amount ) + Coupon_Rate + Percent_Of_Fund + Market_Value + Maturity_Date + ISIN + SEDOL + As_Of_Date`
  *Fund holdings for Vanguard Treasury/TIPS funds (VUSXX, VBIL, VTIP, VTP), scraped from the public `advisors.vanguard.com` product holdings endpoint. Not every fund publishes a "daily" snapshot — the scraper tries `holdings/daily` first and falls back to `holdings/latest`. Expense ratio and SEC yield (30-Day, or 7-Day for the money market fund VUSXX; not in the holdings endpoint) come from two sibling endpoints on the same host: `api/funds/<portId>/fees` (`adjustedExpenseRatio.value`) and `api/funds/<portId>/analytics/yields` (`secYield.percent`). Fetched daily by the `FundHoldings` Windows Task (`FundHoldings/updateAllHoldings.js`), same as the rest of the ingestion pipeline.*
- <a id="e8"></a>**fminvest.com (E8)** = `field_symbol (CUSIP) + field_name (Holding_Name) + field_par_value (Quantity) + field_weightings (Percent_Of_Fund) + field_market_value + field_as_of_date`
  *Fund holdings for ETFs not covered by Vanguard's API (currently RBIL only). Keyed by an internal numeric ETF id with no public ticker lookup, so the id is hardcoded per fund in `FundHoldings/fminvest/updateFminvestHoldings.js`. Coupon and maturity are parsed out of the trailing `"<coupon>% MM/DD/YYYY"` suffix on `field_name` — cash/sweep rows have no such suffix and are naturally excluded downstream. fminvest.com is F/m Investments' site (the fund issuer), not a third-party aggregator; its separate product page (`fminvest.com/etfs/<slug>`) is scraped for expense ratio and 30-Day SEC yield, rendered directly into the page (no API call). Fetched daily by the `FundHoldings` Windows Task, same as Vanguard Advisors (E7).*
- <a id="e9"></a>**PIMCO (E9)** = `CUSIP + Description (Holding_Name) + Coupon_Rate + Percent_Of_Net_Assets + Market_Value + Notional/Par_Value_Quantity/Units + Maturity_Date + AsOfDate`
  *Fund holdings for PIMCO funds (currently LTPZ only), fetched as an xlsx export from `fund-ui.pimco.com/fund-detail-api/api/funds/<CUSIP>/topTenHoldings/export?asOfDate=9999-12-31` (despite the endpoint name, the far-future `asOfDate` returns full holdings, not just the top ten). Keyed by the fund's CUSIP with no public ticker lookup, so it is hardcoded per fund in `FundHoldings/pimco/updateLtpzHoldings.js`. `Coupon_Rate` is rounded to 2 decimals by PIMCO (lossy for the eighth-of-a-percent coupons TIPS carry, e.g. 1.375% → "1.38"); the scraper instead parses the precise coupon from the trailing number in `Description` (e.g. "TSY INFL IX N/B 02/44 1.375"), falling back to `Coupon_Rate` only when `Description` has no parseable suffix (cash/sweep/currency lines). Expense ratio comes from `key-information` → `netExpenseRatio` (percent-scale already, not date-sensitive so fetched at "latest"). 30-Day SEC yield comes from `fund-stats` → `unsubsidized30SecYield` × 100 (a true fraction, unlike every other PIMCO field used here — confirmed by grepping the product page's Angular bundle for the label's data binding, present at two separate places on the page, both bound to this exact field). `key-statistics`' similarly-named `subsidizedSecYield` is a different, month-end (not live-daily) figure and is *not* what the page displays under "30-Day SEC Yield" — do not use it. The `asOfDate=9999-12-31` "latest" trick (used for every other endpoint on this API, including the holdings export) does *not* apply to `unsubsidized30SecYield`: PIMCO's backend already has a business day's worth of that figure the product page hasn't published yet (confirmed by direct testing — the page kept showing a stale value even after a hard refresh, i.e. a genuine backend lag on this specific regulatory figure, not caching). SEC yield must be for the same date as the holdings themselves (the as-of date already shown in the app's banner) — rather than guessing a fixed day-offset, the scraper fetches `fund-stats` at that exact `asOfDate` (converted from the holdings export's `AsOfDate:` line). Fetched daily by the `FundHoldings` Windows Task, same as E7/E8.*
- <a id="e10"></a>**Schwab Asset Management holdings export (E10)** = `As-Of-Date + Symbol + Quantity + Percent_of_Assets + Name + BBG_FIGI + Coupon_Rate + Maturity_Date`
  *Fund holdings for Schwab funds (currently SCHP only): a date-stamped CSV linked from `schwabassetmanagement.com/products/<ticker>` (filename e.g. `SCHP_FundHoldings_2026-07-31.CSV`, discovered by scraping the link each run since the date changes). Schwab's site 403s plain HTTP requests (Akamai bot protection, confirmed by direct testing); `FundHoldings/schwab/updateSchpHoldings.js` uses Puppeteer (headless Chrome) to load the product page and fetch the CSV from within that page's session. Unlike E7-E9, this export carries no CUSIP (identifies securities by Bloomberg FIGI instead) and no dollar Market Value (only `Quantity` + a precise `Percent_of_Assets`). The scraper resolves both by matching each holding's `(Maturity_Date, Coupon_Rate)` — a unique key for TIPS — against [Market quotes (S7)](#s7) (which is CUSIP-keyed and carries price): `Quantity` is confirmed (by cross-checking against the fund's abbreviated Market Value display) to already be the [Inflation-Adjusted Principal](#inflation-adjusted-principal), not the par, so `Market Value = Quantity × the ask Price / 100` (the ask [Price](#price), not the [Adjusted Ask Price](#adjusted-price): `Quantity` is already inflation-adjusted, so the Adjusted Ask Price would count the inflation adjustment twice). The fund's cash-sweep line ("SSC GOVERNMENT MM GVMXX") reports a Bloomberg FIGI with no CUSIP and isn't in Market quotes (S7) (not a Treasury/TIPS security); its CUSIP (7839989D1) is hardcoded from PIMCO (E9), which sweeps the same State Street fund and reports it directly. Expense ratio and SEC Yield (30 Day) are rendered directly into the already-loaded product page's key-stats table (no separate request) — the page also repeats expense ratio in a simpler summary-band span earlier in the page, but the scraper anchors on the detailed table row specifically. Fetched daily by the `FundHoldings` Windows Task, same as E7-E9.*
- <a id="e11"></a>**BondBloxx product-page holdings table (E11)** = `Name + CUSIP + Market_Value + Percent_of_Net_Assets`
  *Fund holdings for BondBloxx funds (currently XHLF only): unlike E7-E10, BondBloxx exposes no JSON/CSV API — the product page at `bondbloxxetf.com/<fund-slug>/` server-renders the full "All Holdings" table as static HTML (the page's "Download CSV" button just re-serializes this same table client-side via JS), so `FundHoldings/bondbloxx/updateXhlfHoldings.js` fetches the page and parses the table directly (`<table border="1">`, the only one on the page with that exact attribute). Fund slug is hardcoded per ticker with no public ticker lookup. The table carries no Quantity, Coupon, or Maturity Date column: XHLF holds only zero-coupon T-Bills, whose `Name` reads `"US T BILL ZCP MM/DD/YY"` — Coupon (0) and Maturity Date are parsed from that suffix (analogous to fminvest.com (E8)'s name-suffix parsing); the CASHUSD and NET OTHER ASSETS balancing rows don't match the suffix pattern and are left with a blank Coupon/Maturity Date, naturally excluded downstream (no CUSIP match in the yield files). Expense ratio and 30-Day Sec Yield are rendered directly into the same already-fetched product page (no separate request). Fetched daily by the `FundHoldings` Windows Task, same as E7-E10.*
- <a id="e12"></a>**BlackRock iShares (E12)** = `Name + Sector + Asset_Class + Market_Value + Weight_(%) + Notional_Value + Par_Value + CUSIP + ISIN + SEDOL + Price + Duration + YTM_(%) + Maturity + Coupon_(%) + Mod._Duration + Real_Duration + Real_YTM_(%)`
  *Fund holdings for iShares funds (currently ICPI only), fetched as a plain CSV from `blackrock.com/varnish-api/blk-one01-product-data/product-data/api/v1/get-fund-document?...&portfolioId=<id>&component=holdings`, a preamble (fund name, as-of date, inception date) above the actual holdings table rather than a plain header-first CSV. Keyed by the fund's numeric `portfolioId` (visible in the product page URL) with no public ticker lookup, so it is hardcoded per fund in `FundHoldings/ishares/updateIcpiHoldings.js`. The endpoint accepts an `asOfDate` param but does not require it — a stale/mismatched date returns an empty body, while omitting it entirely returns the latest holdings (confirmed by direct testing), avoiding the chicken-and-egg problem of needing to know the fund's current as-of date before requesting it. Unlike E7-E11, the source itself reports `Duration`/`YTM`/`Real Duration`/`Real YTM`, but per the project's single-source-of-truth directive these are discarded, not ingested — `FundHoldings/enrichHoldings.js` computes Ask/SA/SAO Yield and Duration the same way for every fund, from [Yield curves (S13)](#s13)/[Market quotes (S7)](#s7) by CUSIP, so a fund's figures are always comparable to every other fund's rather than mixing each provider's (possibly differently-defined) analytics. Expense ratio and 30-Day SEC yield, however, are provider-reported figures with no cross-fund computation to replace them with — these come from a separate product-page fetch (not the holdings CSV), parsed out of the page's schema.org JSON-LD block (`@graph` node ending `#key-datapoints`, `additionalProperty` entries named `"Expense Ratio:"` and `"30 Day SEC Yield as of"`) rather than HTML-scraping, since BlackRock renders it as clean structured data. Fetched daily by the `FundHoldings` Windows Task, same as E7-E11.*
- <a id="e13"></a>**Federal Reserve FEDS 2008-05 (E13)** = `@date + beta0 + beta1 + beta2 + beta3 + tau1 + tau2`
  *The Gürkaynak-Sack-Wright fitted TIPS real yield curve, published weekly by the Federal Reserve as `feds200805_1.html`. Source of [GSW curve parameters (S12)](#s12).*
- <a id="e14"></a>**Treasury Tentative Auction Schedule (E14)** = `{ AuctionDate + SecurityTermWeekYear + SecurityType + ReOpeningIndicator + TIPS + FloatingRate + AnnouncementDate + SettlementDate }`
  *Treasury’s schedule of upcoming auctions, published as XML at `home.treasury.gov/system/files/221/Tentative-Auction-Schedule.xml` and revised at each Quarterly Refunding. Source of [Tentative auction schedule (S9)](#s9).*
- <a id="e15"></a>**TreasuryDirect (E15)** = `{ cusip + competitiveAuctionCloseDate + securityType + securityTerm + investmentRate + highRate + highYield + interestRate + highPrice + bidToCoverRatio + grandTotalParAwarded + ... }`
  *The results of each auction of a security, as the `TA_WS/securities/auctioned` web service of `www.treasurydirect.gov` states them: one JSON object per auction, under TreasuryDirect’s camelCase field names, for the auctions that closed within the last `days` days at `https://www.treasurydirect.gov/TA_WS/securities/auctioned?format=json&days=30`, which requires no authentication. `format` accepts `json` only, and `xml` and `csv` return HTTP 406. A response holds at most 250 auctions (measured 2026-10-28). Measured 2026-10-21 over the 250 auctions closed from 2025-04-23, `updatedTimestamp` is 3.1 to 15.5 minutes after the competitive close, 4.0 minutes at the median, and within 5 minutes for 240 of the 250. The service sends no CORS header. One of the two sources of [Auction Results](#auction-results).*
- <a id="e16"></a>**Treasury Par Yield Curve Rates (E16)** = `{ @Date + { Maturity + Rate } }`
  *The daily rates that the Treasury interest-rate pages of `home.treasury.gov` publish for each trading day, in two series: Daily Treasury Par Yield Curve Rates, the [CMT](#cmt) rates, and Daily Treasury Par Real Yield Curve Rates, the [R-CMT](#r-cmt) rates. Each series is a CSV per calendar year at `https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rate-archives/{file}-{year}.csv`, where `{file}` is `par-yield-curve-rates` for the CMT rates and `par-real-yield-curve-rates` for the R-CMT rates. The files require no authentication. The first row of the file is the header row: `Date`, then one column for each maturity the series states in that year. Each later row is one trading day, newest first, with `Date` as `MM/DD/YYYY` and each rate in percent. A maturity not yet published on that day, or discontinued, is a blank cell. Measured 2026-11-15: the CMT file of 1990 has 9 maturities, that of 2018 has 12, that of 2022 has 13 and that of 2026 has 14, and the R-CMT file of 2003 has 3 maturities and that of 2026 has 5. A maturity is labelled `1 Mo`, `1.5 Month`, `2 Mo` in the CMT file and `5 YR` in the R-CMT file, so the same maturity is not spelled the same way in both. The CMT file begins in 1990 and the R-CMT file in 2003. Source of [CMT rates (S24)](#s24) and [R-CMT rates (S25)](#s25).*
- <a id="e17"></a>**SIFMA U.S. Holiday Recommendations (E17)** = `{ HolidayName + @FullCloseDate + EarlyClose }`
  *SIFMA’s recommended full and early closes of the U.S. fixed income market, published at `https://www.sifma.org/resources/guides-playbooks/holiday-schedule` for the current year and the years after it. A holiday is a card holding its name, the date of the full close SIFMA recommends, which is absent when SIFMA recommends only an early close, and the early close it recommends, with its time, if any. The page also holds the U.K. and Japan recommendations, which are not read. A holiday on a Saturday or Sunday closes nothing on a weekday. Source of [Bond holidays (S16)](#s16).*

---

<a id="2.0-data-stores-s"></a>
## 2.0 Data Stores (S)
*Internal data files: those of the R2 bucket, and those of the repository that an app reads. Schemas are normalized from External Entities. Each entry states the store's file, its R2 key or its path in the repository, its composition, and the layout facts a reader of the file needs. The process that writes a store and the processes that read it are shown on the data flow diagrams, and each is specified in its process spec.*

- <a id="s1"></a>**YieldsFromFedInvestPrices (S1)**, `YieldsFromFedInvestPrices.csv` = `Settlement_Date + { type + @cusip + maturity + coupon + price + yield }`
  *R2 key `Treasuries/YieldsFromFedInvestPrices.csv` ([View Preview](https://pub-ba11062b177640459f72e0a88d0261ae.r2.dev/Treasuries/YieldsFromFedInvestPrices.csv)). The first line holds the [Settlement Date](#settlement-date) alone, the second line is the header, and each line after it is one security: the [TIPS Prices](#tips-prices) and the [Treasury Prices](#treasury-prices), each with its yield.*

  | Column | Defined term |
  |---|---|
  | `type` | security type, as [FedInvest (E1)](#e1) states it: `TIPS`, `MARKET BASED BILL`, `MARKET BASED NOTE` or `MARKET BASED BOND` |
  | `cusip` | [CUSIP](#cusip) |
  | `maturity` | [Maturity Date](#maturity-date), `YYYY-MM-DD` |
  | `coupon` | [Coupon Rate](#coupon-rate), as a decimal |
  | `price` | [Price](#price) |
  | `yield` | [Yield](#yield) at the settlement date, as a decimal: real for a TIPS, nominal for every other security |

- <a id="s2"></a>**TIPS reference data (S2)**, `TipsRef.csv` = `{ @cusip + maturity + datedDate + coupon + datedDateRefCpi + term + originalIssueDate }`
  *R2 key `TIPS/TipsRef.csv` ([View Preview](https://pub-ba11062b177640459f72e0a88d0261ae.r2.dev/TIPS/TipsRef.csv)). Header row first, then one row per TIPS [FiscalData (E3)](#e3) has auctioned.*

  | Column | Defined term |
  |---|---|
  | `cusip` | [CUSIP](#cusip) |
  | `maturity` | [Maturity Date](#maturity-date), `YYYY-MM-DD` |
  | `datedDate` | [Dated Date](#dated-date), `YYYY-MM-DD` |
  | `coupon` | [Coupon Rate](#coupon-rate), as a decimal |
  | `datedDateRefCpi` | dated date [Ref CPI](#ref-cpi) |
  | `term` | [Term](#term) measured from the Dated Date, as FiscalData states it: `5-Year`, `10-Year`, `30-Year`, or with a part year, `5-Year 6-Month` |
  | `originalIssueDate` | [Original Issue Date](#original-issue-date), `YYYY-MM-DD` |

- <a id="s3"></a>**RefCPI (S3)**, `RefCPI.csv` = `{ @Ref_CPI_Date + Ref_CPI_NSA + Ref_CPI_SA + SA_Factor }`
  *R2 key `TIPS/RefCPI.csv` ([View Preview](https://pub-ba11062b177640459f72e0a88d0261ae.r2.dev/TIPS/RefCPI.csv)). The calculated [Ref CPI](#ref-cpi) NSA and SA: header row first, then one row per calendar day from 1997-01-15, the dated date of the first TIPS issued, ascending by date, through the first of the month three months after the latest month of [CPI (S8)](#s8). Ref CPI is the same for every TIPS on a given date, so the series is one continuous series. The daily SA series has no official or retrieved equivalent: this store is its sole source.*

  | Column | Defined term |
  |---|---|
  | `Ref CPI Date` | the calendar date the values are for, `YYYY-MM-DD` |
  | `Ref CPI NSA` | [Ref CPI](#ref-cpi) NSA, calculated from the NSA series of [CPI (S8)](#s8), to five decimal places |
  | `Ref CPI SA` | the same calculation applied to the SA series of [CPI (S8)](#s8), to five decimal places |
  | `SA Factor` | [SA Factor](#sa-factor), `Ref CPI NSA / Ref CPI SA`, to five decimal places |

- <a id="s5"></a>**Auction results (S5)**, `Auctions.csv` = `{ @cusip + @comp_auction_close_date + security_type + high_yield + bid_to_cover_ratio + prim_deal_comp_par_awarded + ... }`
  *R2 key `Treasuries/Auctions.csv` ([View Preview](https://pub-ba11062b177640459f72e0a88d0261ae.r2.dev/Treasuries/Auctions.csv)). Header row first, then one row per auction of a security, from 1980-01-01, newest `comp_auction_close_date` first and by `security_term` within a date. Every field of the [auctions table of FiscalData (E3)](#e3-auctions) is a column under FiscalData's field name, in the order the table states them, so a field FiscalData adds appears as a new column. The table below states the 181 fields measured 2026-11-10; its Meaning is the defined term where one applies, and otherwise the label FiscalData states for the field. The auctions before 2025-12-29, which that table does not state, were converted from the `auctions_query` table ([1.4](./1.4_Fetch_Auction_Results.md#s5-names)). A field with no value is written `null`. A column that FiscalData states as `null` for an auction holds the value [TreasuryDirect (E15)](#e15) states for it, where [1.4](./1.4_Fetch_Auction_Results.md#treasurydirect) maps that column, until FiscalData states a value.*

  | Column | Meaning | Type | Field of `auctions_query` |
  |---|---|---|---|
  | `record_date` | Record Date | DATE | same name |
  | `cusip` | [CUSIP](./DATA_DICTIONARY.md#cusip) | STRING | same name |
  | `security_type` | `Bill`, `Note` or `Bond` | STRING | same name |
  | `security_desc` | Security Description | STRING | none |
  | `comp_auction_close_date` | The auction date: the date of the competitive close | DATE | `auction_date` |
  | `comp_auction_close_time` | Competitive Auction Close Time (EST) | STRING | `closing_time_comp` |
  | `noncomp_auction_close_date` | Noncompetitive Auction Close Date | DATE | none |
  | `noncomp_auction_close_time` | Noncompetitive Auction Close Time (EST) | STRING | `closing_time_noncomp` |
  | `issue_date` | The date the security is issued | DATE | same name |
  | `price_per_amt` | Price Per Amount | INTEGER | none |
  | `maturity_date` | The [Maturity Date](./DATA_DICTIONARY.md#maturity-date) | DATE | same name |
  | `pdf_filenm_announcemt` | Treasury Offering Announcement Press Release File Name | STRING | same name |
  | `pdf_filenm_spec_announcemt` | Treasury Special Announcement PDF file name | STRING | same name |
  | `pdf_filenm_comp_results` | Treasury Auction Results Press Release File Name | STRING | same name |
  | `pdf_filenm_noncomp_results` | Treasury Noncompetitive Auction Results Press Release File Name | STRING | same name |
  | `xml_filenm_announcemt` | Treasury Offering Announcement XML File Name | STRING | same name |
  | `xml_filenm_comp_results` | Treasury Auction Results XML File Name | STRING | same name |
  | `xml_filenm_noncomp_results` | Treasury Noncompetitive Auction Results XML File Name | STRING | none |
  | `accrued_int` | The accrued interest, per the face amount `accrued_int_per_amount` (100 or 1000) | NUMBER | `accrued_int_per100`, `accrued_int_per1000` (reshaped) |
  | `accrued_int_per_amount` | Accrued Interest Per Amount | INTEGER | `accrued_int_per100`, `accrued_int_per1000`, `adj_accrued_int_per1000`, `unadj_accrued_int_per1000` (reshaped) |
  | `adj_accrued_int` | The accrued interest after the Index Ratio applies, per the face amount `accrued_int_per_amount` | NUMBER | `adj_accrued_int_per1000` (reshaped) |
  | `adj_currently_outstanding` | Adjusted Currently Outstanding | NUMBER | none |
  | `adj_price` | The [Adjusted Price](./DATA_DICTIONARY.md#adjusted-price) | NUMBER | same name |
  | `allotted_pct_hi_discnt_margin` | Allotted At High Discount Margin Percentage | NUMBER | `allocation_pctage` (reshaped) |
  | `allotted_high_pctage_decimals` | Allotted At High Percentage Decimals | INTEGER | `allocation_pctage_decimals` |
  | `allotted_pctage_high_rate` | Allotted At High Rate Percentage | NUMBER | `allocation_pctage` (reshaped) |
  | `allotted_pctage_high_yield` | Allotted At High Yield Percentage | NUMBER | `allocation_pctage` (reshaped) |
  | `announcemtd_corpus_cusip` | Announced As Corpus CUSIP | STRING | none |
  | `announcemtd_cusip` | Announced As CUSIP | STRING | `announcemtd_cusip`, `original_cusip` |
  | `announcemtd_orig_dated_date` | Announced As Original Dated Date | DATE | none |
  | `announcemtd_orig_issue_date` | Announced As Original Issue Date | DATE | none |
  | `announcemtd_reopening` | Announced As Reopening | STRING | none |
  | `announcemtd_security_desc` | Announced As Security Description | STRING | none |
  | `announcemtd_security_type` | Announced As Security Type | STRING | none |
  | `announcemt_date` | The announcement date | DATE | same name |
  | `comp_apprx_amt_remaining` | Approximate Amount Remaining For Competitive Bids | INTEGER | none |
  | `avg_discnt_margin` | Average Discount Margin | NUMBER | `avg_med_discnt_margin` (reshaped) |
  | `avg_investment_rate` | Average Investment Rate | NUMBER | `avg_med_investment_rate` |
  | `avg_price` | Average Price | NUMBER | `avg_med_price` |
  | `avg_rate` | Average Rate | NUMBER | `avg_med_discnt_rate` (reshaped) |
  | `avg_yield` | Average Yield | NUMBER | `avg_med_yield` (reshaped) |
  | `bid_to_cover_ratio` | The bid-to-cover ratio | NUMBER | same name |
  | `callable` | Callable | STRING | same name |
  | `called_date` | Called Date | DATE | same name |
  | `cash_management_bill` | Cash Management Bill | STRING | `cash_management_bill_cmb` |
  | `comp_bid_decimals` | Competitive Bid Decimals | INTEGER | same name |
  | `comp_bid_expression` | Competitive Bid Expression | NUMBER | none |
  | `comp_discnt_margin_bid_increm` | Competitive Discount Margin Bid Increments | NUMBER | none |
  | `comp_rate_bid_increments` | Competitive Rate Bid Increments | NUMBER | none |
  | `comp_yield_bid_increments` | Competitive Yield Bid Increments | NUMBER | none |
  | `corpus_cusip` | Corpus CUSIP | STRING | same name |
  | `cpi_base_reference_period` | CPI Base Reference Period | STRING | same name |
  | `currently_outstanding` | Currently Outstanding | INTEGER | same name |
  | `dated_date` | The [Dated Date](./DATA_DICTIONARY.md#dated-date) | DATE | `back_dated_date`, `dated_date` |
  | `dated_date_diff_issue_date` | Dated Date Different From Issue Date | STRING | `back_dated` |
  | `dir_bid_comp_par_awarded` | The competitive par awarded to direct bidders | INTEGER | `direct_bidder_accepted` |
  | `dir_bid_comp_par_recog` | Direct Bidders Competitive Par Recognized | INTEGER | `direct_bidder_tendered` |
  | `dir_bid_noncomp_par_awarded` | Direct Bidders Noncompetitive Par Awarded | INTEGER | none |
  | `dir_bid_noncomp_par_recog` | Direct Bidders Noncompetitive Par Recognized | INTEGER | none |
  | `direct_ppt_bids_accepted` | Direct Participant Bids Accepted | STRING | none |
  | `direct_ppt_inside_amt` | Direct Participants Inside Of Offering Amount | STRING | none |
  | `eligible_call_date` | Eligible To Call Date | DATE | `call_date` |
  | `fima_comp_bids_accepted` | FIMA Competitive Bids Accepted | STRING | none |
  | `fima_included` | FIMA Competitive Inside Of Offering Amount | STRING | same name |
  | `fima_noncomp_bids_accepted` | FIMA Noncompetitive Bids Accepted | STRING | none |
  | `fima_noncomp_inside_amt` | FIMA Noncompetitive Inside Of Offering Amount | STRING | none |
  | `fima_noncomp_par_awarded` | FIMA Noncompetitive Par Awarded | INTEGER | `fima_noncomp_accepted`, `noncomp_accepted` (derived) |
  | `fima_noncomp_par_recog` | FIMA Noncompetitive Par Recognized | INTEGER | `fima_noncomp_tendered` |
  | `first_int_payment_length` | First Interest Payment Length | STRING | `first_int_period` |
  | `floating_rate` | Floating Rate | STRING | same name |
  | `int_payment_frequency` | Frequency Of Interest Payments | STRING | same name |
  | `grand_total_par_awarded` | The total par awarded | INTEGER | `noncomp_accepted`, `total_accepted` (derived) |
  | `grand_total_par_recog` | The total par recognized | INTEGER | `total_tendered` |
  | `high_discnt_margin` | High Discount Margin | NUMBER | same name |
  | `high_rate` | High Rate | NUMBER | `high_discnt_rate` |
  | `high_yield` | The high [Yield](./DATA_DICTIONARY.md#yield) of a Note, Bond or TIPS | NUMBER | same name |
  | `frn_index_determination_date` | Index Determination Date | DATE | same name |
  | `frn_index_determination_rate` | Index Determination Rate | NUMBER | same name |
  | `announcemtd_index_ratio` | Index Ratio On Announcement Date | NUMBER | none |
  | `index_ratio_on_issue_date` | The Index Ratio on the issue date | NUMBER | same name |
  | `indir_bid_comp_par_awarded` | The competitive par awarded to indirect bidders | INTEGER | `indirect_bidder_accepted` |
  | `indir_bid_comp_par_recog` | Indirect Bidders Competitive Par Recognized | INTEGER | `indirect_bidder_tendered` |
  | `indir_bid_noncomp_par_awarded` | Indirect Bidders Noncompetitive Par Awarded | INTEGER | none |
  | `indir_bid_noncomp_recog` | Indirect Bidders Noncompetitive Par Recognized | INTEGER | none |
  | `indirct_ppt_bids_accepted` | Indirect Participant Bids Accepted | STRING | none |
  | `indirct_ppt_inside_amt` | Indirect Participants Inside Of Offering Amount | STRING | none |
  | `inflation_protected` | `Yes` for a TIPS, `No` otherwise | STRING | `inflation_index_security` |
  | `int_rate` | The [Coupon Rate](./DATA_DICTIONARY.md#coupon-rate) of a Note, Bond or TIPS | NUMBER | same name |
  | `investment_rate` | The high investment rate of a Bill | NUMBER | `high_investment_rate` |
  | `long_short_first_int_payment` | Long Or Short First Interest Payment | NUMBER | none |
  | `long_short_first_int_pmt_amt` | Long Or Short First Interest Payment Per Amount | INTEGER | none |
  | `low_discnt_margin` | Low Discount Margin | NUMBER | same name |
  | `low_discnt_margin_threshold` | Low Discount Margin Threshold | INTEGER | none |
  | `low_investment_rate` | Low Investment Rate | NUMBER | same name |
  | `low_price` | Low Price | NUMBER | same name |
  | `low_rate` | Low Rate | NUMBER | `low_discnt_rate` |
  | `low_rate_threshold` | Low Rate Threshold | INTEGER | none |
  | `low_yield` | Low Yield | NUMBER | same name |
  | `low_yield_threshold` | Low Yield Threshold | INTEGER | none |
  | `maturing_date` | Maturing Date | DATE | `mat_date` |
  | `maturing_securities_type` | Maturing Securities Type | STRING | none |
  | `max_comp_award` | Maximum Competitive Award | INTEGER | same name |
  | `max_noncomp_award` | Maximum Noncompetitive Award | INTEGER | same name |
  | `max_single_bid` | Maximum Recognized Bid At A Single Discount Margin | INTEGER | `max_single_bid` (reshaped) |
  | `max_recog_single_rate_bid` | Maximum Recognized Bid At A Single Rate | INTEGER | `max_single_bid` (reshaped) |
  | `max_recog_single_yield_bid` | Maximum Recognized Bid At A Single Yield | INTEGER | `max_single_bid` (reshaped) |
  | `med__discnt_margin` | Median Discount Margin | NUMBER | `avg_med_discnt_margin` (reshaped) |
  | `med__discnt_margin_threshold` | Median Discount Margin Threshold | INTEGER | none |
  | `med_rate` | Median Rate | NUMBER | `avg_med_discnt_rate` (reshaped) |
  | `med_rate_threshold` | Median Rate Threshold | INTEGER | none |
  | `med_yield` | Median Yield | NUMBER | `avg_med_yield` (reshaped) |
  | `med_yield_threshold` | Median Yield Threshold | INTEGER | none |
  | `min_strip_amt` | Minimum Amount Required For STRIPS | INTEGER | same name |
  | `min_bid_amt` | Minimum To Bid Amount | INTEGER | same name |
  | `min_to_issue_amt` | Minimum To Issue Amount | INTEGER | `min_to_issue` |
  | `multiples_to_bid_amt` | Multiple To Bid Amount | INTEGER | `multiples_to_bid` |
  | `multiples_to_issue_amt` | Multiple To Issue Amount | INTEGER | `multiples_to_issue` |
  | `nlp_exclusion_amt` | NLP Exclusion Amount | INTEGER | same name |
  | `nlp_reporting_threshold` | NLP Reporting Threshold | INTEGER | same name |
  | `noncomp_bids_accepted` | Noncompetitive Bids Accepted | STRING | `noncomp_tenders_accepted` |
  | `offering_amt` | The amount offered, in dollars | CURRENCY | same name |
  | `original_dated_date` | Original Dated Date | DATE | same name |
  | `original_issue_date` | The issue date of the original issue of a reopening | DATE | same name |
  | `original_security_term` | The term at the original issue | STRING | same name |
  | `high_price` | The high [Price](./DATA_DICTIONARY.md#price), per the face amount `price_per_amt` (100) | NUMBER | `price_per100`, `high_price` |
  | `pricing_method` | Pricing Method | STRING | `auction_format` |
  | `prim_deal_bids_accepted` | Primary Dealer Bids Accepted | STRING | none |
  | `prim_deal_comp_par_awarded` | The competitive par awarded to primary dealers | INTEGER | `primary_dealer_accepted` |
  | `prim_deal_comp_par_recog` | Primary Dealers Competitive Par Recognized | INTEGER | `primary_dealer_tendered` |
  | `prim_deal_inside` | Primary Dealers Inside Of Offering Amount | STRING | none |
  | `prim_deal_noncomp_par_awarded` | Primary Dealers Noncompetitive Par Awarded | INTEGER | none |
  | `prim_deal_noncomp_recog` | Primary Dealers Noncompetitive Par Recognized | INTEGER | none |
  | `private_holdings` | Private Holdings | INTEGER | `est_pub_held_mat_by_type_amt` |
  | `announcemtd_ref_cpi` | Reference CPI On Announcement Date | NUMBER | none |
  | `ref_cpi_on_issue_date` | The Ref CPI on the issue date | NUMBER | same name |
  | `ref_cpi_on_orig_dated_date` | The [Ref CPI](./DATA_DICTIONARY.md#ref-cpi) on the Dated Date of the original issue | NUMBER | `ref_cpi_on_dated_date` |
  | `reopening` | `Yes` or `No` | STRING | same name |
  | `retail_noncomp_par_recog` | Retail Noncompetitive Par Recognized | INTEGER | none |
  | `security_term` | The term of the security at this auction | STRING | same name |
  | `security_term_day` | Security Term Day | STRING | `security_term_day_month` (reshaped) |
  | `security_term_month` | Security Term Month | STRING | `security_term_day_month` (reshaped) |
  | `security_term_week` | Security Term Week | STRING | `security_term_week_year` (reshaped) |
  | `security_term_year` | Security Term Year | STRING | `security_term_week_year` (reshaped) |
  | `series` | Series | STRING | same name |
  | `soma_bids_accepted` | SOMA Bids Accepted | STRING | none |
  | `soma_holdings` | SOMA Holdings | INTEGER | same name |
  | `soma_inside_amt` | SOMA Inside Of Offering Amount | STRING | `soma_included` |
  | `soma_noncomp_par_awarded` | SOMA Noncompetitive Par Awarded | INTEGER | `noncomp_accepted`, `soma_accepted` (derived) |
  | `soma_noncomp_par_recog` | SOMA Noncompetitive Par Recognized | INTEGER | `soma_tendered` |
  | `spread` | Spread | NUMBER | same name |
  | `std_int_payment` | Standard Interest Payment | NUMBER | `std_int_payment_per1000` (reshaped) |
  | `std_int_payment_per_amt` | Standard Interest Payment Per Amount | INTEGER | `std_int_payment_per1000` (reshaped) |
  | `strippable` | Strippable | STRING | same name |
  | `subtot_comp_inside_awrd` | The competitive bids awarded inside the offering amount | INTEGER | `comp_accepted`, `noncomp_accepted` (derived) |
  | `subtot_comp_outside_awrd` | Subtotal Competitive Par Awarded Outside Of Offering Amount | INTEGER | none |
  | `subtot_comp_inside_recog` | Subtotal Competitive Par Recognized Inside Of Offering Amount | INTEGER | `comp_tendered` |
  | `subtot_comp_outside_recog` | Subtotal Competitive Par Recognized Outside Of Offering Amount | INTEGER | none |
  | `subtot_noncomp_inside_awrd` | Subtotal Noncompetitive Par Awarded Inside Of Offering Amount | INTEGER | none |
  | `subtot_noncomp_outside_awrd` | Subtotal Noncompetitive Par Awarded Outside Of Offering Amount | INTEGER | none |
  | `subtot_noncomp_inside_recog` | Subtotal Noncompetitive Par Recognized Inside Of Offering Amount | INTEGER | none |
  | `subtot_noncomp_outside_recog` | Subtotal Noncompetitive Par Recognized Outside Of Offering Amount | INTEGER | none |
  | `technique` | Technique | STRING | none |
  | `t_dir_bid_noncomp_recog` | Tentative Direct. Bidders Noncompetitive Par Recognized | INTEGER | none |
  | `t_fima_noncomp_par_recog` | Tentative FIMA Noncompetitive Par Recognized | INTEGER | none |
  | `t_indir_bid_noncomp_recog` | Tentative Indirect Bidders Noncompetitive Par Recognized | INTEGER | none |
  | `t_prim_dealer_noncomp_recog` | Tentative Primary Dealers Noncompetitive Par Recognized | INTEGER | none |
  | `t_retail_noncomp_par_recog` | Tentative Retail Noncompetitive Par Recognized | INTEGER | none |
  | `t_soma_noncomp_par_recog` | Tentative SOMA Noncompetitive Par Recognized | INTEGER | none |
  | `tsubtot_noncomp_inside_recog` | Tentative Subtotal Noncompetitive Par Recognized Inside Of Offering Amount | INTEGER | none |
  | `tsubtot_noncomp_outside_recog` | Tentative Subtotal Noncompetitive Par Recognized Outside Of Offering Amount | INTEGER | none |
  | `tiin_conversion_factor` | TIIN Conversion Factor | NUMBER | `tiin_conversion_factor_per1000` (reshaped) |
  | `tiin_convers_factor_per_amt` | TIIN Conversion Factor Per Amount | INTEGER | `tiin_conversion_factor_per1000` (reshaped) |
  | `total_mkt_amt_outstanding` | Total Marketable Amount Outstanding | INTEGER | none |
  | `total_par_inside_awarded` | Total Par Awarded Inside Of Offering Amount | INTEGER | none |
  | `total_par_outside_awarded` | Total Par Awarded Outside Of Offering Amount | INTEGER | none |
  | `total_par_inside_recog` | Total Par Recognized Inside Of Offering Amount | INTEGER | none |
  | `total_par_outside_recog` | Total Par Recognized Outside Of Offering Amount | INTEGER | none |
  | `retail_bids_accepted` | Treasury Retail Bids Accepted | STRING | `treas_retail_tenders_accepted` |
  | `retail_inside_amt` | Treasury Retail Inside Of Offering Amount | STRING | none |
  | `unadj_accrued_int` | Unadjusted Accrued Interest | NUMBER | `unadj_accrued_int_per1000` (reshaped) |
  | `unadj_price` | The price before the [Index Ratio](./DATA_DICTIONARY.md#index-ratio) applies | NUMBER | same name |

- <a id="s6"></a>**Yield history (S6)**, `history.json` = `{ @Symbol + { Timestamp + Yield } }`
  *R2 key `Treasuries/yields-history/history.json` ([View Preview](https://pub-ba11062b177640459f72e0a88d0261ae.r2.dev/Treasuries/yields-history/history.json)). One JSON object keyed by symbol, each value an array of `{ x, y }` points: `x` is the timestamp as `YYYYMMDDHHMMSS`, `y` the [Yield](#yield) as a number in percent. Each point is a closing value at daily resolution, at weekly resolution before the daily points begin and at quarterly resolution before the weekly points begin; [1.7 Update yield history](./1.7_Update_Yield_History.md) specifies the dating.*
- <a id="s7"></a>**Market quotes (S7)**, `MarketQuotes.csv` = `Download_Date + { type + @cusip + maturity + coupon + askPrice + ( bidPrice ) + ( adjAskPrice ) + ( adjBidPrice ) }`
  *R2 key `Treasuries/MarketQuotes.csv` ([View Preview](https://pub-ba11062b177640459f72e0a88d0261ae.r2.dev/Treasuries/MarketQuotes.csv)). The first line holds the [Download Date](#download-date) alone, `YYYY-MM-DD HH:MM` on a 24-hour Eastern clock, the second line is the header, and each line after it is one security: the Treasury and TIPS rows of [Market quotes source (E6)](#e6) in one file, told apart by `type`. A price that is not quoted is a blank cell.*

  | Column | Defined term |
  |---|---|
  | `type` | security type: `TIPS`, or `Treasury`, which includes STRIPS, told apart from Bill, Note and Bond by CUSIP root ([Treasury CUSIP Reference](./Treasury_CUSIP_Reference.md)) |
  | `cusip` | [CUSIP](#cusip) |
  | `maturity` | [Maturity Date](#maturity-date), `YYYY-MM-DD` |
  | `coupon` | [Coupon Rate](#coupon-rate), as a decimal |
  | `askPrice` | [Price](#price), [ask](#ask) side |
  | `bidPrice` | [Price](#price), [bid](#bid) side |
  | `adjAskPrice`, `adjBidPrice` | [Adjusted Ask Price / Adjusted Bid Price](#adjusted-price), TIPS only |

- <a id="s8"></a>**CPI (S8)**, `CPI.csv` = `{ @Year + @Period + PeriodName + NSA + SA }`
  *R2 key `bls/CPI.csv` ([View Preview](https://pub-ba11062b177640459f72e0a88d0261ae.r2.dev/bls/CPI.csv)). Header row first, then one row per month from January 1913, oldest row first. `NSA` is series `CUUR0000SA0` and `SA` is `CUSR0000SA0` of [BLS (E4)](#e4); `SA` is blank before January 1947. BLS collected no data for October 2025, so that month's `NSA` and `SA` are blank: the CPI is shown as BLS reported it, and [Calculate daily Ref CPI (1.13)](./1.13_Calculate_Daily_Ref_CPI.md) derives the number [31 CFR 356 Appendix B §I.B.4(iv)](./31_CFR_356_Definitions_And_Formulas.md) gives for it.*

  | Column | Defined term |
  |---|---|
  | `Year` | four-digit calendar year |
  | `Period` | BLS period code, `M01` for January |
  | `PeriodName` | the month's name |
  | `NSA` | [CPI-U NSA](#cpi-nsa) |
  | `SA` | [CPI-U SA](#cpi-sa) |

- <a id="s9"></a>**Tentative auction schedule (S9)**, `Tentative-Auction-Schedule.xml` = XML `{ AuctionCalendarDate: [ AuctionDate + SecurityTermWeekYear + SecurityType + ReOpeningIndicator + TIPS + FloatingRate + AnnouncementDate + SettlementDate ] }`
  *R2 key `Treasuries/Tentative-Auction-Schedule.xml` ([View Preview](https://pub-ba11062b177640459f72e0a88d0261ae.r2.dev/Treasuries/Tentative-Auction-Schedule.xml)). The XML [Treasury Tentative Auction Schedule (E14)](#e14) publishes, unchanged. `ReOpeningIndicator`, `TIPS` and `FloatingRate` are `Y` or `N`.*

- <a id="s11"></a>**Fund holdings (S11)**, `<TICKER>.csv` = `Metadata_Row + Holdings_Table + Total_Row`
  *R2 key `FundHoldings/<TICKER>.csv`. One file per fund ticker (VUSXX, VBIL, VTIP, VTP, RBIL, LTPZ, SCHP, XHLF, ICPI), the holdings of [Vanguard Advisors (E7)](#e7), [fminvest.com (E8)](#e8), [PIMCO (E9)](#e9), [Schwab Asset Management holdings export (E10)](#e10), [BondBloxx product-page holdings table (E11)](#e11) and [BlackRock iShares (E12)](#e12). The `FundHoldings/` prefix stands apart from `TIPS/` and `Treasuries/` because one fund's file holds TIPS and nominal rows together.*
  - *Metadata row: a header row and one data row, `Ticker`, `Fund Name`, `As of`, `Expense Ratio`, a blank column, `Holdings`, `30-Day SEC Yield` (`7-Day SEC Yield` for a money market fund).*
  - *Holdings table: a header row and one row per holding, `CUSIP`, `Description`, `Maturity Date`, `Coupon`, `% of Fund`, `Market Value`, `Ask Yield`, `SA Yield` and `SAO Yield` for a fund with TIPS holdings, `Term (w)` or `Term (y)`, `Duration (y)`.*
  - *Total row: no header; `Total / Wtd Avg` in `Description`.*

  *Column detail: [1.14 §File Layout](./1.14_Enrich_Fund_Holdings.md#file-layout).*

- <a id="s12"></a>**GSW curve parameters (S12)**, `GswTipsCurve.json` = `@date + beta0 + beta1 + beta2 + beta3 + tau1 + tau2`
  *R2 key `TIPS/GswTipsCurve.json` ([View Preview](https://pub-ba11062b177640459f72e0a88d0261ae.r2.dev/TIPS/GswTipsCurve.json)). The latest published row of the Federal Reserve's Gürkaynak-Sack-Wright fitted TIPS real yield curve (FEDS 2008-05) from [Federal Reserve FEDS 2008-05 (E13)](#e13): the six Svensson parameters and the observation date, nothing evaluated.*

  | Field | Defined term |
  |---|---|
  | `date` | observation date of the fitted curve, `YYYY-MM-DD` |
  | `beta0`–`beta3` | Svensson level, slope and two curvature coefficients, in percent |
  | `tau1`, `tau2` | Svensson decay parameters, in years |

- <a id="s13"></a>**Yield curves (S13)**, `YieldCurves.csv` = `{ [ Trade_Date | Settlement_Date ] + Source + Maturity } + { CUSIP + Source + ( Maturity ) + Term_y + Type + ( Coupon + Price ) + ( Ask + SA + SAO ) + ( Settlement_Date_SA_Factor + Naive_Maturity_SA_Factor + Maturity_SA_Factor + SA_Price_Factor + SA_Price ) + ( Spot + Spot_SA ) }`
  *R2 key `Treasuries/YieldCurves.csv` ([View Preview](https://pub-ba11062b177640459f72e0a88d0261ae.r2.dev/Treasuries/YieldCurves.csv)). The first four lines state the dates of each source in the first three columns, so that each date is in the `Maturity` column and formats as one: `Trade Date`, then the `Source`, then the [Trade Date](#trade-date), and likewise `Settlement Date` and the [Settlement Date](#settlement-date), for `FedInvest` and then for `Market`. The Trade Date of `Market` is its [Download Date](#download-date), `YYYY-MM-DD HH:MM` on a 24-hour Eastern clock; the other dates are `YYYY-MM-DD`. The fifth line is the header, then two kinds of row, general-purpose and spreadsheet-ready: the security rows in order of `Maturity`, `Coupon`, `CUSIP`, `Term (y)` and `Source`, so that the rows of one security are together, then the spot rows in order of `Type`, `Term (y)` and `Source`, so that the two sources are together at each term.*
  - *A **security row** is one priced security: every Bill, Note, Bond, STRIPS and TIPS, and on a `Market` row an Unclassified security, a [Market quotes (S7)](#s7) CUSIP root the [Treasury CUSIP Reference](./Treasury_CUSIP_Reference.md) does not recognise. A FedInvest-source row never has Type `Unclassified`: [1.1.2](./1.1_Download_FedInvest_Prices.md#select-prices) states its type directly.*
  - *A **spot row** is a fitted [Spot Yield Curve](#spot-yield-curves) evaluated at one term, with `CUSIP` = `Spot` and `Maturity` blank. There are three spot rows per term per `Source`, Type `Treasury`, `TIPS` and `BEI`. The terms are half-year steps from 0.5 across the union of the valid ranges of the three fits of that `Source`. A cell is blank where its fit is outside its valid range at that term or fails its sanity check (`shared/src/spot-curve.js#spotCurveFit`), and the rest of the row is kept.*

  | Column | Defined term |
  |---|---|
  | `CUSIP` | [CUSIP](#cusip) on a security row; `Spot` on a spot row; `Trade Date` or `Settlement Date` on a date line |
  | `Source` | `FedInvest` ([YieldsFromFedInvestPrices (S1)](#s1)) or `Market` ([Market quotes (S7)](#s7)) |
  | `Maturity` | [Maturity Date](#maturity-date), `YYYY-MM-DD`; blank on a spot row; the date itself on a date line |
  | `Term (y)` | [Term](#term): from the source's [Settlement Date](#settlement-date) to maturity on a security row, and the fitted curve's horizon from the same settlement date on a spot row |
  | `Type` | security row: `Bill`, `Note`, `Bond`, `STRIPS`, `TIPS` or `Unclassified`; spot row: `Treasury` (fitted nominal spot), `TIPS` (fitted TIPS spot) or `BEI` ([Breakeven Inflation](#breakeven-inflation) across terms) |
  | `Coupon` | [Coupon Rate](#coupon-rate), as a decimal; security rows only |
  | `Price` | the [Price](#price) the row's `Ask` is calculated from, unadjusted; security rows only |
  | `Ask` | [Yield](#yield) calculated from the row's price at its source's settlement date, as a decimal. The price of a FedInvest-source row is the one [1.1.2](./1.1_Download_FedInvest_Prices.md#select-prices) selects from the Buy, Sell and End of Day prices of [FedInvest (E1)](#e1), not an ask |
  | `SA` | [SA Yield](#sa-yield), as a decimal; TIPS security rows only |
  | `SAO` | [SAO Yield](#sao-yield), as a decimal; TIPS security rows only |
  | `Settlement Date SA Factor` | the [SA Factor](#sa-factor) for the source’s [Settlement Date](#settlement-date); TIPS security rows only |
  | `Naive Maturity SA Factor` | [Naive Maturity SA Factor](#naive-maturity-sa-factor); TIPS security rows only |
  | `Maturity SA Factor` | [Maturity SA Factor](#maturity-sa-factor), the one the `SA Price Factor` uses; TIPS security rows only |
  | `SA Price Factor` | [SA Price Factor](#sa-price-factor); TIPS security rows only |
  | `SA Price` | [SA Price](#sa-price), the price `SA` is the yield of; TIPS security rows only |
  | `Spot` | [Spot Yield](#spot-yield) on a spot row, as a decimal on the semi-annual bond-equivalent basis of `Ask`: fitted to the nominal Treasuries for Type `Treasury`, to the TIPS quoted prices for Type `TIPS`, and for Type `BEI` the nominal spot less the TIPS quoted spot |
  | `Spot SA` | Spot Yield fitted to the TIPS seasonally adjusted prices for Type `TIPS`; for Type `BEI` the nominal spot less the TIPS SA spot ([1.3.5 §Across terms](1.3.5_Calculate_Breakeven_Inflation.md#across-terms)); blank for Type `Treasury` |

- <a id="s14"></a>**Breakeven inflation (S14)**, `BreakevenInflation.csv` = `{ [ Trade_Date | Settlement_Date ] + Source + TIPS_Maturity } + { @TIPS_CUSIP + Source + TIPS_Maturity + TIPS_Coupon + TIPS_Ask + TIPS_SA + TIPS_SAO + Nominal_CUSIP + Nominal_Maturity + Nominal_Coupon + Nominal_Ask + Ask_BEI + SA_BEI + SAO_BEI }`
  *R2 key `Treasuries/BreakevenInflation.csv` ([View Preview](https://pub-ba11062b177640459f72e0a88d0261ae.r2.dev/Treasuries/BreakevenInflation.csv)). The first four lines state the dates of each source in the first three columns, so that each date is in the `TIPS Maturity` column and formats as one: `Trade Date`, then the `Source`, then the [Trade Date](#trade-date), and likewise `Settlement Date` and the [Settlement Date](#settlement-date), for `FedInvest` and then for `Market`. The Trade Date of `Market` is its [Download Date](#download-date), `YYYY-MM-DD HH:MM` on a 24-hour Eastern clock; the other dates are `YYYY-MM-DD`. The fifth line is the header, then one row per TIPS of `FedInvest` and then one per TIPS of `Market`, each group in order of `TIPS Maturity`: the [Breakeven Inflation](#breakeven-inflation) of its Ask, SA and SAO Yield against the yield of the nominal Treasury of the same `Source` nearest to it in maturity, the per security construction.*

  | Column | Defined term |
  |---|---|
  | `TIPS CUSIP`, `TIPS Maturity`, `TIPS Coupon`, `TIPS Ask`, `TIPS SA`, `TIPS SAO` | the `CUSIP`, `Maturity`, `Coupon`, `Ask`, `SA` and `SAO` of the TIPS security row of [Yield curves (S13)](#s13) of the `Source` |
  | `Source` | `FedInvest` or `Market`, the `Source` of the TIPS row and of its nominal Treasury, as `Source` in [Yield curves (S13)](#s13) |
  | `Nominal CUSIP` | [CUSIP](#cusip) of the nominal Treasury nearest in maturity to the TIPS |
  | `Nominal Maturity` | [Maturity Date](#maturity-date) of that nominal Treasury |
  | `Nominal Coupon` | [Coupon Rate](#coupon-rate) of that nominal Treasury, as a decimal |
  | `Nominal Ask` | [Yield](#yield) of that nominal Treasury, [ask](#ask) side, as a decimal |
  | `Ask BEI` | `Nominal Ask − TIPS Ask` |
  | `SA BEI` | `Nominal Ask − TIPS SA` |
  | `SAO BEI` | `Nominal Ask − TIPS SAO` |

- <a id="s15"></a>**Bid and ask spreads (S15)**, `BidAskSpreads.csv` = `{ [ Trade_Date | Settlement_Date ] + Maturity } + { @CUSIP + Maturity + Type + Coupon + Ask_Yield + Bid_Yield + Yield_Spread_bps + Ask_Price + Bid_Price + ( Adjusted_Ask_Price + Adjusted_Bid_Price ) + Price_Spread_pct }`
  *R2 key `Treasuries/BidAskSpreads.csv` ([View Preview](https://pub-ba11062b177640459f72e0a88d0261ae.r2.dev/Treasuries/BidAskSpreads.csv)). The first two lines state the dates of [Market quotes (S7)](#s7) in the first two columns, so that each date is in the `Maturity` column and formats as one: `Trade Date` and the [Trade Date](#trade-date), then `Settlement Date` and the [Settlement Date](#settlement-date). The Trade Date is the [Download Date](#download-date), `YYYY-MM-DD HH:MM` on a 24-hour Eastern clock; the Settlement Date is `YYYY-MM-DD`. The third line is the header, then one row per security in [Market quotes (S7)](#s7), the [Bid and Ask Spreads](#bid-and-ask-spreads) of each, in order of `Maturity`, `Coupon` and `CUSIP`. The source is always `Market`, so there is no source column.*

  | Column | Defined term |
  |---|---|
  | `CUSIP` | [CUSIP](#cusip) on a security row; `Trade Date` or `Settlement Date` on a date line |
  | `Maturity` | [Maturity Date](#maturity-date), `YYYY-MM-DD`; the date itself on a date line |
  | `Type` | `Bill`, `Note`, `Bond`, `STRIPS`, `TIPS` or `Unclassified`, as `Type` in [Yield curves (S13)](#s13) |
  | `Coupon` | [Coupon Rate](#coupon-rate), as a decimal |
  | `Ask Yield` | [Yield](#yield), [ask](#ask) side, as a decimal |
  | `Bid Yield` | [Yield](#yield), [bid](#bid) side, as a decimal |
  | `Yield Spread (bps)` | the yield spread of [Bid and Ask Spreads](#bid-and-ask-spreads), in basis points |
  | `Ask Price` | [Price](#price), ask side, unadjusted |
  | `Bid Price` | [Price](#price), bid side, unadjusted |
  | `Adjusted Ask Price`, `Adjusted Bid Price` | [Adjusted Ask Price / Adjusted Bid Price](#adjusted-price), TIPS only; the prices the price spread of a TIPS is calculated from |
  | `Price Spread %` | the price spread of [Bid and Ask Spreads](#bid-and-ask-spreads), as a percentage |

- <a id="s16"></a>**Bond holidays (S16)**, `BondHolidaysSifma.csv` = `{ Date + Holiday_Name }`
  *R2 key `misc/BondHolidaysSifma.csv` ([View Preview](https://pub-ba11062b177640459f72e0a88d0261ae.r2.dev/misc/BondHolidaysSifma.csv)). The weekday full closes of the US bond market that [SIFMA U.S. Holiday Recommendations (E17)](#e17) recommends, for every year it states, which is the eleven base US market holidays plus New Year's Day. A holiday SIFMA recommends only an early close for is not in it. No header row. `Date` is written as `"Weekday, Month D, YYYY"`. Backs the [Bond Holiday](#bond-holiday) term.*
- <a id="s18"></a>**Intraday archive (S18)**, `{YYYYMMDD}.json` = `@Symbol + @Date + { Feed: { TimeRange + { TradeTime + Close } } } + FetchedAtET`
  *R2 key `Treasuries/yields-history/intraday-raw/{symbol}/{YYYYMMDD}.json`. One immutable daily snapshot per symbol of the raw feeds [CNBC (E5)](#e5) served that day, and `FetchedAtET`, the wall-clock time the snapshot was taken.*
- <a id="s19"></a>**CPI release schedule (S19)**, `CpiReleaseSchedule.csv` = `{ Reference Month + @Release Date + Release Time }`
  *R2 key `bls/CpiReleaseSchedule.csv` ([View Preview](https://pub-ba11062b177640459f72e0a88d0261ae.r2.dev/bls/CpiReleaseSchedule.csv)). Header row first, then one row per release of the [Monthly CPI-U](#monthly-cpi-u) that [BLS (E4)](#e4) lists, ascending by `Release Date`. The store holds the latest schedule only: each write replaces the previous contents.*

  | Column | Defined term |
  |---|---|
  | `Reference Month` | the month the released [Monthly CPI-U](#monthly-cpi-u) is for, as [BLS (E4)](#e4) states it: `October 2026` |
  | `Release Date` | the date of the release, `YYYY-MM-DD` |
  | `Release Time` | the time of the release, as [BLS (E4)](#e4) states it: `08:30 AM` |
- <a id="s20"></a>**Taxation documents (S20)**, `TaxationOfTreasuries/docs/*.md` = `{ @Document + Text }`
  *The five documents of Taxation of Treasuries, each a markdown file in the repository, which holds them: Foundation, Treasury Bills, Notes & Bonds, TIPS OID Reference and Research Thread. `Text` is the markdown of the file. The app fetches a file by its relative path. No R2 key holds the store.*
- <a id="s21"></a><a id="deck-content"></a>**Deck content (S21)**, `Primer/content/deck.md` = [Deck Pages](#deck-pages)
  *The file of the Portal Primer that holds the order, the chapter, the title and the text of every page, held in the repository. No R2 key holds the store, and no job writes it.*
- <a id="s22"></a>**Yield curves snapshot (S22)**, `SeasonalAdjustments/data/YieldsSaSao.snapshot.csv` = `{ cusip + maturity + coupon + ask_yield + sa_yield + sao_yield }`
  *A copy of the Market TIPS security rows of [Yield curves (S13)](#s13), one row for each outstanding TIPS, held in the repository. No R2 key holds the store, and no job writes it. Each value is a decimal.*

  | Column | Defined term |
  |---|---|
  | `cusip` | the [CUSIP](#cusip) |
  | `maturity` | the [Maturity Date](#maturity-date) |
  | `coupon` | the [Coupon Rate](#coupon-rate) |
  | `ask_yield` | the [Yield](#yield), ask side |
  | `sa_yield` | the [SA Yield](#sa-yield) |
  | `sao_yield` | the [SAO Yield](#sao-yield) |
- <a id="s23"></a>**Ref CPI NSA and SA snapshot (S23)**, `SeasonalAdjustments/data/RefCpiNsaSa.snapshot.csv` = `{ @Ref_CPI_Date + Ref_CPI_NSA + Ref_CPI_SA + SA_Factor }`
  *A copy of [RefCPI (S3)](#s3), with its columns, held in the repository. No R2 key holds the store, and no job writes it.*
- <a id="s24"></a>**CMT rates (S24)**, `CmtRates.csv` = `{ @Date + ( 1_Mo + 1.5_Mo + 2_Mo + 3_Mo + 4_Mo + 6_Mo + 1_Yr + 2_Yr + 3_Yr + 5_Yr + 7_Yr + 10_Yr + 20_Yr + 30_Yr ) }`
  *R2 key `Treasuries/CmtRates.csv` ([View Preview](https://pub-ba11062b177640459f72e0a88d0261ae.r2.dev/Treasuries/CmtRates.csv)). Header row first, then one row per trading day from 1990-01-02, oldest row first. The columns are those of the table below, in that order. A rate that [Treasury Par Yield Curve Rates (E16)](#e16) does not state for the day is a blank cell. Each rate is a decimal: 4.65% is written `0.0465`.*

  | Column | Defined term |
  |---|---|
  | `Date` | the [Trade Date](#trade-date) of the rates, `YYYY-MM-DD` |
  | `1 Mo`, `1.5 Mo`, `2 Mo`, `3 Mo`, `4 Mo`, `6 Mo` | the [CMT](#cmt) at a maturity of 1, 1.5, 2, 3, 4 and 6 months |
  | `1 Yr`, `2 Yr`, `3 Yr`, `5 Yr`, `7 Yr`, `10 Yr`, `20 Yr`, `30 Yr` | the CMT at a maturity of 1, 2, 3, 5, 7, 10, 20 and 30 years |
- <a id="s25"></a>**R-CMT rates (S25)**, `RCmtRates.csv` = `{ @Date + ( 5_Yr + 7_Yr + 10_Yr + 20_Yr + 30_Yr ) }`
  *R2 key `TIPS/RCmtRates.csv` ([View Preview](https://pub-ba11062b177640459f72e0a88d0261ae.r2.dev/TIPS/RCmtRates.csv)). Header row first, then one row per trading day from 2003-01-02, oldest row first, laid out as [CMT rates (S24)](#s24). A rate that [Treasury Par Yield Curve Rates (E16)](#e16) does not state for the day is a blank cell. Each rate is a decimal.*

  | Column | Defined term |
  |---|---|
  | `Date` | the [Trade Date](#trade-date) of the rates, `YYYY-MM-DD` |
  | `5 Yr`, `7 Yr`, `10 Yr`, `20 Yr`, `30 Yr` | the [R-CMT](#r-cmt) at a maturity of 5, 7, 10, 20 and 30 years |

- <a id="s26"></a>**FedInvestPriceYieldHistory (S26)**, `FedInvestPriceYieldHistory.json` = `{ @Settlement_Date + { @cusip + type + maturity + coupon + priceBuy + priceSell + priceEod + yieldBuy + yieldSell + yieldEod } }`
  *R2 key `Treasuries/FedInvestPriceYieldHistory.json`. One JSON object with two members. `columns` lists the column names of the table below, in the order of the values of a security. `days` is an object keyed by the [Settlement Date](#settlement-date) of the prices, `YYYY-MM-DD`, the date [FedInvest (E1)](#e1) states its prices are for (T+0), in ascending order; each key holds one list of values for each security of the four types of [YieldsFromFedInvestPrices (S1)](#s1) that E1 priced on that date. A date has one entry, and a later write of the same date replaces it. The `price` of a security in S1 is the first of `priceBuy`, `priceSell` and `priceEod` that is not `null`, and its `yield` is the yield of that price.*

  | Column | Defined term |
  |---|---|
  | `type` | security type, as [FedInvest (E1)](#e1) states it, the same four values as `type` in [YieldsFromFedInvestPrices (S1)](#s1) |
  | `cusip` | [CUSIP](#cusip) |
  | `maturity` | [Maturity Date](#maturity-date), `YYYY-MM-DD` |
  | `coupon` | [Coupon Rate](#coupon-rate), as a decimal |
  | `priceBuy`, `priceSell`, `priceEod` | the `BUY`, `SELL` and `END OF DAY` [Price](#price) of E1; `null` where E1 states none or zero |
  | `yieldBuy`, `yieldSell`, `yieldEod` | the [Yield](#yield) of each of those prices at the Settlement Date, as a decimal to 8 places: real for a TIPS, nominal for every other security; `null` where the price is `null` |

- <a id="r2-read-access"></a>**R2 Read Access** = `{ @Allowed_Origin }`
  *Every app reads the bucket by a browser `fetch()` from `pub-ba11062b177640459f72e0a88d0261ae.r2.dev`. A browser rejects a cross-origin read from a bucket that has no CORS policy, and a bucket has none until one is configured. The policy of this bucket is set in the Cloudflare dashboard (R2, the bucket, Settings, CORS Policy), and no file in this repository manages it. It allows three origins, each matched literally:*
  - *`http://localhost:8080`, the dev server on the primary checkout.*
  - *`http://localhost:8081`, the dev server on a worktree.*
  - *`https://aerokam.github.io`, production.*

  *Measured 2026-10-26 by sending each origin in an `Origin` header and reading `Access-Control-Allow-Origin`: the three origins above are echoed, and `http://127.0.0.1:8080` and `http://localhost:8082` receive no header. A page served from any other origin, `127.0.0.1` and any other `localhost` port included, fails every R2 read. Pages are served from `localhost`, never `127.0.0.1`. A third concurrent dev server needs its origin added to the policy first.*

---

<a id="3.0-data-elements-primitives"></a>
## 3.0 Data Elements (Primitives)

<a id="cusip"></a>
### CUSIP
`CUSIP` = *9-character unique identifier for a Treasury security*

<a id="quantity"></a>
### Quantity
`Quantity` = *Integer number of $1,000 par units held (e.g., 50 = $50,000 par)*

<a id="par"></a>
<a id="par-value"></a>
<a id="par-value-nominal"></a>
### Par
`Par` = *The stated value of a security at original issuance, the "par amount" of [31 CFR 356.2](./31_CFR_356_Definitions_And_Formulas.md). It applies to any amount of securities and not to one security: an auction states its offering, bids and awards in par, and a holding has a par of its [Quantity](#quantity) × $1,000, so a Quantity of 50 has a par of $50,000. A [Price](#price) is expressed as a percentage of par: a price of 98 is 98% of par, which is $980 for a par of $1,000. For a TIPS, par excludes the inflation adjustment, so it stays at $1,000 per TIPS while the [Inflation-Adjusted Principal](#inflation-adjusted-principal) changes.*

<a id="face-value"></a>
### Face Value
`Face_Value` = *A synonym of [Par](#par), used in different contexts.*

<a id="price"></a>
<a id="clean-price"></a>
### Price
`Price` = *Market value expressed as a percentage of par: a price of 98 is 98% of par, which is $980 for a par of $1,000. A price is unadjusted, before inflation adjustment, unless qualified (see [Adjusted Price](#adjusted-price)). By convention, "price" means this clean price — excluding accrued interest — unless dirty price is named explicitly, though dirty price (clean price plus accrued interest) is rarely invoked for a TIPS in practice, since the accrued interest on a TIPS is itself inflation-adjusted. Canty (2009) formal notation for the clean price: CP. Canty's "dirty price" (DP) is a different quantity from that market-convention sense, unrelated to accrued interest: `DP = CP × Index Ratio`, the [Adjusted Price](#adjusted-price) of a TIPS.*

<a id="adjusted-price"></a>
<a id="adjusted-ask-price"></a>
<a id="adjusted-bid-price"></a>
### Adjusted Price
`Adjusted_Price` = `Price × Index_Ratio` *A TIPS only. The Adjusted Ask Price is the ask [Price](#price) so adjusted and the Adjusted Bid Price the bid Price, as [Market quotes (S7)](#s7) states them in its `adjAskPrice` and `adjBidPrice` columns.*

<a id="accrued-interest-nominal"></a>
### Accrued Interest (Nominal)
`Accrued_Interest_Nominal` = `(Coupon_Rate / 2 × 1,000) × (A / E)` *Interest owed to the seller since the last coupon date, per $1,000 par — Actual/Actual day count: A = days since last coupon date, E = days in the current coupon period. A = 0 on a coupon date, because the coupon paid that day is the seller’s. NOT a flat half-coupon. For TIPS, index-ratio adjusted: see [Accrued Interest (Adjusted)](#accrued-interest-adjusted).*

<a id="settlement-date"></a>
### Settlement Date
`Settlement_Date` = *The date on which a bond trade is settled. Standard system logic: [ Trade_Date + 1 Bond Trading Day (T+1) | Manual_Override ]. T+1 excludes weekends and US bond market holidays (source: BondHolidaysSifma.csv).*

*Each source’s settlement date is determined once, by the process that assigns it:*

- *Market quotes ([S7](#s7)): the [Download Date](#download-date) plus one bond trading day (T+1), in [1.3.1.5 Determine settlement date](1.3.1_Parse_Sources_And_Calculate_Yields.md#determine-settlement-date).*
- *YieldsFromFedInvestPrices ([S1](#s1)): the date FedInvest states its prices are for (T+0), in [1.1.1 Determine settlement date](./1.1_Download_FedInvest_Prices.md#determine-settlement-date), where the basis for T+0 is recorded.*
- *TIPS Reference: the Settlement Date of its quotes until the user selects another, the Manual_Override ([6.2](../TipsReference/knowledge/6.2_Calculate_Index_Ratios_And_Coupons.md#settlement-date)).*
- *[CMT rates (S24)](#s24) and [R-CMT rates (S25)](#s25): the `Date` of the rates plus one bond trading day (T+1), past any Bond Holiday, in [Read yield curve data sets (3.1)](../YieldCurves/knowledge/3.1_Read_Yield_Curve_Data_Sets.md).*

<a id="download-date"></a>
### Download Date
`Download_Date` = *The date and time of the run of [Download market quotes (1.2)](./1.2_Download_Market_Quotes.md) that wrote [Market quotes (S7)](#s7), on the Eastern clock, stated on the first line of [Market quotes (S7)](#s7) as `YYYY-MM-DD HH:MM`. It is the trade date from which the [Settlement Date](#settlement-date) of the quotes in the file is counted.*

<a id="trade-date"></a>
### Trade Date
`Trade_Date` = *The date on which a bond trade is made, from which its [Settlement Date](#settlement-date) is counted. For [Market quotes (S7)](#s7) it is the [Download Date](#download-date), which also states the time of the run; for [YieldsFromFedInvestPrices (S1)](#s1), the date FedInvest states its prices are for, which is also their Settlement Date (T+0). For [CMT rates (S24)](#s24) and [R-CMT rates (S25)](#s25) it is the `Date` of the rates.*

<a id="acquisition-date"></a>
### Acquisition Date
`Acquisition_Date` = *The [Settlement Date](#settlement-date) of the purchase by which a holder acquired a security, the first day the holder holds it. It is never the [Trade Date](#trade-date): a purchase traded on 2024-06-13 and settled on 2024-06-14 has an Acquisition Date of 2024-06-14.*

<a id="disposition-date"></a>
### Disposition Date
`Disposition_Date` = *The date a holder stops holding a security: its [Maturity Date](#maturity-date) when it is held to maturity, or the [Settlement Date](#settlement-date) of its sale. It is never the [Trade Date](#trade-date) of the sale.*

<a id="start-date"></a>
### Start Date
`Start_Date` = *The first day of the period for which an [OID](#oid) is calculated: the [Acquisition Date](#acquisition-date) for a TIPS acquired in the tax year, and January 1 of the tax year for a TIPS acquired in an earlier year, which [IRS Publication 1212](https://www.irs.gov/publications/p1212) states as the first day on which the holder held the debt instrument during the tax year.*

<a id="end-date"></a>
### End Date
`End_Date` = *The last day of the period for which an [OID](#oid) is calculated: January 1 of the year after the tax year for a TIPS held at the end of the tax year, as [IRS Publication 1212](https://www.irs.gov/publications/p1212) states, and the [Disposition Date](#disposition-date) for a TIPS sold or matured during the tax year.*

<a id="bond-holiday"></a>
### Bond Holiday
`Bond_Holiday` = *A weekday on which the US bond market is closed, from the SIFMA holiday schedule in `misc/BondHolidaysSifma.csv`. It is not a bond trading day, so T+1 settlement passes over it.*

<a id="maturity-date"></a>
### Maturity Date
`Maturity_Date` = *Date on which principal is repaid to the bondholder*

<a id="term"></a>
<a id="years-to-maturity"></a>
### Term
`Term` = *The length of the period from a stated date to a security's [Maturity Date](#maturity-date), in years. **Years to maturity** is the same measure. Below one year the denominator is the actual number of days in the year beginning at the stated date, 365 or 366; from one year the denominator is 365.25, the average calendar year, so that a term spanning several years does not move with the placement of a single leap day. `shared/src/bond-math.js#termYears` is the one implementation.*

*The use names the date the period runs from. A price, a yield and every point on a [Yield Curve](#yield-curve) are stated at a [Settlement Date](#settlement-date), so a term stated alongside them runs from that settlement date, and not from the date the figure is read: the same prices then give the same term at every reading. Measured from the [Dated Date](#dated-date) instead, the same period is the term the security was issued for, which is what [TIPS reference data (S2)](#s2) records and what names a 10-Year Note.*

<a id="duration"></a>
### Duration
`Duration` = *The weighted-average time to a bond's remaining cash flows, in years, each cash flow weighted by its present value — Macaulay duration. `shared/src/bond-math.js#calculateDuration` is the one implementation. `calculateMDuration` divides it by `(1 + yield / 2)` for Modified Duration, the approximate percent price change per percentage point of yield. For a zero-coupon security, whose only cash flow is its principal at maturity, Duration equals [Term](#term) exactly.*

*[Duration Matching](#duration-matching) (TipsLadderManager) uses Modified Duration throughout, not Macaulay — see that entry, not this one, for how it is used there.*

<a id="dated-date"></a>
### Dated Date
`Dated_Date` = *For a TIPS, the 15th of the month of issue, and the date inflation indexation is stated relative to: the [Index Ratio](#index-ratio) is 1.00000 on the dated date, because the [Ref CPI](#ref-cpi) of that date is the ratio’s denominator. The issue date is the last business day of the month, so for a TIPS the dated date and the issue date never coincide.*

For nominal Treasuries, 31 CFR §356.2 applies: *"Dated date means the date from which interest accrues for notes and bonds. The dated date and issue date are usually the same."* That sense governs auction accrued interest. For TIPS the reg’s exception is the rule, the dated date always falling before the issue date.

<a id="original-issue-date"></a>
### Original Issue Date
`Original_Issue_Date` = *For a TIPS, the issue date of its first auction, the date [31 CFR 356](./31_CFR_356_Definitions_And_Formulas.md) names in its definition of the [Index Ratio](#index-ratio). It is the earliest date a holder can hold the TIPS, and the [Acquisition Date](#acquisition-date) of a holder who bought it at that auction or on a when-issued basis. Each reopening of the TIPS has an issue date, which this term does not state.*

<a id="coupon-rate"></a>
### Coupon Rate
`Coupon_Rate` = *Fixed annual interest rate paid by the security, expressed as a decimal*

<a id="yield"></a>
### Yield
`Yield` = *Yield-to-Maturity (YTM): the discount rate equating present value of all future cash flows to the current price. Computed with Actual/Actual day count, semi-annual compounding (Excel `YIELD(settlement, maturity, rate, pr, redemption, 2, 1)` convention) for every coupon-bearing security regardless of remaining time to maturity — frequency is always 2, never a separate near-maturity simple-discounting case. Zero-coupon Treasury Bills are the one exception: priced via the simple investment-rate convention (`365/days-to-maturity`), since they have no coupon schedule to apply frequency/day-count to in the first place.*

<a id="yield-curve"></a>
### Yield Curve
`Yield_Curve` = *A plot of yield against term or maturity.*

<a id="spot-yield"></a>
<a id="zero-coupon-yield"></a>
### Spot Yield
`Spot_Yield` = *`z(t)`, the rate applying to a single cash flow at horizon `t`. Also **zero-coupon yield**: a security paying one cash flow and nothing before it earns exactly this rate, which is where the second name comes from. Distinct from [Yield](#yield), which applies one rate to every cash flow of a coupon-bearing security regardless of when it falls.*

<a id="par-yield"></a>
### Par Yield
`Par_Yield` = *The coupon rate at which a security of maturity `t` prices at par, given the [Spot Yield](#spot-yield) curve.*

<a id="cmt"></a>
<a id="constant-maturity-treasury"></a>
### Constant Maturity Treasury (CMT)
`CMT` = *A [Par Yield](#par-yield) of the nominal Treasury par yield curve, read at a fixed maturity. [Treasury Par Yield Curve Rates (E16)](#e16) states it: "These rates are commonly referred to as "Constant Maturity Treasury" rates, or CMTs." The fixed maturities are 1, 1.5, 2, 3, 4 and 6 months and 1, 2, 3, 5, 7, 10, 20 and 30 years. The source states that the curve is based on bid-side quotations for the most recently auctioned Treasury securities, obtained by the Federal Reserve Bank of New York at or near 3:30 PM each trading day. A CMT is stated for a [Trade Date](#trade-date) and has no [CUSIP](#cusip) and no [Maturity Date](#maturity-date).*

<a id="r-cmt"></a>
### Real Constant Maturity Treasury (R-CMT)
`R-CMT` = *The [CMT](#cmt) of the TIPS par real yield curve. [Treasury Par Yield Curve Rates (E16)](#e16) states it: "These rates are commonly referred to as "Real Constant Maturity Treasury" rates, or R-CMTs." The fixed maturities are 5, 7, 10, 20 and 30 years. It is a par real yield, and is not adjusted for seasonality.*

<a id="forward-rate"></a>
### Forward Rate
`Forward_Rate` = *`f(t)`, the instantaneous rate implied for horizon `t` by the [Spot Yield](#spot-yield) curve.*

<a id="breakeven-inflation"></a>
<a id="bei"></a>
### Breakeven Inflation (BEI)
`Breakeven_Inflation` = *A nominal yield less a real yield. The difference is the inflation rate at which holding the nominal security and holding the TIPS return the same amount, hence the name.*

*Two constructions are in use and they do not give the same figure, so a breakeven is stated with the construction that produced it:*

- ***per security*** — *a TIPS yield subtracted from the yield of the nominal whose maturity is nearest to it. The pairing has no distance limit, so where nominal maturities are sparse the two yields are for different terms (specified in [Calculate breakeven inflation (1.3.5)](1.3.5_Calculate_Breakeven_Inflation.md#breakeven-inflation), and in [Render breakeven inflation (2.7)](../YieldsMonitor/knowledge/2.7_Render_Breakeven_Inflation.md) for Yields Monitor).*
- ***across terms*** — *the fitted real [Spot Yield](#spot-yield) curve subtracted from the fitted nominal one, read at the same term. No pairing is involved.*
- ***CMT*** — *the [R-CMT](#r-cmt) subtracted from the [CMT](#cmt) of the same trade date at the same maturity, at each maturity of 5, 7, 10, 20 and 30 years that both are stated for. No pairing is involved.*

<a id="inflation-compensation"></a>
### Inflation Compensation
`Inflation_Compensation` = *The Federal Reserve’s name for [Breakeven Inflation](#breakeven-inflation), used in the Gürkaynak-Sack-Wright work ([GSW curve parameters (S12)](#s12)). The same quantity, and a synonym rather than a second definition. It is not expected inflation alone: it also contains an inflation risk premium and a TIPS liquidity premium.*

<a id="ask"></a>
<a id="bid"></a>
### Ask / Bid
`Ask` = *The price or yield at which a security may be bought; the side a buyer transacts on.*
`Bid` = *The price or yield at which a security may be sold.*
*Broker quote files carry both ([Market quotes (S7)](#s7)).*

<a id="tips"></a>
### TIPS
`TIPS` = *Treasury Inflation-Protected Securities: marketable U.S. Treasury securities whose principal is adjusted by changes in the Consumer Price Index (CPI-U NSA). Issued as notes (2–10y) or bonds (30y).*

<a id="treasury-bill"></a>
### Treasury Bill
`Treasury_Bill` = *U.S. Treasury security with original maturity ≤ 1 year. Issued at a discount; no coupon. Typical maturities: 4-Week, 8-Week, 13-Week, 17-Week, 26-Week, 52-Week.*

<a id="treasury-note"></a>
### Treasury Note
`Treasury_Note` = *U.S. Treasury security with original maturity of 2–10 years. Pays semi-annual coupons. Typical maturities: 2, 3, 5, 7, 10 Year.*

<a id="treasury-bond"></a>
### Treasury Bond
`Treasury_Bond` = *U.S. Treasury security with original maturity > 10 years. Pays semi-annual coupons. Typical maturities: 20, 30 Year.*

<a id="cpi-nsa"></a>
### CPI-U NSA
`CPI_NSA` = *Consumer Price Index for All Urban Consumers, Not Seasonally Adjusted (BLS series `CUUR0000SA0`, FRED `CPIAUCNS`). The reference index used for TIPS principal adjustments per 31 CFR § 356.*

<a id="cpi-sa"></a>
### CPI-U SA
`CPI_SA` = *Consumer Price Index for All Urban Consumers, Seasonally Adjusted (BLS series `CUSR0000SA0`, FRED `CPIAUCSL`). BLS removes the recurring seasonal pattern from CPI-U NSA with the X-13ARIMA-SEATS method; the seasonal factors are recalculated each February with the January release, revising the prior five years of seasonally adjusted data.*

<a id="cpi-change-p2p"></a>
### CPI Change (Point-to-Point)
`CPI_Change_P2P` = `(CPI[end] / CPI[start] − 1) × 100` *Total percent change in CPI between two user-specified dates*

<a id="cpi-change-yoy"></a>
### CPI Change (Year-over-Year)
`CPI_Change_YoY` = `(CPI[t] / CPI[t − 12 months] − 1) × 100` *Annual inflation rate: percent change vs. same month prior year*

<a id="cpi-change-mom"></a>
### CPI Change (Month-over-Month)
`CPI_Change_MoM` = `(CPI[t] / CPI[t − 1 month] − 1) × 100` *Monthly inflation rate: percent change vs. prior month*

<a id="rolling-cpi-change"></a>
### Rolling CPI Change
`Rolling_CPI_Change` = `(CPI[t] / CPI[t − N months] − 1) × 100` for each t *Continuous series of trailing N-month total percent change. N is user-specified.*

<a id="cpi-cagr"></a>
### CPI CAGR
`CPI_CAGR` = `((CPI[end] / CPI[start])^(12 / N_months) − 1) × 100` *Compound Annual Growth Rate over N months. Annualizes the point-to-point change.*

---

<a id="4.0-financial-composites-formulas"></a>
## 4.0 Financial Composites & Formulas

**TIPS Elements**

<a id="ref-cpi"></a>
### Ref CPI
`Ref_CPI` = *Daily interpolated Consumer Price Index (CPI-U NSA) value used for TIPS calculations. Authority: 31 CFR § 356 Appendix B.* One value per **specific calendar day** (not "nearest" — see lookup rule below).
- **Dated:** `Ref_CPI_dated` — Reference CPI on the TIPS [Dated Date](#dated-date) (constant for the bond's lifetime). Carried as `datedDateRefCpi` in [TIPS reference data (S2)](#s2). **Dated date Ref CPI** is the term, matching the Treasury FiscalData field it is sourced from (`ref_cpi_on_dated_date`). *Base CPI* was the earlier name and is retired.
- **Settle:** `Ref_CPI_settle` — Reference CPI on the Settlement Date, the [Settlement Ref CPI](#settlement-ref-cpi)

**Ref is short for Reference**, everywhere in these apps and in Treasury’s field names. *Ref CPI* and *Reference CPI* are the same term, as are *dated date Ref CPI* and *dated date reference CPI*; the short form is the one to write.

**Two derivations — calculated is what every app reads, retrieved is the check:**
- **Calculated:** 31 CFR App. B interpolation of the monthly CPI-U NSA and SA series ([CPI (S8)](#s8)) → `RefCPI.csv` ([RefCPI (S3)](#s3)), written as soon as BLS publishes a month by [Calculate daily Ref CPI (1.13)](./1.13_Calculate_Daily_Ref_CPI.md). **All apps use this.** The series ends on the first of the month three months after the latest month of CPI, the CPI-U NSA of that month read as it is, with no interpolation, as [Calculate TIPS OID (8.2)](../TaxationOfTreasuries/knowledge/8.2_Calculate_Tips_Oid.md) uses it.
- **Retrieved (the check):** TreasuryDirect SecIndex ([TreasuryDirect SecIndex (E2)](#e2)). [Check daily Ref CPI (1.17)](./1.17_Check_Daily_Ref_CPI.md) compares it with [RefCPI (S3)](#s3) after it publishes, and reports any date that differs. The retrieved and calculated NSA series **must agree** (verified by that run and by test).

**Seasonally adjusted daily Ref CPI is a calculated construct — the *only* source, never a fallback.** BLS publishes **monthly** CPI-SA alongside CPI-NSA, but there is **no official daily SA Ref CPI**: App. B daily interpolation officially applies to **NSA only**, because NSA is what drives TIPS inflation accrual. The daily **SA Ref CPI** and **`SA_Factor`** (`RefCPI.csv`, [RefCPI (S3)](#s3)) were devised here for seasonal yield comparison, so they are **necessarily calculated** and must always be produced. The App. B interpolation is defined once in `shared/src/ref-cpi.js` and applied to both series (NSA and SA); the math is shared, but SA production is never removed.

**Lookup rule:** exact entry for the requested date; `null` if the date is **outside the published range** (before the series starts or past the last published day). The series carries one row per calendar day, so within range there is always an exact match — there is no "snap to an earlier date."

**Single implementation:** all Ref CPI logic (retrieve-lookup, calc-fallback, index ratio) lives once in `shared/src/ref-cpi.js`; every app imports it. No per-app copies.

<a id="index-ratio"></a>
### Index Ratio
`Index_Ratio` = `Ref_CPI_settle / Ref_CPI_dated`

*Treasury truncates the Index Ratio to six decimal places and rounds it to five in every calculation it makes ([31 CFR 356 Appendix B](./31_CFR_356_Definitions_And_Formulas.md)), so every amount that depends on Treasury uses it so rounded: the [Inflation-Adjusted Principal](#inflation-adjusted-principal), the principal and interest payments, and, by inference, the [Accrued Interest (Adjusted)](#accrued-interest-adjusted). Brokers do not round it in the adjusted prices they state, so the [Adjusted Price](#adjusted-price) and the [Cost per TIPS](#cost-per-tips) use it unrounded.*

<a id="inflation-adjusted-principal"></a>
### Inflation-Adjusted Principal
`Inflation_Adjusted_Principal` = `Par × Index_Ratio` *The Index Ratio truncated to six decimal places, then rounded to five, as [31 CFR 356 Appendix B](./31_CFR_356_Definitions_And_Formulas.md) states for the principal and interest payments Treasury calculates). A TIPS is redeemed at maturity at its Inflation-Adjusted Principal or at its [Par](#par), whichever is greater ([31 CFR 356 §356.5](./31_CFR_356_Definitions_And_Formulas.md).*

<a id="oid"></a>
### OID
`OID` = `Par × (Index_Ratio_at_End_Date − Index_Ratio_at_Start_Date)` *Original issue discount of a [TIPS](#tips): its inflation adjustment over the period from a [Start Date](#start-date) to an [End Date](#end-date), which Form 1099-OID Box 8 reports for a tax year. The [Index Ratio](#index-ratio) of each date is not rounded, as a broker does not round it, unless the calculation states that it is rounded as Treasury rounds it. A negative OID is a deflation adjustment. The reporting rule is in [TIPS OID Tax Reference, Box 8](../TaxationOfTreasuries/docs/TIPS_OID_Tax_Reference.md#box-8-oid-annual-inflation-accrual).*


<a id="annual-interest-real"></a>
### Annual Interest (Real)
`Annual_Interest_Real` = `Par × Coupon_Rate` *Coupon applied to the fixed par — constant in real terms*

<a id="annual-interest-nominal"></a>
### Annual Interest (Nominal)
`Annual_Interest_Nominal` = `Inflation_Adjusted_Principal × Coupon_Rate` *Coupon applied to inflation-adjusted principal*

<a id="pi"></a>
### P+I
`P+I` = *Principal + Last-Year Interest: the combined cash flow a [Funded Year](#funded-year) receives from the securities maturing in it, being their principal together with their [Last-Year Interest](#last-year-interest).*

<a id="pi-per-tips"></a>
### P+I per TIPS
`P+I_per_TIPS` = `Inflation_Adjusted_Principal + (Annual_Interest_Nominal × [0.5 | 1.0])` *Total inflation-adjusted cash flow in the maturity year. See TIPS_Basics.md for half-year rule.*

<a id="cost-per-tips"></a>
### Cost per TIPS
`Cost_per_TIPS` = `(Price / 100) × Index_Ratio × 1000` *Nominal cost to purchase one $1,000 par unit*

<a id="accrued-interest-adjusted"></a>
### Accrued Interest (Adjusted)
`Accrued_Interest_Adjusted` = `Accrued_Interest_Nominal × Index_Ratio` *Index-ratio-adjusted accrued interest per TIPS, real dollars, with the Index Ratio truncated to six decimal places and then rounded to five and the result rounded to five decimal places for $1,000 par, as [31 CFR 356 Appendix B](./31_CFR_356_Definitions_And_Formulas.md) §I.D.4 states for accrued interest — extends [Accrued Interest (Nominal)](#accrued-interest-nominal) the same way [Inflation-Adjusted Principal](#inflation-adjusted-principal) extends [Par Value (Nominal)](#par-value-nominal). See TIPS_Basics.md §Accrued Interest.*

---

**Ladder & Portfolio Elements**

<a id="bond-ladder"></a>
### Bond Ladder
`Bond_Ladder` = *A portfolio of securities with staggered maturities that produces a consistent cash flow at regular intervals. In these applications each rung is one calendar year. Specified in [1.0 Bond Ladders](../TipsLadderManager/knowledge/1.0_Bond_Ladders.md).*

<a id="tips-ladder"></a>
### TIPS Ladder
`TIPS_Ladder` = *A [Bond Ladder](#bond-ladder) built from TIPS, its targets and amounts stated in real terms: [DARA](#dara) and [ARA](#ara) take the place of [DAA](#daa) and [AA](#aa). Bond ladder is the generic term and carries no implication either way: a bond ladder may be built from nominal Treasuries or from TIPS. Specified in [2.0 TIPS Ladders](../TipsLadderManager/knowledge/2.0_TIPS_Ladders.md), which builds on 1.0.*

<a id="ladder"></a>
<a id="ladder-period"></a>
### Ladder
`Ladder` = *[Bond Ladder](#bond-ladder), or [TIPS Ladder](#tips-ladder) in a TIPS context. A TIPS ladder is a subset of bond ladders. A ladder runs from its first year to its last year, so "in the ladder" states the range without a separate term for it.*

<a id="maturity-year"></a>
### Maturity Year
`Maturity_Year` = *A calendar year in which outstanding TIPS mature. Maturity years are the superset from which [Funded Years](#funded-year) are drawn: a maturity year becomes a funded year when a [DARA](#dara) is specified for it.*

<a id="funded-year"></a>
### Funded Year
`Funded_Year` = *A [Maturity Year](#maturity-year) for which a [DARA](#dara) is specified, and for which total cash flow is calculated. A maturity year lying inside the [Ladder](#ladder) with no DARA specified is a **missing rung**, the ladder analogy holding: the step is absent. Term adopted from tipsladder.com, so that users moving between the two applications meet the same one.*

<a id="funded-year-tips"></a>
### Funded Year TIPS
`Funded_Year_TIPS` = *The TIPS that contribute to the [ARA](#ara) for a [Funded Year](#funded-year): the securities maturing in that year, whose principal at maturity applies toward it.*

<a id="rung"></a>
### Rung
`Rung` = *Synonym for [Funded Year](#funded-year). From the ladder metaphor: each rung is one calendar year (1.0 Bond Ladders §Bond Ladder Concepts).*


<a id="daa"></a>
### DAA
`DAA` = *Desired Annual Amount: target total cash flow for a funded year in nominal terms (generic bond ladders)*

<a id="aa"></a>
### AA
`AA` = *Annual Amount: actual cash flow produced for a funded year in nominal terms. May differ from DAA due to rounding.*

<a id="dara"></a>
### DARA
`DARA` = *Desired Annual Real Amount: target total cash flow for a funded year in real (inflation-adjusted) terms (TIPS ladders)*

<a id="ara"></a>
<a id="amount"></a>
### ARA
`ARA` = `Funded_PI + LMI + Same_Maturity_Excess_Interest` *Annual Real Amount: total real cash flow produced for a Funded Year*

Displayed as **Amount**, and as **Real Amount** where a fuller header fits. The header drops *Annual* because it applies to each funded year while the totals row beneath is not annual, and drops *Real* because every principal and interest value in a TIPS ladder is inflation-adjusted, so real is implied throughout. The Cost and Quantity headers drop *Annual* for the same reason.

<a id="lmi"></a>
### LMI
`LMI` = `Σ Annual_Interest_Real for TIPS maturing in years > Current_Year` *Later Maturity Interest: interest contributions to the current funded year from bonds maturing in future years*

<a id="same-maturity-excess-interest"></a>
<a id="same-year-excess-interest"></a>
### Same-Maturity Excess Interest
`Same_Maturity_Excess_Interest` = `Σ Annual_Interest_Real for excess TIPS maturing in Current_Year`
*[Excess TIPS](#excess-tips) ([Duration Matching](../TipsLadderManager/knowledge/2.0_TIPS_Ladders.md#duration-matching-brackets)) are ordinary bonds while held: the interest they pay counts toward the Amount of the year in which it is paid, whatever the month, and flows down into [LMI](#lmi) for every shorter-maturity year, as any other coupon does. Bracket excess covers [Gap Years](#gap-years), where 10-year TIPS have not yet been issued, and the [Cover Excess](#cover-excess) covers the Future 30Y years. Each is sold as the TIPS it stands in for are issued, so neither pays interest in its maturity year and this term is 0 for a [Bracket Year](#bracket-year) and for a [Cover Year](#cover-year) (2.0 §Future 30Y Simulated Outstanding TIPS). The funded year Amount of such a year counts its [Funded Year TIPS](#funded-year-tips) alone.*

<a id="pre-ladder-credit"></a>
<a id="pre-ladder-interest"></a>
### Pre-Ladder Interest (PLI)
`Pre_Ladder_Interest` = *Coupon interest earned on the ladder’s holdings in the years between settlement and the first funded year, credited to the earliest funded years until it is exhausted. Income arriving before the ladder starts paying out, which would otherwise go unused. Shown in the Amount popup as **Pre-ladder credit**, the share of it this funded year received. Enabled by the **Pre-ladder int.** control (2.0 §Pre-Ladder Interest).*

<a id="gap-years"></a>
### Gap Years
`Gap_Years` = *The maturity years after the longest-dated issued 10-year TIPS maturity year and before the upper bracket year (2040): the years in which no 10-year TIPS has yet been issued, 2037, 2038 and 2039 today. A year with no TIPS that is not above every issued 10-year TIPS maturity year is not a gap year; in particular a year before the first year that has a TIPS has no rung and is not a gap year. The 10-year qualifier carries the definition: a ladder whose last year runs past the longest-dated issued 30-year TIPS also contains years with no issued TIPS, and those are Future 30Y Rungs rather than gap years, covered by different holdings.*

<a id="synthetic-tips"></a>
### Synthetic TIPS
`Synthetic_TIPS` = *A theoretical TIPS constructed for a [Gap Year](#gap-years) or a Future 30Y rung, never purchased. For a gap year the yield is interpolated from the surrounding issued maturities; for a Future 30Y rung it comes from the longest issued 30-year maturity, since there is nothing above it to interpolate between. [Index Ratio](#index-ratio) taken as 1.00000; price computed from its yield and coupon.*

**The index ratio is an approximation.** A TIPS carries an index ratio of exactly 1.00000 on its [Dated Date](#dated-date), not on its issue date, and the two never coincide for a TIPS. A security modeled as issued today would therefore already be indexed by the days between them. 1.00000 is close enough for a rung that is never bought.

<a id="pass-1"></a>
### Pass 1
`Pass_1` = *The first of the two passes that size a ladder with [Gap Years](#gap-years) or Future 30Y years: it sizes the [Synthetic TIPS](#synthetic-tips) that stand in for those years, longest to shortest. The quantity of each Synthetic TIPS is sized from its [DARA](#dara) less incoming [LMI](#lmi), the same subtraction any [Funded Year](#funded-year) uses. The incoming LMI is the coupon of the actual TIPS above those years together with the coupon of the Synthetic TIPS already sized for longer years in the same pass. Its purpose is the average duration and the total cost of those years, which [Duration Matching](#duration-matching) uses; it sizes no holding. Specified in [2.0 TIPS Ladders](../TipsLadderManager/knowledge/2.0_TIPS_Ladders.md#two-pass-walkthrough).*

<a id="pass-2"></a>
### Pass 2
`Pass_2` = *The second pass: the sweep, longest to shortest, that sizes the [Funded Year](#funded-year) quantities of the ladder once [Pass 1](#pass-1) and [Duration Matching](#duration-matching) have fixed the [Excess TIPS](#excess-tips) quantities. The coupon on the excess is ordinary interest, credited to the excess's maturity year and, through [LMI](#lmi), to every shorter-maturity year. Specified in [2.0 TIPS Ladders](../TipsLadderManager/knowledge/2.0_TIPS_Ladders.md#two-pass-walkthrough).*

<a id="simulated-outstanding-future-30y-tips"></a>
<a id="simulated-future-30y-tips"></a>
### Simulated Outstanding Future 30Y TIPS
`Simulated_Outstanding_Future_30Y_TIPS` = *A [Synthetic TIPS](#synthetic-tips) of a Future 30Y year in [Pass 1](#pass-1), treated in [Pass 2](#pass-2) as outstanding in the year it is issued: the last trading day of February, 30 years before its maturity year. A TIPS maturing in February 2066, for example, is issued on the last trading day of February 2036. Its price, yield and coupon are those of the Synthetic TIPS from which it is converted in Pass 2. From its issue year it contributes its coupon to the [LMI](#lmi) of every earlier funded year: one coupon in the issue year, two in each later year. Buying it is modeled as a rebalance that sells enough [Cover Excess](#cover-excess) to duration-match the Synthetic TIPS not yet converted, measured on its issue date. The excess sold brings in more than the Simulated Outstanding Future 30Y TIPS cost, because the discount [Cover Excess](#cover-excess) rises toward par between issue dates; that [Net Cash](#net-cash) counts toward the funded year of the year it is delivered. **Simulated Future 30Y TIPS** is a synonym.*

<a id="simulated-outstanding-future-10y-tips"></a>
### Simulated Outstanding Future 10Y TIPS
`Simulated_Outstanding_Future_10Y_TIPS` = *A [Synthetic TIPS](#synthetic-tips) of a [Gap Year](#gap-years) in [Pass 1](#pass-1), treated in [Pass 2](#pass-2) as outstanding in the year it is issued: the last trading day of January, 10 years before its maturity year. A TIPS maturing in January 2039, for example, is issued on the last trading day of January 2029. Its price, yield and coupon are those of the Synthetic TIPS from which it is converted in Pass 2. From its issue year it contributes its coupon to the [LMI](#lmi) of every earlier funded year: one coupon in the issue year, two in each later year. Buying it is modeled as a rebalance that sells enough [Excess TIPS](#excess-tips) to duration-match the Synthetic TIPS not yet converted, measured on its issue date. The [Net Cash](#net-cash) of that rebalance counts toward the funded year of the year it is delivered.*

<a id="simulated-outstanding-tips"></a>
### Simulated Outstanding TIPS
`Simulated_Outstanding_TIPS` = *The [Simulated Outstanding Future 10Y TIPS](#simulated-outstanding-future-10y-tips) and the [Simulated Outstanding Future 30Y TIPS](#simulated-outstanding-future-30y-tips) together.*

<a id="bracket-year"></a>
### Bracket Year
`Bracket_Year` = *A maturity year holding TIPS dedicated to duration matching. The bracket years surround the [Gap Years](#gap-years) — lower bracket year, then the gap years, then the upper bracket year — which is where the name comes from.*

*A bracket year that is also a [Funded Year](#funded-year) holds [Funded Year TIPS](#funded-year-tips) alongside its [Excess TIPS](#excess-tips). A bracket year whose DARA is 0 holds excess TIPS alone.*

*Short forms: **lower bracket** and **upper bracket** where the context is clear, **lower bracket year** for the year, **lower bracket year TIPS** for the securities.*

<a id="bracket-year-tips"></a>
<a id="bracket-maturity"></a>
### Bracket Year TIPS
`Bracket_Year_TIPS` = *The specific TIPS in a [Bracket Year](#bracket-year). Each TIPS has a maturity date, so a bracket year may hold a January and a July maturity, and naming a bracket names the TIPS.*

<a id="excess-tips"></a>
### Excess TIPS
`Excess_TIPS` = *The TIPS a [Bracket Year](#bracket-year) holds for duration matching. The quantity follows from that bracket year’s [Bracket Weight](#bracket-weight), which the duration match determines. Named for the bracket year they serve: **excess lower bracket year TIPS**, **excess 2040 TIPS**. [Cover Excess](#cover-excess), the Excess TIPS held in a [Cover Year](#cover-year), is a subset of Excess TIPS.*

<a id="cover-year"></a>
### Cover Year
`Cover_Year` = *The Future 30Y counterpart of a [Bracket Year](#bracket-year). Future 30Y rungs lie beyond the longest-dated issued TIPS, so the maturity that would serve as their upper bracket has yet to be issued and the years covering them sit on one side only. They are called cover years for that reason, and their holdings are cover excess.*

<a id="bracket-weight"></a>
### Bracket Weight
`Bracket_Weight` = *The share of the [Gap Years](#gap-years)’ total cost carried by one [Bracket Year](#bracket-year). The weights across the bracket years sum to 1, solved so that the cost-weighted mean of the bracket year durations equals the average duration of the gap years:*

```
Σ (bracketWeight_b × bracketYearDuration_b) = average duration of the gap years
excessCost_b = gap total cost × bracketWeight_b
```

*A bracket year’s weight is what turns gap total cost into the cost of that bracket year’s [Excess TIPS](#excess-tips). Solved by `bracketWeights` / `bracketWeightsN` (`gap-math.js`); see 2.0 §2-Bracket Weights and §Retained Bracket Excess. Its Future 30Y counterpart is [Cover Weight](#cover-weight).*

<a id="outstanding-tips"></a>
<a id="ladder-eligible-tips"></a>
### Outstanding TIPS
`Outstanding_TIPS` = *A TIPS that has been issued and has not yet matured. A TIPS is issued on the last trading day of the month in which it is auctioned; between auction and issuance it exists in reference data but cannot be bought, so it is not yet outstanding and takes no part in ladder construction, rebalancing, or maturity selection. This is a property of the security, not of a mode: it applies identically to Build and Rebalance.*

<a id="active-lower-bracket"></a>
### Active Lower Bracket
`Active_Lower_Bracket` = *The most recently issued 10-year TIPS — the only [Bracket Maturity](#bracket-maturity) below the [Gap Years](#gap-years) a rebalance will **buy**. It absorbs whatever gap coverage the [Retained Bracket Excess](#retained-bracket-excess) does not supply, and it is the maturity used for lower bracket duration matching. Stated as a rule rather than a value because it advances as new TIPS are issued: it is whichever maturity currently satisfies the rule, not a fixed CUSIP or month.*

<a id="retained-lower-bracket"></a>
### Retained Lower Bracket
`Retained_Lower_Bracket` = *A [Bracket Maturity](#bracket-maturity) below the [Gap Years](#gap-years) older than the [Active Lower Bracket](#active-lower-bracket), still held and still carrying part of the duration match. It was used as the lower bracket at an earlier time and kept its excess when a later maturity took that role. Named alongside the active lower bracket: **retained lower** and **active lower** are the two lower brackets, while the excess held in the retained one is [Retained Bracket Excess](#retained-bracket-excess) — the bracket is the maturity, the excess is the holding.*

<a id="expected-excess"></a>
### Expected Excess
`Expected_Excess` = *The [Excess TIPS](#excess-tips) a candidate year would hold as the [Active Lower Bracket](#active-lower-bracket) of a ladder built when that year was the most recently issued 10-year TIPS. The [Gap Years](#gap-years) of that ladder are the years after the candidate year up to the year before the [Upper Bracket](#bracket-maturity) year, so an older candidate year has more gap years and a larger Expected Excess. It is the share of the cost of those gap years that the duration match puts in the candidate year (3.0 §Retained Maturities). A held year counts as holding Excess TIPS below the gap years, and so as a [Retained Lower Bracket](#retained-lower-bracket) when it is older than the Active Lower Bracket, only when its excess is more than one TIPS and reaches `RETAINED_BRACKET_MIN_SHARE` of its Expected Excess.*

<a id="retained-bracket-excess"></a>
### Retained Bracket Excess
`Retained_Bracket_Excess` = *Excess held in a [Bracket Maturity](#bracket-maturity) older than the [Active Lower Bracket](#active-lower-bracket), carried forward from a time when that maturity was itself the lower bracket. A rebalance **never increases** it. It is sold **only** when total lower bracket excess exceeds the duration-matched target, **oldest maturity first**, and only until the overage is absorbed. Any number of older maturities may accumulate as successive maturities become active — the count is not fixed, so the structure is never named by how many brackets it contains.*

<a id="available-cash"></a>
### Available Cash
`Available_Cash` = *Cash on hand applied toward the [ARA](#ara) of the earliest [Funded Years](#funded-year). Applied to the earliest funded year first and moving up the ladder until exhausted, so a year it covers in full needs no TIPS. Stated by the holder rather than detected: cash intended for reinvestment in the ladder is simply not entered (2.0 §Available Cash).*

<a id="net-cash"></a>
### Net Cash
`Net_Cash` = *The cash credit or debit left after a rebalance: the per-row cost deltas summed across the run. Negative when the rebalance buys more than it sells. Rebalance’s counterpart to [Total Cost](#total-cost). On the issue date of a [Simulated](#simulated) conversion it is the proceeds of the Excess TIPS sold less the cost of the Simulated Outstanding TIPS bought (2.0 §Gap Year Simulated Outstanding TIPS).*

<a id="total-cost"></a>
### Total Cost
`Total_Cost` = *The cost of every TIPS a build says to buy: the [Funded Year](#funded-year) rung holdings, together with the [Excess TIPS](#excess-tips) held in the [Bracket Years](#bracket-year) and the cover excess held in the [Cover Years](#cover-year). That excess is held to cover a missing gap years or the Future 30Y rungs rather than to fund the maturity year it falls in, so its principal applies toward duration matching while its coupon interest applies toward that year’s ARA (see [Same-Year Excess Interest](#same-year-excess-interest)). Build’s counterpart to [Net Cash](#net-cash).*

<a id="reference-date"></a>
### Reference Date
`Reference_Date` = *The date a calculation is stated relative to. Restating per-year amounts to a Ref CPI uses that Ref CPI’s date as the reference date (3.0 §DARA Reference Date). In the two specific contexts of auction accrued interest and TIPS indexation, the term is [Dated Date](#dated-date).*

<a id="last-year-interest"></a>
### Last-Year Interest
`Last_Year_Interest` = *Interest paid in a funded year by securities maturing in that year. Treasuries pay semiannually, so a January–June maturity pays one coupon in its final year and a July–December maturity pays two ([Bond Basics](./Bond_Basics.md), Last-Year Interest Payments).*

<a id="duration-matching"></a>
### Duration Matching
`Duration_Matching` = *Holding [Excess TIPS](#excess-tips) in the [Bracket Years](#bracket-year) that surround the [Gap Years](#gap-years), weighted by [Bracket Weight](#bracket-weight) so that the excess changes in value as the gap years would under a rate move. [Modified Duration](#duration) throughout (2.0 §Duration Matching). The Future 30Y [Cover Years](#cover-year) work the same way.*

<a id="gap-coverage"></a>
### Gap Coverage
`Gap_Coverage` = [ *[Duration Matching](#duration-matching)* | *[Use Current Excess](#use-current-excess)* ]
*How a rebalance covers the [Gap Years](#gap-years), chosen by the holder. Duration Matching is the default.*

<a id="use-current-excess"></a>
### Use Current Excess
`Use_Current_Excess` = *Keeping the [Excess TIPS](#excess-tips) held, in whatever maturity years they are, up to the Gap Total Cost, with no duration match (3.0 §Gap coverage).*

<a id="cover-year-tips"></a>
<a id="cover-maturity"></a>
### Cover Year TIPS
`Cover_Year_TIPS` = *The specific TIPS in a [Cover Year](#cover-year). The Future 30Y counterpart of [Bracket Year TIPS](#bracket-year-tips), and named the same way: naming a cover names the TIPS.*

<a id="cover-excess"></a>
### Cover Excess
`Cover_Excess` = *The [Excess TIPS](#excess-tips) held in a [Cover Year](#cover-year), a subset of Excess TIPS: the quantity follows from that cover year’s [Cover Weight](#cover-weight), which the duration match determines.*

<a id="cover-weight"></a>
### Cover Weight
`Cover_Weight` = *The share of the Future 30Y years’ total cost carried by one [Cover Year](#cover-year). The Future 30Y counterpart of [Bracket Weight](#bracket-weight), solved the same way and held within 0 to 1:*

```
Σ (coverWeight_c × coverYearDuration_c) = average duration of the Future 30Y years
coverExcessCost_c = Future 30Y total cost × coverWeight_c
```

*Both cover years mature before the years they cover, so **lower** and **upper** rank them by duration rather than by maturity: a deep-discount cover carries an unusually long duration for its maturity, and can be the upper cover while maturing first. Where the average duration of the Future 30Y years falls outside the span between the two cover durations, the weight would solve past 0 or 1; it is held at the nearer bound instead, and the duration match is not reached exactly. Solved by `bracketWeights` (`gap-math.js`); see 2.0 §Future 30Y Rungs.*

<a id="within-year-allocation-policy"></a>
### Within-Year Allocation Policy
`Within_Year_Allocation_Policy` = *Which candidate TIPS a rebalance trades for a [Funded Year](#funded-year) when more than one is in play. Rebalance only: a build splits its need evenly across every candidate (2.0 §Within-Year Allocation Policy).*

<a id="trade-ticket"></a>
### Trade Ticket
`Trade_Ticket` = *The list of trades required to construct the ladder shown, in either Build or Rebalance. Build and Rebalance generate a model of a ladder; executing the trades in the trade ticket is what constructs it.*

<a id="cash-flow-calendar"></a>
### Cash Flow Calendar
`Cash_Flow_Calendar` = *When a portfolio’s current holdings pay, and how much, by date. Independent of funded years, DARA, brackets, gaps and covers: a fact about the held CUSIPs and quantities rather than a ladder-construction result (4.5.4 §Cash Flow Calendar). The [Simulated](#simulated) tab is the exception: it adds the [Simulated Outstanding Future 10Y TIPS](#simulated-outstanding-future-10y-tips), the [Simulated Outstanding Future 30Y TIPS](#simulated-outstanding-future-30y-tips) and the [Net Cash](#net-cash) of each issue date, none of which is purchased (4.5.4 §Simulated tab). The other tabs are [Static](#static).*

<a id="static"></a>
### Static
`Static` = *The assumption that no [Excess TIPS](#excess-tips) is sold before it matures. A Static [Cash Flow Calendar](#cash-flow-calendar) shows each holding paying its coupons until maturity and its principal at maturity. Counterpart of [Simulated](#simulated).*

<a id="simulated"></a>
### Simulated
`Simulated` = *The assumption that the [Excess TIPS](#excess-tips) is sold down on the issue date of each [Synthetic TIPS](#synthetic-tips), which becomes a [Simulated Outstanding Future 10Y TIPS](#simulated-outstanding-future-10y-tips) or a [Simulated Outstanding Future 30Y TIPS](#simulated-outstanding-future-30y-tips), as in [Pass 2](#pass-2) (2.0 §Gap Year Simulated Outstanding TIPS, §Future 30Y Simulated Outstanding TIPS). A Simulated [Cash Flow Calendar](#cash-flow-calendar) pays the Excess TIPS coupons on the quantity held on each coupon date, adds the coupons and principal of the Simulated Outstanding TIPS from their issue dates, and adds the [Net Cash](#net-cash) of each issue date. Counterpart of [Static](#static).*

---

**Seasonal Adjustment (SA) Elements**

<a id="sa-factor"></a>
### SA Factor
`SA_Factor` = Seasonal Adjustment Factor = `Ref_CPI_NSA(date) / Ref_CPI_SA(date)` *Daily ratio that isolates the seasonal component of the Ref CPI. `Ref_CPI_NSA` is the Treasury-published Ref CPI. `Ref_CPI_SA` applies the same 31 CFR App. B daily interpolation to BLS's monthly seasonally adjusted CPI-U — a constructed series, since no official seasonally adjusted Ref CPI exists. Analogous to the monthly seasonal factors BLS publishes (`NSA index / SA index`, shown ×100 to 3 dp), but daily and unscaled. Stored to five decimal places in [`RefCPI.csv`](#s3); lookup via `shared/src/ref-cpi.js#saFactorForDate`.*

<a id="sa-yield"></a>
### SA Yield
`SA_Yield` = Seasonally Adjusted Yield. *The real yield derived from the [SA Price](#sa-price). Removes the predictable seasonal component of CPI from the raw YTM.*

<a id="sao-yield"></a>
### SAO Yield
`SAO_Yield` = Seasonally Adjusted and Other Adjusted Yield. *The [SA Yield](#sa-yield) with a further adjustment for **other** effects: the non-seasonal factors that move a TIPS away from a smooth curve. The `O` is *other*. Seasonality is identified and removed by name; the remaining deviations are not individually identified, and are removed together by fitting the SA yields to a smooth curve and reading each TIPS from that fit. Institutional participants act on relative-value factors this project cannot enumerate, so the step removes them as a class rather than by a named list. Distinct from the outlier index `O_t` of [FACP](#facp), which Canty determines analytically per known event ([1.3.3](1.3.3_Adjust_For_Other_Effects.md)).*

<a id="sacp"></a>
### SACP
`SACP` = *Seasonally Adjusted Clean Price, Canty’s name (2009, Eq. 14 approximation) for the [SA Price](#sa-price): `SACP ≈ CP × SA_Price_Factor`, where `CP` is his notation for the [Price](#price). Used in the summary of his paper ([Canty](../YieldCurves/knowledge/Canty.md)) and nowhere else.*

<a id="sa-price"></a>
### SA Price
`SA_Price` = Seasonally Adjusted Price = `Price × SA_Price_Factor` *The [Price](#price) with the predictable seasonal component removed; a TIPS only. The price the [SA Yield](#sa-yield) is the yield of. Canty’s [SACP](#sacp).*

<a id="sa-price-factor"></a>
### SA Price Factor
`SA_Price_Factor` = Seasonal Adjustment Price Factor = `SA_Factor(settlement date) / Maturity_SA_Factor` *The multiplier applied to the [Price](#price) to produce the [SA Price](#sa-price), Canty 2009 Eq. 14.*

**The two factors are not obtained the same way.** The settlement date factor involves no approximation: Treasury publishes the daily [Ref CPI](#ref-cpi) NSA for that date, the daily Ref CPI SA is calculated for the same date by the same interpolation ([SA Factor](#sa-factor)), and the factor is their ratio. The maturity date factor is an approximation for nearly every outstanding TIPS, and approaches 1.0 as the horizon lengthens — see [Maturity SA Factor](#maturity-sa-factor). The two are therefore never exactly equal, even where settlement and maturity fall on the same calendar month and day, so a whole number of years to maturity no longer implies no adjustment.

<a id="maturity-sa-factor"></a>
### Maturity SA Factor
`Maturity_SA_Factor` = Maturity Seasonal Adjustment Factor. *The [SA Factor](#sa-factor) for the maturity date as used, the denominator of the [SA Price Factor](#sa-price-factor). A maturity date inside the published [Ref CPI](#ref-cpi) series takes that date’s exact value. A maturity date beyond it has no published factor: the [Naive Maturity SA Factor](#naive-maturity-sa-factor) is corrected for the uncertainty of a projection at longer maturities by scaling its departure from 1.0 by the [Credibility Factor](#credibility-factor) — `1 + (Naive_Maturity_SA_Factor − 1) × w(h)`. The second case covers nearly every outstanding TIPS, since most mature beyond the published series. `shared/src/ref-cpi.js#maturitySaFactor`; specified in [1.3.2 Adjust for seasonality](1.3.2_Adjust_For_Seasonality.md#horizon-dependent-maturity-factor).*

*Measured: the factor for February 15, the maturity date of every 30-year TIPS, has a 30-year drift standard deviation of about 0.29% of price, against a current departure from 1.0 of −0.45%. The drift over the horizon the projection is used at is comparable to the whole adjustment being made, which is what the weight scales for ([Seasonal Factor Drift §4.1](../YieldCurves/knowledge/Seasonal_Factor_Drift.md#feb-15-dependency)).*

<a id="naive-maturity-sa-factor"></a>
### Naive Maturity SA Factor
`Naive_Maturity_SA_Factor` = Naive Maturity Seasonal Adjustment Factor. *The [SA Factor](#sa-factor) of the same calendar month and day as the maturity date, taken from the most recent completed cycle with no correction for the horizon. `shared/src/ref-cpi.js#naiveMaturitySaFactor`. Naive because it depends on the month and day of the maturity date alone. The [Maturity SA Factor](#maturity-sa-factor) is this value corrected for the uncertainty of a projection at longer maturities, and equals it where the correction leaves it unchanged, as when the maturity date is inside the published [Ref CPI](#ref-cpi) series and both are that date’s exact value.*

<a id="seasonal-amplitude"></a>
### Seasonal Amplitude
`Seasonal_Amplitude` = *`A`, the within-year spread of the [SA Factor](#sa-factor) across the twelve calendar months, as a standard deviation. Measured at 0.263% from frozen CPI vintages ([Seasonal Factor Drift §3](../YieldCurves/knowledge/Seasonal_Factor_Drift.md)). The signal term of the [Credibility Factor](#credibility-factor).*

<a id="seasonal-factor-drift"></a>
### Seasonal Factor Drift
`Seasonal_Factor_Drift` = *`σ_drift(month, h)`, the RMS change in one calendar month’s [SA Factor](#sa-factor) over a horizon of `h` years, measured from CPI 1947 onward ([Seasonal Factor Drift §4](../YieldCurves/knowledge/Seasonal_Factor_Drift.md)). Held per calendar month, because the months do not drift at the same rate: December and the spring months drift fastest, and the long end of the TIPS curve is entirely February 15. The noise term of the [Credibility Factor](#credibility-factor). `shared/src/ref-cpi.js#seasonalDriftSigma`.*

<a id="credibility-factor"></a>
### Credibility Factor
`Credibility_Factor` = `A² / (A² + σ_drift(h)²)` *`w(h)`, the fraction of a projected [SA Factor](#sa-factor)’s departure from 1.0 that survives at a horizon of `h` years. The signal-to-noise ratio of [Seasonal Amplitude](#seasonal-amplitude) against [Seasonal Factor Drift](#seasonal-factor-drift); both are measured rather than fitted, so the weight has no free parameter. The name is the established one: this is the credibility factor of actuarial credibility theory, Bühlmann’s `Z` at a single observation, and the expression is the posterior mean weight for a prior centred on 1.0. 1.0 at zero horizon, about 0.91 at 1 year, about 0.45 for February 15 at 30 years. Applied at every horizon with no floor, and applied only to a projected factor: the settlement date factor is measured and is never scaled. `shared/src/ref-cpi.js#credibilityFactor`.*

<a id="facp"></a>
### FACP
`FACP` = *Fully Adjusted Clean Price (Canty 2009, Eq. 21): `FACP = CP × (S_settle / S_maturity) × (1 / O_maturity)`. Removes both the seasonal component and one-off outlier shocks. Provides the cleanest "trend" price for relative value analysis.*

<a id="sao-blend-weight"></a>
### SAO Blend Weight
`SAO_Blend_Weight` = Seasonally Adjusted and Other Adjusted Blend Weight. *`w`, the weight given to the fitted smooth curve when forming the [SAO Yield](#sao-yield): `SAO = w × curve(maturity) + (1 − w) × SA`. `w` is 1 out to `SAO_BLEND_START_YRS` (5 years), declines linearly to 0 at `SAO_BLEND_END_YRS` (6 years), and is 0 beyond, where the SAO Yield is the SA Yield unchanged. Securities inside `SAO_NOISE_YRS` (0.5 years) are excluded from the fit, their SA yield being dominated by price noise. `shared/src/spot-curve.js` ([1.3.3](1.3.3_Adjust_For_Other_Effects.md)).*

<a id="iqr-clip"></a>
### IQR Clip
`IQR_Clip` = *Y-axis bounds applied to the Treasuries and TIPS chart tabs to suppress near-maturity securities with extreme yields. Bounds = Q1 − max(1.0 × IQR, 0.5%) and Q3 + max(1.0 × IQR, 0.5%). On the Treasuries tab they are computed from positive-yield Bills + Notes values only, and the upper bound applies to Bills and Notes only. On the TIPS tab they are computed from the yields drawn. Does not remove data points — only adjusts the visible axis scale.*

---

## 5.0 Global Constants

<a id="5.1-issuance-dependent-values"></a>
### 5.1 Issuance-Dependent Values

Some values are true only until Treasury issues more TIPS. Left inline as approximations across specs, they go stale silently — "Jan/Jul ≤~2035" was accurate when written and gave no signal when a Jul 2036 was auctioned.

**Protocol** (generalizes the [`REFCPI_CUSIP`](#5.0-global-constants) entry below, which already states a selection rule rather than a value):

1. **Specs state the rule, not the value.** A value appears only as illustration, marked with the date it was true.
2. **The volatile values live here**, each with the event that changes it — not scattered as inline approximations across 2.0, 3.0 and app help text.
3. **A test derives each value from live data and asserts it matches this table.** Issuance drift then fails a test instead of rotting unnoticed. This is verifying redundancy (two independent derivations, gated by an assertion), not a duplicated definition. The test is `TipsLadderManager/tests/run.js` "DD §5.1 issuance-dependent values". It covers every row that states a value: Multi-maturity boundary, Longest issued maturity year, and the three numbers in the Maturity-month pattern row, which it reads in the shape `quarterly ≤~YYYY, Jan/Jul ≤~YYYY, Feb YYYY+`. A row that reads "derived from market data each run" states no value and has no assertion.

| Value | Rule | As of 2026-08-25 | Changes when |
|---|---|---|---|
| Gap years | The years after the longest-dated issued 10-year TIPS maturity year and before the upper bracket year (2040) — [Gap Years](#gap-years) | derived from market data each run | A 10-year TIPS maturing in a gap year is issued |
| Multi-maturity boundary | Years below it may hold more than one maturity month; at/above, 30-year February issues only | 2040 | 10-year issuance extends past the current boundary |
| Maturity-month pattern | Quarterly at the short end, January/July for 10-year, February for 30-year | quarterly ≤~2031, Jan/Jul ≤~2036, Feb 2040+ | Issuance calendar changes |
| Longest issued maturity year | Maturity year of the longest-dated issued TIPS | 2056 | A new 30-year TIPS is issued |
| Maximum Future 30Y Rungs | The largest number of Future 30Y years past the longest issued maturity year for which, on the issue date of every [Simulated Outstanding Future 30Y TIPS](#simulated-outstanding-future-30y-tips), the average duration of the Synthetic TIPS not yet converted lies between the modified durations of the lower and upper cover (2.0 §Limit on the ladder’s last year) | derived from market data each run | Yields change, a new 30-year TIPS is issued, or the upper cover’s duration falls with age |
| Ladder’s last year, at most | Longest issued maturity year + Maximum Future 30Y Rungs | derived from market data each run | The Maximum Future 30Y Rungs changes, or a new 30-year TIPS is issued |
| Lower cover | The lower [Cover Year TIPS](#cover-year-tips): the outstanding TIPS with the longest modified duration at or below that of the Synthetic TIPS of the first Future 30Y year alone, measured at `LOWER_COVER_YIELD` | derived from market data each run | Another outstanding TIPS comes within reach of the duration at `LOWER_COVER_YIELD`, or a new 30-year TIPS is issued |
| Upper cover | The upper Cover Year TIPS: the outstanding TIPS with the longest modified duration, excluding the lower cover | derived from market data each run | Yields change, or a new 30-year TIPS is issued |
| Active lower bracket | [Active Lower Bracket](#active-lower-bracket) — latest outstanding maturity before the first gap year | derived from market data each run | The next pre-gap maturity is issued |
| Default First Year | The earliest [Maturity Year](#maturity-year) with at least one TIPS maturing more than `EXCLUDE_MATURING_WITHIN_MONTHS` months after the [Settlement Date](#settlement-date) | derived from market data each run | A TIPS comes within `EXCLUDE_MATURING_WITHIN_MONTHS` months of its maturity |

`LOWEST_LOWER_BRACKET_YEAR` = 2032 *A design choice, not derived from market data: the floor of the holdings search range for [retained bracket excess](#retained-bracket-excess): only maturity years in `[LOWEST_LOWER_BRACKET_YEAR, minGapYear)` are considered. Matches `rebalance-lib.js`.*
`RETAINED_BRACKET_MIN_SHARE` = 30% *A design choice, not derived from market data: the share of its [Expected Excess](#expected-excess) that a held year must reach to be a [Retained Lower Bracket](#retained-lower-bracket). A smaller excess is the difference between an ARA and a DARA rounded to whole dollars, or a few TIPS over the plan, and is not a spike. Matches `rebalance-lib.js`.*
`EXCLUDE_MATURING_WITHIN_MONTHS` = 3 *A design choice, not derived from market data: a [TIPS](#tips) maturing no more than this many months after the [Settlement Date](#settlement-date) is not offered in Build: it is not among the First Year choices and is not chosen for a funded year under any Maturity preference, including Select maturities. A year with other TIPS maturing later uses those. The Default First Year (§5.1) is the earliest maturity year with a TIPS maturing later than that. A TIPS that short gives little protection against unexpected inflation, and [Market Quotes](#market-quotes) omit a Treasury maturing within about a week. Rebalance applies no exclusion: a TIPS in a holdings file is shown and kept as held. A value of 0 turns the exclusion off. Matches `ladder-core.js`.*
`LOWER_COVER_YIELD` = 4% *The yield at which the Synthetic TIPS of the first Future 30Y year is measured when the Lower cover (§5.1) is chosen. A fixed yield above the market yield keeps the choice from changing with each day's yield; the durations of the covers barely move with yield, while the duration of that Synthetic TIPS moves with it. [Research](../TipsLadderManager/research/Future_30Y_Cover_Excess_Analysis.md).*
`REFCPI_CUSIP` = *the CUSIP whose series the daily Ref CPI is pulled from at TreasuryDirect ([TreasuryDirect SecIndex (E2)](#e2)).*
  **Selection rule (the rule, not the value):** Ref CPI is *market-wide* — identical across all TIPS on a given date — so the CUSIP determines only which dates its series covers. The check selects, on every run, the [Outstanding TIPS](#outstanding-tips) with the latest [Maturity Date](#maturity-date) in [TIPS reference data (S2)](#s2), the CUSIP that stays outstanding longest, so no rotation is needed when a TIPS matures. The test of the whole of [RefCPI (S3)](#s3) compares it with the series of `9128272M3` (matured 2007-01-15) and `912810FD5` (matures 2028-04-15), which together cover 1997-01-15 to present with no gap.
`SIFMA_HOLIDAYS` = *The calendar of [Bond Holidays](#bond-holiday).*

---

<a id="6.0-data-flows"></a>
## 6.0 Data Flows

*The structures that pass between processes on the data flow diagrams. Each flow is named by the data it holds and composed from the terms above. A flow that holds one term alone, such as [Settlement Date](#settlement-date) or [Breakeven Inflation](#breakeven-inflation), links to that term and has no entry here.*

### 6.1 From external entities

- <a id="fedinvest-daily-price-list"></a>**FedInvest Daily Price List** = [FedInvest (E1)](#e1)
  *Every price [FedInvest (E1)](#e1) publishes for a security — Buy, Sell and End of Day alike. Only the Buy price is a midpoint of dealer bid and ask. Renamed from "Daily Mid-Market Prices" (2026-09-18): that name asserted of the whole flow what is only true of the Buy price.*
- <a id="daily-ref-cpi"></a>**Daily Ref CPI** = [TreasuryDirect SecIndex (E2)](#e2)
- <a id="auction-results"></a>**Auction Results** = `[ the auction records of FiscalData (E3) | the auction records of TreasuryDirect (E15) ]`
  *[1.4](./1.4_Fetch_Auction_Results.md) reads both. Measured 2026-10-21, [TreasuryDirect (E15)](#e15) stated the results of three Bill auctions held on 2026-10-19 and 2026-10-20 that [FiscalData (E3)](#e3) stated as `null`.*
- <a id="upcoming-auctions"></a>**Upcoming Auctions** = *the upcoming auction records of* [FiscalData (E3)](#e3)
- <a id="tips-reference-data"></a>**TIPS Reference Data** = *the TIPS security records of* [FiscalData (E3)](#e3)
- <a id="monthly-cpi-u"></a>**Monthly CPI-U** = [BLS (E4)](#e4)
- <a id="cpi-release-schedule"></a>**CPI Release Schedule** = `{ Reference_Month + Release_Date + Release_Time }` of [BLS (E4)](#e4)
- <a id="market-yields"></a>**Market Yields** = [CNBC (E5)](#e5)'s chart-bar feed
- <a id="market-quotes"></a>**Market Quotes** = [Market quotes source (E6)](#e6)
- <a id="live-quotes"></a>**Live Quotes** = [CNBC (E5)](#e5)'s quote service
- <a id="fund-holdings"></a>**Fund Holdings** = `[ Vanguard Advisors (E7) | fminvest.com (E8) | PIMCO (E9) | Schwab Asset Management holdings export (E10) | BondBloxx product-page holdings table (E11) | BlackRock iShares (E12) ]`
- <a id="gsw-curve-parameters"></a>**GSW Curve Parameters** = [Federal Reserve FEDS 2008-05 (E13)](#e13)
- <a id="cmt-rates"></a>**CMT Rates** = [Treasury Par Yield Curve Rates (E16)](#e16)
  *The [CMT](#cmt) rates and the [R-CMT](#r-cmt) rates of every trading day the source states.*
- <a id="holiday-recommendations"></a>**Holiday Recommendations** = [SIFMA U.S. Holiday Recommendations (E17)](#e17)
  *The full closes of the U.S. fixed income market that SIFMA recommends, and the early closes, for every year the source states.*
- <a id="tentative-auction-schedule"></a>**Tentative Auction Schedule** = [Treasury Tentative Auction Schedule (E14)](#e14)

### 6.2 Level 0 and Level 1

- <a id="source-data"></a>**Source Data** = `FedInvest_Daily_Price_List + Daily_Ref_CPI + Auction_Results + TIPS_Reference_Data + Monthly_CPI_U + Market_Yields + Market_Quotes + Fund_Holdings + GSW_Curve_Parameters + CMT_Rates + Tentative_Auction_Schedule + CPI_Release_Schedule`
  *Every flow from an external entity that process 1 reads, drawn as one flow into it at Level 1. [Live Quotes](#live-quotes) and [Upcoming Auctions](#upcoming-auctions) are not part of it: no acquisition job reads [CNBC (E5)](#e5)'s quote service or the upcoming auctions of [FiscalData (E3)](#e3). [Yields Monitor](../YieldsMonitor/knowledge/2.2_Read_Live_Quotes.md) reads the first directly and [Treasury Auctions](/knowledge/DFD_LEVEL2_TREASURYAUCTIONS) the second, and Level 1 draws each as a flow into that app rather than into process 1.*
- <a id="reference-data"></a>**Reference Data** = `{ YieldsFromFedInvestPrices (S1) | TIPS reference data (S2) | RefCPI (S3) | Auction results (S5) | Yield history (S6) | Market quotes (S7) | CPI (S8) | Tentative auction schedule (S9) | Fund holdings (S11) | GSW curve parameters (S12) | Yield curves (S13) | Breakeven inflation (S14) | Bid and ask spreads (S15) | Bond holidays (S16) | Intraday archive (S18) | CPI release schedule (S19) | CMT rates (S24) | R-CMT rates (S25) | FedInvestPriceYieldHistory (S26) }`
  *The contents of the R2 data stores.*
- <a id="app-inputs"></a>**App Inputs** = *What a user enters or selects in an app. [View Selections](#view-selections) are the Yield Curves case.*
- <a id="app-outputs"></a>**App Outputs** = *What an app shows a user. [Charts and Tables](#charts-and-tables) are the Yield Curves case.*
- <a id="downloaded-data-sets"></a>**Downloaded Data Sets** = `Yield curves (S13) + Breakeven inflation (S14) + Bid and ask spreads (S15) + FedInvestPriceYieldHistory (S26)`
  *The three stores written by [Calculate yield curve data sets (1.3)](./1.3_Calculate_Yield_Curve_Data_Sets.md) and the store written by [Download FedInvest prices and calculate yields (1.1)](./1.1_Download_FedInvest_Prices.md), which a user can also download into a spreadsheet.*

### 6.3 Yield Curves

- <a id="tips-prices"></a>**TIPS Prices** = `{ @CUSIP + Coupon_Rate + Maturity_Date + Price }`
  *Each TIPS in [FedInvest (E1)](#e1), with one [Price](#price). The [Settlement Date](#settlement-date) of the prices is a separate flow.*
- <a id="treasury-prices"></a>**Treasury Prices** = `{ @CUSIP + Security_Type + Coupon_Rate + Maturity_Date + Price }`
  *Each market-based bill, note and bond in [FedInvest (E1)](#e1), with one [Price](#price). The [Settlement Date](#settlement-date) of the prices is a separate flow.*
- <a id="tips-quotes"></a>**TIPS Quotes** = `{ @CUSIP + Coupon_Rate + Maturity_Date + Ask_Price + ( Bid_Price ) + ( Adjusted_Ask_Price ) + ( Adjusted_Bid_Price ) }`
  *The TIPS in [Market quotes (S7)](#s7), each with its [ask and bid](#ask) prices and their [Adjusted Prices](#adjusted-price).*
- <a id="treasury-quotes"></a>**Treasury Quotes** = `{ @CUSIP + Security_Type + Coupon_Rate + Maturity_Date + Ask_Price + ( Bid_Price ) }`
  *The nominal Treasuries in [Market quotes (S7)](#s7), STRIPS included.*
- <a id="tips-yields"></a>**TIPS Yields** = `{ [ TIPS_Prices | TIPS_Quotes ] + Ask_Yield + ( Bid_Yield ) }`
  *Each TIPS with the [yield](#yield) calculated from its price at its settlement date. A quoted TIPS also has the yield of its bid price.*
- <a id="treasury-yields"></a>**Treasury Yields** = `{ [ Treasury_Prices | Treasury_Quotes ] + Ask_Yield + ( Bid_Yield ) }`
  *Each nominal Treasury with the [yield](#yield) calculated from its price at its settlement date. A quoted Treasury also has the yield of its bid price; a Treasury from [YieldsFromFedInvestPrices (S1)](#s1) has one yield only, not a true ask or a true bid.*
- <a id="sa-yields"></a>**SA Yields** = `{ TIPS_Yields + SA_Price_Factor + SA_Yield }`
  *Each TIPS with its [SA Price Factor](#sa-price-factor) and [SA Yield](#sa-yield).*
- <a id="sao-yields"></a>**SAO Yields** = `{ SA_Yields + SAO_Yield }`
  *Each TIPS with its [SAO Yield](#sao-yield).*
- <a id="spot-yield-curves"></a>**Spot Yield Curves** = `{ [ Treasury | TIPS | TIPS_SA ] + { Term + Spot_Yield } }`
  *For each source shown, one [Spot Yield](#spot-yield) curve per series: fitted to the nominal Treasuries, to the TIPS quoted prices and to the TIPS seasonally adjusted prices.*
- <a id="bid-and-ask-spreads"></a>**Bid and Ask Spreads** = `{ @CUSIP + Security_Type + Yield_Spread + Price_Spread }`
  *For each security quoted on both sides: the yield spread, the [bid](#ask) yield less the ask yield, in basis points; and the price spread, the ask price less the bid price, as a percentage of the ask price, from [Adjusted Prices](#adjusted-price) for a TIPS and [Prices](#price) for a nominal Treasury. [Bid and ask spreads (S15)](#s15) holds it.*
- <a id="view-selections"></a>**View Selections** = *The choices a user makes on an app's page, driving what it fetches and draws. Composition differs by app:*

  - *Yield Curves: `Tab + ( Spread_Mode ) + { Source } + { Series } + Maturity_Range + Horizontal_Axis_Mode + IQR_Clip_Setting` — the Treasuries, TIPS or breakeven tab; spread mode; the sources and series shown; the range of maturities; calendar or term on the horizontal axis; and whether the [IQR Clip](#iqr-clip) applies.*
  - *Yields Monitor: `Range + ( Custom_Start_Date + Custom_End_Date ) + { Symbol } + Tab + Show_Quoted + Show_SA + Sync_Zoom_And_Pan + Lock_Right + Hide_Non_Trading_Hours + Show_Market + Show_CMTs` — the preset or Custom time range; the symbols checked; the active tab; whether the quoted and/or seasonally adjusted line is shown; the Sync Zoom & Pan, Lock Right and Hide non-trading hours checkboxes; and whether the [Market Yields](#market-yields) and the [CMTs](#cmt) are shown.*
  - *Treasury Auctions: `Tab + View + { Typed_Filter } + { Calendar_Date_Range } + Sort + { Shown_Column } + { Column_Width }` — the active tab; the view of the Historical Auctions tab (All, Bills, Notes & Bonds or TIPS); the typed column filters; the calendar date ranges; the sorted column and its direction; the columns shown, in their order; and the column widths.*
  - *Fund Holdings: `Ticker + Sort + { Column_Width }` — the fund tab; the sorted column and its direction; and the column widths.*
  - *CPI Explorer: `{ Source } + Display_Mode + ( Rolling_Window_Months ) + Start_Date + End_Date + ( Log_Scale )` — the series shown; the display mode; the months of the rolling window; the date range; and whether the vertical axis is logarithmic.*
  - *TIPS Reference: `Ref_CPI_Date + Sort + { Typed_Filter } + { Calendar_Date_Range } + Outstanding_Only` — the date of the Ref CPI the Index Ratio and coupons use; the sorted column and its direction; the typed column filters; the calendar date ranges; and whether only outstanding TIPS show.*
  - *Portal Primer: `Page + { Calculator_Entry }` — the page of the deck shown; and the entries of the calculator on it.*
  - *Seasonal Adjustments: `Page` — the page of the deck shown.*
  - *Taxation of Treasuries: none as one term. Its inputs are the [OID Calculator User Selections](#oid-calculator-user-selections) and the [Document Selection](#document-selection).*
  - *Ladder Manager: `Tab + { Expanded_Year } + { Selected_Year } + ( Popup_Request ) + ( Explore_Date )` — the tab; the funded years expanded in the ladder table; the rungs selected; the cell or button clicked to open a drill popup, the trade ticket, the cash flow calendar or an export; and the date chosen in Explore.*
- <a id="axis-scales"></a>**Axis Scales** = `Horizontal_Axis_Range + Vertical_Axis_Range`
  *The ranges of the two chart axes: the horizontal axis in calendar dates or in [Term](#term), and the vertical axis in yield, bounded by any [IQR Clip](#iqr-clip).*
- <a id="drill-request"></a>**Drill Request** = `@CUSIP + Figure`
  *The security and the figure a user picks in a table, to see how the figure was calculated.*
- <a id="charts-and-tables"></a>**Charts and Tables** = *The views drawn for the user: the chart and the table of the selected tab, or the spread charts and table in spread mode, in Yield Curves; the equivalent time-series, yield-curve-snapshot or breakeven-inflation view, in Yields Monitor; the table of the active tab, in Treasury Auctions; the table of the selected fund, in Fund Holdings; the chart of the selected series, in CPI Explorer; the table and its header, in TIPS Reference; the page of the deck and the calculator it mounts, in Portal Primer; the page of the deck, in Seasonal Adjustments; the document selected, with the left pane that lists the documents, and the OID with its working, or the message in its place, in the OID Calculator, in Taxation of Treasuries; the ladder table and its popups, in Ladder Manager.*

### 6.4 Yields Monitor

- <a id="yield-series"></a>**Yield Series** = `@Symbol + { Timestamp + Yield }`
  *One symbol's [Yield](#yield) readings over the active [View Selections](#view-selections) window, assembled from whichever combination of [Yield history (S6)](#s6), [Intraday archive (S18)](#s18) and [Market Yields](#market-yields) the range calls for.*
- <a id="day-change"></a>**Day Change** = `Latest_Yield − Prior_Close_Yield`
  *The change in [Yield](#yield) since the prior trading day's close, per symbol. `Latest_Yield` is [Live Quotes](#live-quotes)' most recent reading, or the [Yield Series](#yield-series)'s last point if that reading is unavailable. `Prior_Close_Yield` is ordinarily the Yield Series point timestamped 17:05 ET or earlier on the last prior trading day; when no such point exists, [Live Quotes](#live-quotes)' `PreviousDayClosing` field stands in.*
- <a id="sa-yield-series"></a>**SA Yield Series** = `@Symbol + { Timestamp + SA_Yield }`
  *A TIPS symbol's [Yield Series](#yield-series), each point carried through the same Price → SA Price → SA Yield transform an actual TIPS gets, using the real bond that symbol quoted on that point's date. Distinct from [SA Yields](#sa-yields), Yield Curves' per-security table: this is a time series, one row per symbol rather than per security.*
- <a id="drill-popup"></a>**Drill Popup** = *The intermediate values behind one figure for one security: its seasonal adjustment, its other adjustment, or the definition of a column.*

### 6.5 TipsLadderManager

- <a id="tips-market-data"></a>**TIPS Market Data** = `{ @CUSIP + Maturity_Date + Coupon_Rate + Ref_CPI_dated + Price + Yield + ( SA_Yield ) }`
  *Every TIPS Market quotes (S7) states, keyed by CUSIP, its [SA Yield](#sa-yield) attached where [Yield curves (S13)](#s13) has a Market TIPS security row for it.*
- <a id="holdings-file"></a>**Holdings File**
  *A csv file the Import menu's Holdings option reads, in one of six formats: [Fidelity Export](#fidelity-export), [Schwab Export](#schwab-export), [Vanguard Export](#vanguard-export) (each a [Broker Positions Export](#broker-positions-export)), [Holdings Export](#holdings-export-format), [tipsladder.com Format](#tipsladdercom-format), [Plain CUSIP/Quantity Format](#plain-format). Its holdings are the TIPS positions it contains: the TIPS among a broker positions export's positions, the CUSIP rows of any other format.*
- <a id="broker-positions-export"></a>**Broker Positions Export**
  *A csv file downloaded from a broker's positions view (holdings view, at Vanguard) under a name the user chooses; brokers use positions and holdings interchangeably. It lists every position, of every security type, in each of usually several accounts. From the accounts the user selects, the app extracts the TIPS positions, which it calls [Holdings](#holdings).*
- <a id="fidelity-export"></a>**Fidelity Export**
  Columns read: `Account number`, `Account name`, `Symbol` (a CUSIP), `Quantity` (states [Par](#par)).
- <a id="schwab-export"></a>**Schwab Export**
  Columns read: `Symbol` (a CUSIP), `Qty (Quantity)` (states [Par](#par)).
  *Each account's rows are preceded by a row naming the account rather than a column, format `"Name ...LastFourDigits"`, e.g. `"Amy_POD ...387"`, and followed by an `"Account Total"` row.*
- <a id="vanguard-export"></a>**Vanguard Export**
  Columns read: `Account Number`, `Investment Name`, `Symbol` (a CUSIP, when present), `Shares` (states [Par](#par)).
- <a id="holdings-export-format"></a>**Holdings Export** = `{ @CUSIP + Qty + Excess_Qty }`
  *This app's prior export of a build or rebalance result. Every row is a TIPS. Header row (exact text): `cusip,qty,excess`. Example row: `912810RQ3,5,0`. May carry a trailing [DARA Plan](#dara-plan)'s `#fundedYear,dara` row and [Construction Parameters](#construction-parameters)' `#params` row.*
- <a id="tipsladdercom-format"></a>**tipsladder.com Format** = `{ CUSIP + Qty + Year }` per row, no header row, one or more rows per CUSIP
  *The file tipsladder.com's download portfolio produces, named like `TIPSLadder-<id>-portfolio.csv`. A row's `Year` equal to the CUSIP's maturity year states its funded quantity; any other `Year` states an excess quantity covering that year. Example rows: `912810RQ3,5,2030` then `912810RQ3,2,2031`.*
- <a id="plain-format"></a>**Plain CUSIP/Quantity Format** = `{ CUSIP + Qty }` per row, optional header row
  *Every row states a total quantity, with no funded/excess split. Example row: `912810RQ3,5`.*
- <a id="dara-plan-file"></a>**DARA Plan File** = `#fundedYear,dara` header row + `{ Year + DARA }` rows + ( `#params,key=value,...` parameter row )
  *A csv file holding a [DARA Plan](#dara-plan). `Year` format: `YYYY`. `DARA` format: a plain number. Header row (exact text): `#fundedYear,dara`. Example data row: `2030,12000`. The optional parameter row carries [Construction Parameters](#construction-parameters), e.g. `#params,preLadderInterest=true,maturityPref=last,couponPref=higher,refCpiDate=2026-04-01,availableCash=5000,rmdCouponMode=all`.*
- <a id="holdings"></a>**Holdings** = `{ @CUSIP + Qty + ( Excess_Qty ) }`
  *The TIPS positions a [Holdings File](#holdings-file) contains, as per-CUSIP quantities. `Excess_Qty` (the funded/excess split already known, rather than left for DARA math to derive) is present for the [Holdings Export](#holdings-export-format) and [tipsladder.com](#tipsladdercom-format) layouts, absent for [Fidelity](#fidelity-export), [Schwab](#schwab-export), [Vanguard](#vanguard-export) and [Plain CUSIP/Quantity](#plain-format).*
- <a id="dara-plan"></a>**DARA Plan** = `{ Funded_Year + DARA } + ( Construction_Parameters )`
  *The holder's stated per-year [DARA](#dara) target, for every year a `#fundedYear,dara` block names — gap and Future 30Y years included. May carry [Construction Parameters](#construction-parameters) alongside it.*
- <a id="per-year-dara"></a>**Per-Year DARA** = `{ Funded_Year + DARA }`
  *The resolved [DARA](#dara) target for every year in a ladder's range, however it was arrived at — typed by hand, derived from holdings, or a loaded [DARA Plan](#dara-plan) — the shape the ladder-sizing engine consumes.*
- <a id="construction-parameters"></a>**Construction Parameters** = [Pre-Ladder Interest](#pre-ladder-interest) + Maturity_Preference + Maturity_Picks + Coupon_Preference + [Within-Year Allocation Policy](#within-year-allocation-policy) + [Available Cash](#available-cash) + Settlement_Year_Coupon_Mode + DARA_Reference_Date
  *Settings a `#fundedYear,dara` block cannot encode but which still change the target ladder — maturity preference, the maturity picks of Select maturities, and coupon preference, the within-year allocation policy, the settlement-year coupon-counting choice, and the Ref CPI date the plan's DARA values are denominated at. Carried in an optional `#params,key=value,...` row alongside a [DARA Plan](#dara-plan)'s `#fundedYear,dara` block, present only when the source file carries one.*

- <a id="ladder-parameters"></a>**Ladder Parameters** = `( DARA ) + First_Year + Last_Year + ( Per_Year_DARA ) + ( Construction_Parameters )`
  *What the holder sets on the ladder form before Build Ladder or Rebalance Ladder: the scalar [DARA](#dara) of a Build, the first and last funded year, the [Per-Year DARA](#per-year-dara) typed in the group header rows of the ladder table, and the [Construction Parameters](#construction-parameters).*
- <a id="build-result"></a>**Build Result** = `{ @CUSIP + Maturity_Date + Funded_Year + Funded_Year_Qty + Excess_Qty + Funded_Year_Amount + Cost + Excess_Cost } + { Gap_Year_Amount } + { Future_30Y_Amount } + Weighted_Modified_Duration + Weighted_Yield + Weighted_SA_Yield`
  *One row for each funded TIPS of the ladder a Build sizes from the [Per-Year DARA](#per-year-dara), with the [Amount](#aa) of each gap year and Future 30Y year, and the weighted averages across the market value of every row. [4.3.2](../TipsLadderManager/knowledge/4.3_Build_Ladder.md#build-the-ladder) produces it.*
- <a id="before-state-preview"></a>**Before-State Preview** = `{ @Funded_Year + Qty + Cost + Amount + ( Excess_Flag ) }`
  *What the holdings are worth today for each funded year, valued from the held quantities and market data alone, with no DARA and no sizing. A candidate bracket year whose raw [ARA](#ara) stands off the curve through the held years is flagged as excess. [4.4.2](../TipsLadderManager/knowledge/4.4_Rebalance_Ladder.md#preview-before-state) produces it as soon as holdings load.*
- <a id="rebalance-result"></a>**Rebalance Result** = `{ @CUSIP + Funded_Year + Qty_Before + Qty_After + Excess_Qty_After + Amount_Before + Amount_After + Cost_Before + Cost_After } + Net_Cash + Weighted_Modified_Duration + Weighted_Yield + Weighted_SA_Yield`
  *One Before and After row for each held or target CUSIP, with the buy or sell quantity as the difference, the net cash the trades require, and the weighted averages across the after-trade market value of every row. [4.4.3](../TipsLadderManager/knowledge/4.4_Rebalance_Ladder.md#rebalance-the-ladder) produces it.*
- <a id="ladder-table"></a>**Ladder Table** = `{ Funded_Year_Group + { TIPS_Row } } + Totals_Row`
  *The table of the ladder shown, in Build or in Rebalance: the rows of the [Build Result](#build-result), or of the [Before-State Preview](#before-state-preview) and the [Rebalance Result](#rebalance-result), grouped by funded year, each group under a header row, with the totals row.*
- <a id="ladder-export"></a>**Ladder Export** = `[ Ladder_CSV | Holdings_Export | DARA_Plan_File ]`
  *A csv file the Export menu writes: the ladder table as shown, the [Holdings Export](#holdings-export-format) of the ladder, or the [DARA Plan File](#dara-plan-file). [4.5.6](../TipsLadderManager/knowledge/4.5.6_Export_Holdings_And_DARA_Plan.md#params-row) specifies each.*

### 6.6 CPI Explorer

- <a id="cpi-series"></a>**CPI Series** = `@Source + { Date + Value } + ( Total_Change + Annualized_Change )`
  *One selected source, [CPI-U NSA](#cpi-nsa), [CPI-U SA](#cpi-sa) or [Ref CPI](#ref-cpi), in the selected display mode: the date and value of each point. For Point-to-Point % it also holds the [CPI Change (Point-to-Point)](#cpi-change-p2p) and its [CPI CAGR](#cpi-cagr).*

### 6.7 TIPS Reference

- <a id="tips-reference-rows"></a>**TIPS Reference Rows** = `{ @CUSIP + Maturity_Date + Coupon_Rate + Dated_Date + Ref_CPI_dated + ( Price + Yield + SA_Yield + Term + Duration ) + ( Index_Ratio + Adjusted_Price ) + ( Accrued_Interest_Adjusted + Next_Coupon ) }`
  *One row for each TIPS in [TIPS reference data (S2)](#s2), with the quote of [Market quotes (S7)](#s7) where it has one. [6.1](../TipsReference/knowledge/6.1_Load_TIPS_Data.md) states the first part and [6.2](../TipsReference/knowledge/6.2_Calculate_Index_Ratios_And_Coupons.md) adds the rest: the [Index Ratio](#index-ratio) and [Adjusted Price](#adjusted-price) at the [Settlement Ref CPI](#settlement-ref-cpi), the [Accrued Interest (Adjusted)](#accrued-interest-adjusted) and the next coupon date with its Index Ratio and the coupon paid on $1,000 of par. TIPS Reference ([6.3](../TipsReference/knowledge/6.3_Render_TIPS_Table.md)) and the TIPS Reference popup of TipsLadderManager ([4.5.2](../TipsLadderManager/knowledge/4.5.2_Show_Drill_Popups.md)) show the same rows.*
- <a id="settlement-ref-cpi"></a>**Settlement Ref CPI** = `Ref_CPI_settle`
  *The [Ref CPI](#ref-cpi) of the [Settlement Date](#settlement-date), the date at which the Price of a TIPS is stated. TIPS Reference shows it beside the Settlement Date, which the user can select ([6.2](../TipsReference/knowledge/6.2_Calculate_Index_Ratios_And_Coupons.md#settlement-date)).*

### 6.8 Portal Primer

- <a id="deck-pages"></a>**Deck Pages** = `{ @Page_Id + Chapter + Title + { Block } }`
  *The pages of [Deck content (S21)](#s21), in the order the file states, each with its chapter, its title and its blocks of text.*

### 6.9 Taxation of Treasuries

- <a id="oid-calculator-user-selections"></a>**OID Calculator User Selections** = `OID_Range + Index_Ratio_Rounding + ( TIPS_Transactions_File ) + { OID_Entry }`
  *The choices a user makes in the OID Calculator, in three groups:*
  - *The [OID Range](#oid-range) and the [Index Ratio Rounding](#index-ratio-rounding), which apply to every entry.*
  - *The [TIPS Transactions File](#tips-transactions-file), which fills the table with entries.*
  - *The [OID Entry](#oid-entry), stated one at a time and added to the table.*
- <a id="oid-range"></a>**OID Range** = `Start_Date + End_Date`
  *The period the OID Calculator covers, the first input the user states: a [Start Date](#start-date) and an [End Date](#end-date). It limits the rest. While a date is missing, or the Start Date is after the End Date, no TIPS is offered and no [TIPS Transactions File](#tips-transactions-file) is imported. Once stated, the [OID Entry](#oid-entry) offers the TIPS outstanding in it ([8.2](../TaxationOfTreasuries/knowledge/8.2_Calculate_Tips_Oid.md#entries)), the dates of an OID Entry stay within it, and a TIPS Transactions File gives its entries for it again when it changes.*
- <a id="index-ratio-rounding"></a>**Index Ratio Rounding** = `[ Not_Rounded | Rounded_As_Treasury_Rounds_It ]`
  *How the [Index Ratio](#index-ratio) of each date of an [OID](#oid) is rounded: not rounded, or truncated to six decimal places and then rounded to five, as Treasury rounds it. It is Not_Rounded until the user changes it, so the user states it only to override that. It is independent of the [OID Range](#oid-range) and applies to every entry: a change recalculates them.*
- <a id="oid-entry"></a>**OID Entry** = `CUSIP + Quantity + Start_Date + End_Date`
  *One acquisition of a TIPS in the table of the OID Calculator. The user chooses the [CUSIP](#cusip) from the TIPS outstanding in the [OID Range](#oid-range), states the [Quantity](#quantity), and may state a Start Date and End Date different from those of the OID Range, which they are until then; the dates stay within the OID Range. Add makes the entry. A [TIPS Transactions File](#tips-transactions-file) makes entries of the same composition.*
- <a id="tips-transactions-file"></a>**TIPS Transactions File** = `{ CUSIP + Par + Settlement_Date }`
  *A csv file the Import CSV of the OID Calculator reads, one line for each purchase or sale of a TIPS: a negative [Par](#par) is a sale. It fills the table with the entries it gives for the [OID Range](#oid-range), once the OID Range is stated. [8.3 Import](../TaxationOfTreasuries/knowledge/8.3_Render_Oid_Calculator.md#import) states the cells and the entries made from the lines.*
- <a id="document-selection"></a>**Document Selection** = `@Document`
  *The document of [Taxation documents (S20)](#s20) the user chooses, in the left pane or by a link in a document.*
- <a id="document-text"></a>**Document Text** = `@Document + Text`
  *The `Text` of the selected document of [Taxation documents (S20)](#s20), as the file holds it.*
