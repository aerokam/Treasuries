// market-data.js -- CSV fetch and parse for TIPS market data (SharedModules.md,
// TipsLadderManager/knowledge/4.1_Load_Market_Data.md §Source selection).
// Moved here from TipsLadderManager/src/data.js so TipsReference can share it too, per the
// project-wide no-redundancy directive (projects/CLAUDE.md §2a) -- a source flip in YIELD_SOURCE
// now applies to every consumer at once, instead of being able to strand one app on the dormant
// source while another moved on (see handoff-shared-data-js.md).
// Named market-data.js, not data.js: CpiExplorer/src/data.js already exists and is unrelated
// (fetchCpiHistory, fetchRefCpi) -- two data.js files, one of them shared, invites exactly the
// wrong-file mistake this move is meant to prevent.
//
// Exports: parseCsv, fetchTipsData, fetchMarketQuotesData, loadMarketData, nextBondTradingDay,
// lookupRefCpi (re-exported from shared/src/ref-cpi.js)

// Ref CPI lookup is defined once in shared/src/ref-cpi.js (no-redundancy directive,
// projects/CLAUDE.md §2a). Re-exported here so existing `from './market-data.js'` imports resolve.
export { lookupRefCpi } from './ref-cpi.js';
import { monthlyCpiMap } from './ref-cpi.js';
import { parseTipsQuotes, parseDownloadDate, downloadDateIso } from './market-quotes.js';
import { yieldFromPrice } from './bond-math.js';
import { localDate, toIsoDate, nextBusinessDay, parseHolidaySet } from './settlement.js';
import { parseCsv as parseCsvRows } from './csv.js';
import { parseRefCpiRows } from './ref-cpi.js';
import { marketTipsRowsFromYieldCurves } from './yield-curve-stores.js';

export const R2_ROOT = 'https://pub-ba11062b177640459f72e0a88d0261ae.r2.dev';
const BASE_URL = R2_ROOT + '/Treasuries';

const TIPS_URL = R2_ROOT + '/TIPS';

// Next bond trading day after isoDateStr (skips weekends + SIFMA bond-market holidays), as an
// ISO string in, ISO string out -- a thin wrapper so callers here keep working with dates the way
// this module's CSVs already do, while the actual weekend/holiday-skip logic lives once in
// shared/src/settlement.js (nextBusinessDay), imported by every app that needs it.
export function nextBondTradingDay(isoDateStr, holidaySet) {
  return toIsoDate(nextBusinessDay(localDate(isoDateStr), holidaySet));
}

// The CSV parse is defined once, in shared/src/csv.js (no-redundancy directive,
// projects/CLAUDE.md §2a). Re-exported here so existing `from './market-data.js'` imports
// resolve, the same way lookupRefCpi is.
export { parseCsvRows as parseCsv };

// Parses TIPS reference data (S2, TIPS/TipsRef.csv), FiscalData's immutable per-CUSIP
// metadata -- knowledge/DATA_DICTIONARY.md#s2. One implementation, used by fetchAuxTipsData()
// below and by any other caller that needs S2 without the RefCPI/YieldCurves fetches that
// function bundles with it (projects/CLAUDE.md §2a).
// Returns: [{ cusip, maturity, datedDate, coupon, datedDateRefCpi, term }]
export function parseTipsRefRows(text) {
  return parseCsvRows(text).map(r => ({
    cusip:     r.cusip,
    maturity:  r.maturity,
    datedDate: r.datedDate,
    coupon:    parseFloat(r.coupon),
    // `baseCpi` is the pre-rename header; read both while R2 still carries files written
    // before the rename (DD S2, "dated date Ref CPI").
    datedDateRefCpi: parseFloat(r.datedDateRefCpi ?? r.baseCpi),
    term:      r.term,
    originalIssueDate: r.originalIssueDate,
  }));
}

// RefCPI (S3) and TIPS reference data (S2) alone, for an app that needs no quotes or yields.
// Each returns the rows the matching parse below produces; throws on an HTTP error.
export async function fetchRefCpiRows() {
  const res = await fetch(TIPS_URL + '/RefCPI.csv', { cache: 'no-cache' });
  if (!res.ok) throw new Error('RefCPI.csv: HTTP ' + res.status);
  return parseRefCpiRows(await res.text());
}

export async function fetchTipsRefRows() {
  const res = await fetch(TIPS_URL + '/TipsRef.csv', { cache: 'no-cache' });
  if (!res.ok) throw new Error('TipsRef.csv: HTTP ' + res.status);
  return parseTipsRefRows(await res.text());
}

