// fedinvest-prices.test.js — Regression coverage for shared/src/fedinvest-prices.js.
// Run: node shared/tests/fedinvest-prices.test.js
//
// Added when scripts/getYieldsFedInvest.js and scripts/getFedInvestPricesForDate.js's separate
// copies of the 1.1.2/1.1.3 merge rules were consolidated onto this module (projects/CLAUDE.md
// §2a no-redundancy directive). Pins the selection rules knowledge/1.1_Download_FedInvest_Prices.md
// #select-prices states: the BUY/SELL/END OF DAY price fallback, an FRN dropped by the type filter,
// and each security's coupon and maturity as E1 states them.

import {
  FEDINVEST_TYPES, parseFedInvestPriceRows,
  selectPrice, selectPricedSecurity, parseFedInvestPrices, serializeS1,
  FEDINVEST_HISTORY_COLUMNS, historyRow, historyDay, mergeHistoryDay, serializeHistory, yieldForSecurity,
} from '../src/fedinvest-prices.js';

let pass = 0, fail = 0;
const ok = (cond, msg) => { if (cond) { pass++; } else { fail++; console.error('  ✗ ' + msg); } };

// ── selectPrice: SELL and END OF DAY fallback ──────────────────────────────────
ok(selectPrice({ buy: 101.5, sell: 0, eod: 0 }) === 101.5, 'selectPrice takes BUY when present');
ok(selectPrice({ buy: 0, sell: 99.75, eod: 0 }) === 99.75, 'selectPrice falls through to SELL when BUY is 0');
ok(selectPrice({ buy: 0, sell: 0, eod: 100.125 }) === 100.125, 'selectPrice falls through to END OF DAY when BUY and SELL are both 0');
ok(selectPrice({ buy: 0, sell: 0, eod: 0 }) === null, 'selectPrice is null when all three are 0');

// ── parseFedInvestPriceRows + FEDINVEST_TYPES: FRN dropped ─────────────────────
{
  const csv = [
    '912828AB1,TIPS,0.125,01/15/2030,,101.500000,101.450000,101.480000',
    '912828AB2,FRN,0.000,01/15/2027,,99.900000,99.890000,99.895000',
    '912828AB3,MARKET BASED NOTE,1.250,01/15/2032,,98.500000,98.400000,98.450000',
  ].join('\n');
  const rows = parseFedInvestPriceRows(csv).filter(r => FEDINVEST_TYPES.has(r.type));
  ok(rows.length === 2, `FRN dropped by FEDINVEST_TYPES filter: expected 2 rows, got ${rows.length}`);
  ok(!rows.some(r => r.type === 'FRN'), 'no FRN row survives the type filter');
  ok(rows.some(r => r.cusip === '912828AB1' && r.type === 'TIPS'), 'TIPS row kept');
  ok(rows.some(r => r.cusip === '912828AB3' && r.type === 'MARKET BASED NOTE'), 'MARKET BASED NOTE row kept');
}

// ── selectPricedSecurity: every type takes E1's own RATE and MATURITY DATE ─────
{
  const tips = { cusip: '912828ZZ9', type: 'TIPS', coupon: 0.00125, maturity: '01/15/2031', buy: 102.0, sell: 0, eod: 0 };
  const sel1 = selectPricedSecurity(tips);
  ok(sel1.maturity === '2031-01-15', "a TIPS takes E1's MATURITY DATE");
  ok(sel1.coupon === 0.00125, "a TIPS takes E1's RATE");
  ok(sel1.price === 102.0, 'a TIPS keeps its selected price');

  const bond = { cusip: '912828XY1', type: 'MARKET BASED BOND', coupon: 0.025, maturity: '02/15/2045', buy: 0, sell: 97.25, eod: 0 };
  const sel2 = selectPricedSecurity(bond);
  ok(sel2.maturity === '2045-02-15', 'maturity converted from MM/DD/YYYY to YYYY-MM-DD');
  ok(sel2.coupon === 0.025, "non-TIPS keeps E1's RATE");
  ok(sel2.price === 97.25, 'price falls through BUY(0) to SELL');
}

// ── parseFedInvestPrices: S1 text, the inverse of serializeS1 ──────────────────
{
  const text = serializeS1('2026-11-03', [
    { type: 'TIPS', cusip: '912828AB1', maturity: '2030-01-15', coupon: 0.00125, price: 101.5, yield: 0.01 },
    { type: 'MARKET BASED NOTE', cusip: '912828AB3', maturity: '2032-01-15', coupon: 1.25, price: 98.5, yield: 0.04 },
  ]);
  const p = parseFedInvestPrices(text);
  ok(p.settlementDate === '2026-11-03', 'parseFedInvestPrices: the Settlement Date of the first line');
  ok(p.tips.length === 1 && p.tips[0].cusip === '912828AB1' && p.tips[0].price === '101.5', 'parseFedInvestPrices: the TIPS rows, cells as written');
  ok(p.nominals.length === 1 && p.nominals[0].type === 'MARKET BASED NOTE', 'parseFedInvestPrices: every other row is a nominal');
  ok([...p.tips, ...p.nominals].every(r => r.settlementDate === '2026-11-03'), 'parseFedInvestPrices: every row has the Settlement Date');
  const throws = s => { try { parseFedInvestPrices(s); return false; } catch { return true; } };
  ok(throws('cusip,price\nX,100\n'), 'parseFedInvestPrices: no header line throws');
  ok(throws('type,cusip\nTIPS,X\n'), 'parseFedInvestPrices: no Settlement Date line throws');
}

