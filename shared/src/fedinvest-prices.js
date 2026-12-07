// fedinvest-prices.js — FedInvest (E1) price-row parsing, TIPS/Treasury selection, yield
// calculation and S1 (YieldsFromFedInvestPrices.csv) serialization, and the parse of S1 text.
// Spec: knowledge/1.1_Download_FedInvest_Prices.md; the parse of S1,
// knowledge/1.3.1_Parse_Sources_And_Calculate_Yields.md#parse-fedinvest-prices.
//
// Shared by scripts/getYieldsFedInvest.js (the daily job: all four E1 types, uploads S1 to
// R2) and scripts/getFedInvestPricesForDate.js (the historical tool: TIPS only, writes a
// local file in S1's composition). Both scripts still run their own HTTP session/CSRF
// dance against FedInvest's endpoints — that part differs (today's endpoint vs. the
// date-selection flow) and is not shared — but the row parsing, selection and yield rules
// below are the same transformation in both, so per projects/CLAUDE.md §2a this is their
// one implementation.

import { yieldFromPrice } from './bond-math.js';
import { localDate } from './settlement.js';
import { parseCsv, parseCsvWithPreamble } from './csv.js';

// E1 SECURITY TYPE values 1.1.2 keeps. FRN and every other type is dropped by omission —
// a caller filters parseFedInvestPriceRows()'s output against this set (or a subset of it,
// as the historical tool does with TIPS alone).
export const FEDINVEST_TYPES = new Set(['TIPS', 'MARKET BASED BILL', 'MARKET BASED NOTE', 'MARKET BASED BOND']);

// spec: 1.1_Download_FedInvest_Prices.md#select-prices
// Parses E1's CSV price-table rows (CUSIP,SECURITY TYPE,RATE,MATURITY DATE,CALL DATE,BUY,
// SELL,END OF DAY,...) into one object per CUSIP data row. `maturity` is left as E1 states
// it (MM/DD/YYYY); `coupon`/`buy`/`sell`/`eod` are parsed floats, each falling through to 0
// on a blank or unparseable cell.
export function parseFedInvestPriceRows(text) {
  return text.trim().split('\n')
    .filter(l => /^[A-Z0-9]{9},/.test(l))   // CUSIP data rows only
    .map(line => {
      const c = line.split(',').map(s => s.trim());
      return {
        cusip:    c[0],
        type:     c[1],
        coupon:   parseFloat(c[2]),
        maturity: c[3],
        buy:      parseFloat(c[5]) || 0,
        sell:     parseFloat(c[6]) || 0,
        eod:      parseFloat(c[7]) || 0,
      };
    });
}

// spec: 1.1_Download_FedInvest_Prices.md#select-prices
// The BUY price, the SELL price where BUY is empty or zero, the END OF DAY price where
// both are. Null when a row has none of the three.
export function selectPrice(row) {
  return row.buy || row.sell || row.eod || null;
}