// The monthly CPI-U NSA of CPI (S8, bls/CPI.csv) as { 'YYYY-M': value } (month 1-12, not
// zero-padded), the map refCpiFromMonthly() of ref-cpi.js reads. Throws on an HTTP error.
export async function fetchMonthlyCpiNsa() {
  const res = await fetch(R2_ROOT + '/bls/CPI.csv', { cache: 'no-cache' });
  if (!res.ok) throw new Error('CPI.csv: HTTP ' + res.status);
  return monthlyCpiMap(parseCsvRows(await res.text()).map(r => ({ year: r.Year, period: r.Period, value: parseFloat(r.NSA) })));
}

export { parseRefCpiRows };

// Fetches RefCPI.csv, TipsRef.csv, YieldCurves.csv (Yield curves, S13), and BondHolidaysSifma.csv from R2 --
// shared by both fetchTipsData() (FedInvest) and fetchMarketQuotesData() (Market quotes) so the
// parsing isn't duplicated between the two sources (projects/CLAUDE.md §2a).
// Throws on HTTP errors for RefCPI/TipsRef/YieldCurves; holidays are optional (3s timeout).
async function fetchAuxTipsData() {
  const [refCpiRes, tipsRefRes, saSaoRes] = await Promise.all([
    fetch(TIPS_URL + '/RefCPI.csv', { cache: 'no-cache' }),
    fetch(TIPS_URL + '/TipsRef.csv', { cache: 'no-cache' }),
    fetch(BASE_URL + '/YieldCurves.csv', { cache: 'no-cache' }),
  ]);
  if (!refCpiRes.ok) throw new Error('RefCPI.csv: HTTP ' + refCpiRes.status);
  if (!tipsRefRes.ok) throw new Error('TipsRef.csv: HTTP ' + tipsRefRes.status);
  if (!saSaoRes.ok) throw new Error('YieldCurves.csv: HTTP ' + saSaoRes.status);

  let bondHolidays = new Set();
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3000);
    const holidayRes = await fetch(R2_ROOT + '/misc/BondHolidaysSifma.csv', { signal: ctrl.signal });
    clearTimeout(timer);
    if (holidayRes.ok) bondHolidays = parseHolidaySet(parseCsvRows(await holidayRes.text(), false));
  } catch (_) { /* unavailable -- T+1 falls back to weekend-skip only */ }

  const refCpiRows = parseRefCpiRows(await refCpiRes.text());

  const tipsRefRows = parseTipsRefRows(await tipsRefRes.text());

  // YieldCurves.csv (Yield curves, S13), written by YieldCurves/scripts/updateYieldCurveDataSets.js:
  // its Market TIPS security rows, read by shared/src/yield-curve-stores.js#marketTipsRowsFromYieldCurves.
  // Only sa_yield is consumed (2.0 §Within-Year Allocation Policy); the ask and SAO Yield are
  // read but unused here.
  const saSaoRows = marketTipsRowsFromYieldCurves(await saSaoRes.text()).map(r => ({
    cusip:    r.cusip,
    saYield:  parseFloat(r.sa_yield),
  }));

  return { refCpiRows, tipsRefRows, saSaoRows, bondHolidays };
}

// Fetches YieldsFromFedInvestPrices.csv and the auxiliary stores from R2, parses and types the rows.
// Returns: { yieldsRows, refCpiRows }
// Throws on HTTP errors.

export async function fetchTipsData() {
  const [yieldsRes, aux] = await Promise.all([
    fetch(BASE_URL + '/YieldsFromFedInvestPrices.csv', { cache: 'no-cache' }),
    fetchAuxTipsData(),
  ]);
  if (!yieldsRes.ok) throw new Error('YieldsFromFedInvestPrices.csv: HTTP ' + yieldsRes.status);
  const { refCpiRows, tipsRefRows, saSaoRows, bondHolidays } = aux;

  const yieldsRows = parseFedInvestTipsRows(await yieldsRes.text(), tipsRefRows);

  return { yieldsRows, refCpiRows, tipsRefRows, saSaoRows, bondHolidays };
}

// Parses a file in the composition of YieldsFromFedInvestPrices (S1): row 1 = settlement date, row 2 =
// header, rows 3+ = data. Keeps the TIPS rows. One implementation for the live S1 and for the file
// of a past trading day (scripts/getFedInvestPricesForDate.js), so Explore reads a past day the way
// the dormant source reads today. The dated date Ref CPI of each TIPS is the one tipsRefRows
// (parseTipsRefRows) holds for its CUSIP, or null.
export function parseFedInvestTipsRows(text, tipsRefRows) {
  const tipsRefByCusip = new Map(tipsRefRows.map(r => [r.cusip, r]));
  const lines = text.trim().split('\n');
  const settlementDate = lines[0].trim();
  return parseCsvRows(lines.slice(1).join('\n'))
    .filter(r => r.type === 'TIPS')
    .map(r => ({
      settlementDate,
      cusip:    r.cusip,
      maturity: r.maturity,
      coupon:   parseFloat(r.coupon),
      datedDateRefCpi:  tipsRefByCusip.get(r.cusip)?.datedDateRefCpi ?? null,
      price:    parseFloat(r.price)  || null,
      yield:    parseFloat(r.yield)  || null,
    }));
}