// ── FedInvestPriceYieldHistory (S26): a day, its merge and its text ────────────
{
  const csv = [
    '912828AB1,TIPS,0.00125,01/15/2030,,101.500000,101.450000,101.480000',
    '912828AB2,FRN,0.000,01/15/2027,,99.900000,99.890000,99.895000',
    '912828AB3,MARKET BASED NOTE,0.0125,01/15/2032,,0.000000,98.400000,98.450000',
    '912828AB4,MARKET BASED BILL,0.000,02/15/2027,,0.000000,0.000000,0.000000',
  ].join('\n');
  const rows = parseFedInvestPriceRows(csv);
  const day = historyDay(rows, '2026-11-03');
  const col = name => FEDINVEST_HISTORY_COLUMNS.indexOf(name);
  ok(day.length === 3 && !day.some(r => r[col('type')] === 'FRN'), 'historyDay: every FEDINVEST_TYPES row and no FRN');
  ok(day.every(r => r.length === FEDINVEST_HISTORY_COLUMNS.length), 'historyDay: one value for each column');

  const tips = day[0];
  ok(tips[col('priceBuy')] === 101.5 && tips[col('priceSell')] === 101.45 && tips[col('priceEod')] === 101.48,
    'historyRow: the Buy, Sell and End of Day prices as E1 states them');
  ok(tips[col('maturity')] === '2030-01-15' && tips[col('coupon')] === 0.00125, 'historyRow: maturity as YYYY-MM-DD, coupon as E1 states it');

  const note = day[1];
  ok(note[col('priceBuy')] === null && note[col('yieldBuy')] === null, 'historyRow: a zero price is null, and so is its yield');
  ok(note[col('priceSell')] === 98.4 && note[col('yieldSell')] > 0, 'historyRow: a price has a yield');
  const bill = day[2];
  ok([4, 5, 6, 7, 8, 9].every(i => bill[i] === null), 'historyRow: a security with no price has no price and no yield');

  // A cross-check, not a restatement: S1's price is the first of Buy, Sell and End of Day that is not null, and its
  // yield is that of the same price at the same date, calculated here through the S1 path (selectPricedSecurity).
  for (const [row, h] of rows.filter(r => FEDINVEST_TYPES.has(r.type)).map((r, i) => [r, day[i]])) {
    const s1 = selectPricedSecurity(row);
    const price = h[col('priceBuy')] ?? h[col('priceSell')] ?? h[col('priceEod')];
    const yld = h[col('yieldBuy')] ?? h[col('yieldSell')] ?? h[col('yieldEod')];
    const s1Yield = yieldForSecurity(s1, '2026-11-03');
    ok(price === s1.price, `S26 and S1 select the same price for ${row.cusip}`);
    ok((yld === null && s1Yield === null) || Math.abs(yld - s1Yield) < 1e-8, `S26 and S1 calculate the same yield for ${row.cusip}`);
  }

  const first = mergeHistoryDay(null, '2026-11-03', day);
  ok(JSON.stringify(first.columns) === JSON.stringify(FEDINVEST_HISTORY_COLUMNS), 'mergeHistoryDay: a missing store starts with the columns');
  const two = mergeHistoryDay(mergeHistoryDay(first, '2026-11-05', day.slice(0, 1)), '2026-11-04', day.slice(0, 2));
  ok(Object.keys(two.days).join() === '2026-11-03,2026-11-04,2026-11-05', 'mergeHistoryDay: the days are in ascending date order');
  ok(mergeHistoryDay(two, '2026-11-04', day).days['2026-11-04'].length === 3, 'mergeHistoryDay: a day of the same date is replaced');
  ok(two.days['2026-11-03'].length === 3, 'mergeHistoryDay: the other days are kept');
  let threw = false;
  try { mergeHistoryDay({ columns: ['type'], days: {} }, '2026-11-03', day); } catch { threw = true; }
  ok(threw, 'mergeHistoryDay: a store with other columns is not merged');

  const text = serializeHistory(two);
  const back = JSON.parse(text);
  ok(JSON.stringify(back) === JSON.stringify(two), 'serializeHistory: the text parses back to the same store');
  ok(text.split('\n').length > Object.keys(two.days).length + 3, 'serializeHistory: one security to a line');
}

console.log(`\n${fail === 0 ? 'PASS' : 'FAIL'} — ${pass} passed, ${fail} failed`);
process.exit(fail === 0 ? 0 : 1);