// FedInvest maturity dates are MM/DD/YYYY — convert to YYYY-MM-DD.
export function parseFedInvestDate(str) {
  const [m, d, y] = str.split('/').map(Number);
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

// spec: 1.1_Download_FedInvest_Prices.md#select-prices
// One parsed E1 row as a priced security: E1's RATE and MATURITY DATE (converted to
// YYYY-MM-DD) and the BUY/SELL/END OF DAY price selection. The same for every security type.
export function selectPricedSecurity(row) {
  return {
    type: row.type, cusip: row.cusip,
    maturity: parseFedInvestDate(row.maturity), coupon: row.coupon,
    price: selectPrice(row),
  };
}

// spec: 1.1_Download_FedInvest_Prices.md#calculate-yields
// Yield of a selected security's Price at settleDateStr (a YYYY-MM-DD string), via
// shared/src/bond-math.js#yieldFromPrice. Null for a security with no price.
export function yieldForSecurity(security, settleDateStr) {
  if (!security.price) return null;
  return yieldFromPrice(security.price, security.coupon, localDate(settleDateStr), localDate(security.maturity));
}

// spec: 1.1_Download_FedInvest_Prices.md#calculate-yields
// Serializes S1 in its composition (DATA_DICTIONARY.md#s1): the settlement date on line 1,
// the header, then one line per row. `formatYield` lets a caller keep its own existing
// number formatting — getYieldsFedInvest.js writes toFixed(8), getFedInvestPricesForDate.js
// writes the number unformatted; both are preserved as-is rather than unified.
export function serializeS1(settleDateStr, rows, formatYield = (y) => (y ?? '')) {
  const header = 'type,cusip,maturity,coupon,price,yield';
  const lines = rows.map(r =>
    [r.type, r.cusip, r.maturity, r.coupon, r.price ?? '', formatYield(r.yield)].join(',')
  );
  return [settleDateStr, header, ...lines].join('\n') + '\n';
}

// spec: 1.3.1_Parse_Sources_And_Calculate_Yields.md#parse-fedinvest-prices (1.3.1.1)
// Parses S1 text (the inverse of serializeS1): the Settlement Date on the line before the
// header, the first line whose first cell is `type` (csv.js#parseCsvWithPreamble), then one row
// per security, its cells as written and its settlementDate added. The TIPS Prices are the rows
// of type TIPS and the Treasury Prices every other row.
//
// Returns { tips, nominals, settlementDate }. Throws when the text has no header line or no
// Settlement Date line.
export function parseFedInvestPrices(text) {
  const s1 = parseCsvWithPreamble(text, 'type');
  if (!s1) throw new Error('YieldsFromFedInvestPrices (S1) has no header line.');
  const settlementDate = (s1.preamble[0] || [])[0] || '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(settlementDate)) throw new Error('YieldsFromFedInvestPrices (S1) has no Settlement Date line.');
  const rows = s1.rows.map(r => ({ ...r, settlementDate }));
  return { tips: rows.filter(r => r.type === 'TIPS'), nominals: rows.filter(r => r.type !== 'TIPS'), settlementDate };
}

// ── FedInvestPriceYieldHistory (S26) ─────────────────────────────────────────────
// spec: 1.1_Download_FedInvest_Prices.md#calculate-yields
// The columns of one security of a day, in the order of its values (DATA_DICTIONARY.md#s26).
export const FEDINVEST_HISTORY_COLUMNS = ['type', 'cusip', 'maturity', 'coupon',
  'priceBuy', 'priceSell', 'priceEod', 'yieldBuy', 'yieldSell', 'yieldEod'];

// A yield as S26 states it: a decimal to 8 places, null where the price is missing or has no yield.
function historyYield(price, coupon, maturityIso, settleDateStr) {
  if (!price) return null;
  const y = yieldForSecurity({ price, coupon, maturity: maturityIso }, settleDateStr);
  return Number.isFinite(y) ? Number(y.toFixed(8)) : null;
}

// spec: 1.1_Download_FedInvest_Prices.md#calculate-yields
// One parsed E1 row (parseFedInvestPriceRows) as the values of an S26 security: the Buy, Sell and End of Day
// prices E1 states, each null where E1 states none or zero, and the Yield of each price at the Settlement Date.
export function historyRow(row, settleDateStr) {
  const maturity = parseFedInvestDate(row.maturity);
  const [priceBuy, priceSell, priceEod] = [row.buy || null, row.sell || null, row.eod || null];
  return [row.type, row.cusip, maturity, row.coupon, priceBuy, priceSell, priceEod,
    historyYield(priceBuy, row.coupon, maturity, settleDateStr),
    historyYield(priceSell, row.coupon, maturity, settleDateStr),
    historyYield(priceEod, row.coupon, maturity, settleDateStr)];
}

// spec: 1.1_Download_FedInvest_Prices.md#calculate-yields
// The S26 securities of a day: one per parsed E1 row whose type is one of FEDINVEST_TYPES.
export function historyDay(priceRows, settleDateStr) {
  return priceRows.filter(r => FEDINVEST_TYPES.has(r.type)).map(r => historyRow(r, settleDateStr));
}

// spec: 1.1_Download_FedInvest_Prices.md#calculate-yields
// S26 with the day set to the given securities, replacing a day of the same date. `history` is the parsed
// store, or null when none exists, which starts an empty one. The days are in ascending date order.
export function mergeHistoryDay(history, settleDateStr, day) {
  const base = history ?? { columns: FEDINVEST_HISTORY_COLUMNS, days: {} };
  if (JSON.stringify(base.columns) !== JSON.stringify(FEDINVEST_HISTORY_COLUMNS)) {
    throw new Error('FedInvestPriceYieldHistory (S26) has columns other than those this code writes; nothing merged.');
  }
  const days = { ...base.days, [settleDateStr]: day };
  return { columns: base.columns, days: Object.fromEntries(Object.keys(days).sort().map(d => [d, days[d]])) };
}

// spec: 1.1_Download_FedInvest_Prices.md#calculate-yields
// S26 as JSON text, one security to a line.
export function serializeHistory(history) {
  const days = Object.entries(history.days).map(([d, rows]) =>
    `${JSON.stringify(d)}:[\n${rows.map(r => JSON.stringify(r)).join(',\n')}\n]`);
  return `{"columns":${JSON.stringify(history.columns)},\n"days":{\n${days.join(',\n')}\n}}\n`;
}