// Fetches MarketQuotes.csv from R2 (ask price; yield is computed from that price via the shared
// yieldFromPrice(), see 4.1.1 Fetch and parse market quotes). datedDateRefCpi comes from TipsRef.csv (Market
// quotes does not carry it). Settlement is T+1 from the Download Date (real broker trade
// settlement), unlike FedInvest's T=0 (1.1_Download_FedInvest_Prices.md
// #determine-settlement-date) -- see 4.1_Load_Market_Data.md §Source selection.
// Returns the same shape as fetchTipsData(): { yieldsRows, refCpiRows, tipsRefRows, bondHolidays }
// Throws on HTTP errors.
//
// Returns both `asOfDate` (the Download Date -- "today", analogous to
// FedInvest's own settlementDate row) and each yieldsRow's `settlementDate` (asOfDate's
// T+1, used for the yield/duration math). Callers deriving a "next trading day from
// today" default (e.g. the Trade Ticket's Ref CPI date) must use `asOfDate`, not
// yieldsRows[].settlementDate -- that's already T+1 and would double-advance.
// The single decision point for which source the app prices from (3.1 §4.0 Yield Sources).
// FedInvest is dormant, kept as a cross-check path; flip this to 'fedinvest' to use it.
// Nothing outside this module chooses a source: every caller goes through loadMarketData(), so a
// script cannot silently price off the dormant source while the app prices off the live one.
const YIELD_SOURCE = 'market';

// The one entry point for market data. Returns the raw rows plus the dates whose derivation is
// source-dependent, so no caller has to know -- or can get wrong -- which source is active.
// Callers build TIPS market data themselves via buildTipsMarketData (TipsLadderManager's
// rebalance-lib.js): this module is a leaf and does not import an orchestrator
// (TipsLadderManager knowledge/4.1_Load_Market_Data.md §Source selection).
export async function loadMarketData() {
  const d = YIELD_SOURCE === 'fedinvest' ? await fetchTipsData() : await fetchMarketQuotesData();
  const { yieldsRows, refCpiRows, tipsRefRows, saSaoRows, bondHolidays, asOfDate } = d;
  const settleDateStr = yieldsRows[0]?.settlementDate;
  if (!settleDateStr) throw new Error('No market data returned for source: ' + YIELD_SOURCE);
  // FedInvest's settleDateStr IS "today" (T), so trade === settle there; Market quotes' is already
  // T+1, so its "today"/trade reference is the download date.
  const tradeDateStr = YIELD_SOURCE === 'fedinvest' ? settleDateStr : asOfDate;
  return {
    source: YIELD_SOURCE,
    yieldsRows, refCpiRows, tipsRefRows, saSaoRows, bondHolidays, asOfDate,
    saYieldByCusip: new Map(saSaoRows.map(r => [r.cusip, r.saYield])),
    settleDateStr,
    tradeDateStr,
    defaultRefCpiDateStr: nextBondTradingDay(tradeDateStr, bondHolidays),
  };
}

export async function fetchMarketQuotesData() {
  const [quotesRes, aux] = await Promise.all([
    fetch(BASE_URL + '/MarketQuotes.csv', { cache: 'no-cache' }),
    fetchAuxTipsData(),
  ]);
  if (!quotesRes.ok) throw new Error('MarketQuotes.csv: HTTP ' + quotesRes.status);
  const { refCpiRows, tipsRefRows, saSaoRows, bondHolidays } = aux;
  const tipsRefByCusip = new Map(tipsRefRows.map(r => [r.cusip, r]));

  const quotesText = await quotesRes.text();
  const asOfDate = downloadDateIso(parseDownloadDate(quotesText));
  if (!asOfDate) throw new Error('MarketQuotes.csv: no Download Date line found');
  const settlementDate = nextBondTradingDay(asOfDate, bondHolidays);
  const settlementDateObj = localDate(settlementDate);

  const yieldsRows = parseTipsQuotes(quotesText).map(r => {
    const ref = tipsRefByCusip.get(r.cusip);
    const maturity = r.maturity || ref?.maturity;
    const maturityDateObj = localDate(maturity);
    const price = isNaN(r.askPrice) ? null : r.askPrice;
    const yld = (price != null && maturityDateObj)
      ? yieldFromPrice(price, r.coupon, settlementDateObj, maturityDateObj)
      : null;
    return {
      settlementDate,
      cusip:    r.cusip,
      maturity,
      coupon:   r.coupon,
      datedDateRefCpi:  ref?.datedDateRefCpi ?? null,
      price,
      yield:    yld,
    };
  });

  return { yieldsRows, refCpiRows, tipsRefRows, saSaoRows, bondHolidays, asOfDate };
}
