// Add past trading days to FedInvestPriceYieldHistory (S26), the days FedInvest's date-selection page states
// prices for. Spec: knowledge/1.1_Download_FedInvest_Prices.md §Past trading days.
//
// Usage: node scripts/addFedInvestPastDays.js 2026-11-02 2026-12-04
//
// Every weekday of the range that is not a Bond Holiday and not already a day of S26 is fetched, with a wait
// of 10 to 15 seconds (drawn at random) between one day's fetch and the next. S26 is created when it does not
// exist, and written after each day, so a run that stops keeps the days it added. The run stops at the first
// day whose page does not state that date, whose price table has no rows, or whose fetch fails.

import { parseHolidaySet } from '../shared/src/settlement.js';
import { parseCsv } from '../shared/src/csv.js';
import { parseFedInvestPriceRows, historyDay, mergeHistoryDay } from '../shared/src/fedinvest-prices.js';
import { fetchPricesForDate, shownDateMatches } from './getFedInvestPricesForDate.js';
import { readHistory, writeHistory } from './fedinvestHistoryStore.js';

const R2_BASE = 'https://pub-ba11062b177640459f72e0a88d0261ae.r2.dev';
const MIN_WAIT_MS = 10_000, WAIT_SPREAD_MS = 5_000;

const isoDate = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const sleep = ms => new Promise(r => setTimeout(r, ms));

function weekdays(startIso, endIso) {
  const out = [];
  const [y, m, d] = startIso.split('-').map(Number);
  for (let t = new Date(y, m - 1, d); isoDate(t) <= endIso; t.setDate(t.getDate() + 1)) {
    if (t.getDay() !== 0 && t.getDay() !== 6) out.push(isoDate(t));
  }
  return out;
}

async function main() {
  const [start, end] = process.argv.slice(2);
  if (![start, end].every(s => /^\d{4}-\d{2}-\d{2}$/.test(s || '')) || start > end) {
    console.error('Usage: node scripts/addFedInvestPastDays.js START END   (YYYY-MM-DD, START on or before END)');
    process.exit(2);
  }
  const holidayRes = await fetch(`${R2_BASE}/misc/BondHolidaysSifma.csv`);
  if (!holidayRes.ok) throw new Error(`Bond holidays: HTTP ${holidayRes.status}`);
  const holidays = parseHolidaySet(parseCsv(await holidayRes.text(), false));

  let history = await readHistory();
  console.error(history ? `S26 holds ${Object.keys(history.days).length} days.` : 'S26 does not exist: it is created.');
  const todo = weekdays(start, end).filter(d => !holidays.has(d) && !(history && d in history.days));
  console.error(`${todo.length} days to fetch.`);

  let first = true;
  for (const iso of todo) {
    if (!first) await sleep(MIN_WAIT_MS + Math.random() * WAIT_SPREAD_MS);
    first = false;
    const t0 = Date.now();
    const got = await fetchPricesForDate(iso);
    const tFetch = Date.now();
    if (got === null) throw new Error(`${iso}: FedInvest states no prices.`);
    if (!shownDateMatches(got.shown, iso)) throw new Error(`${iso}: FedInvest states "${got.shown}".`);
    const day = historyDay(parseFedInvestPriceRows(got.text), iso);
    if (!day.length) throw new Error(`${iso}: the price table has no rows of the types S26 holds.`);
    history = mergeHistoryDay(history, iso, day);
    await writeHistory(history);
    const s = ms => (ms / 1000).toFixed(1);
    console.error(`${iso}: ${day.length} securities (fetch ${s(tFetch - t0)} s, write ${s(Date.now() - tFetch)} s).`);
  }
}

main().catch(err => { console.error(err.message); process.exit(1); });
