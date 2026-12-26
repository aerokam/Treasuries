// settlement.test.js — Regression coverage for shared/src/settlement.js.
// Run: node shared/tests/settlement.test.js
//
// Added when TipsLadderManager/src/data.js's nextBondTradingDay/parseBondHolidays/
// actualPaymentDate were consolidated onto this module's nextBusinessDay/parseHolidaySet
// (projects/CLAUDE.md §2a no-redundancy directive). Existing coverage of these primitives
// was thin and partly self-referential (TipsLadderManager's E2E helper computed its expected
// value with the same functions the app uses, so a shared regression couldn't be caught there) —
// see handoff-shared-data-js.md. These tests pin the one behavior that fails silently if it
// regresses: actualPaymentDate is "on or after" (returns d unchanged if d already IS a trading
// day), not "strictly after" like nextBusinessDay.

import { localDate, toIsoDate, nextBusinessDay, parseHolidaySet, actualPaymentDate, lastBusinessDayOfMonth, marketSettleIso } from '../src/settlement.js';
import { parseCsv } from '../src/csv.js';

const R2 = 'https://pub-ba11062b177640459f72e0a88d0261ae.r2.dev';
const HOLIDAYS_URL = `${R2}/misc/BondHolidaysSifma.csv`;

let pass = 0, fail = 0;
const ok = (cond, msg) => { if (cond) { pass++; } else { fail++; console.error('  ✗ ' + msg); } };

async function main() {
  console.log('Fetching live misc/BondHolidaysSifma.csv ...');
  const res = await fetch(HOLIDAYS_URL, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${HOLIDAYS_URL}: HTTP ${res.status}`);
  const text = await res.text();
  const holidays = parseHolidaySet(parseCsv(text, false));

  // ── parseHolidaySet: real file uses unpadded days ("Friday, July 3, 2026") ──
  ok(holidays.has('2026-07-03'), 'parseHolidaySet picks up single-digit-day "Friday, July 3, 2026" (Independence Day observed)');
  ok(holidays.has('2026-01-19'), 'parseHolidaySet picks up double-digit-day "Monday, January 19, 2026" (MLK Day)');

  // ── The landmine: Independence Day observed, 2026-07-03 (a Friday) pins all three behaviors at once ──
  const jul2 = localDate('2026-07-02');  // Thursday, before the holiday
  const jul3 = localDate('2026-07-03');  // Friday, IS the holiday
  const jul6 = localDate('2026-07-06');  // Monday, next trading day after the holiday weekend

  ok(toIsoDate(nextBusinessDay(jul2, holidays)) === '2026-07-06',
    'nextBusinessDay(Thu Jul 2) skips the Friday holiday + weekend -> Mon Jul 6');

  ok(toIsoDate(actualPaymentDate(jul3, holidays)) === '2026-07-06',
    'actualPaymentDate(Fri Jul 3, a holiday) rolls forward -> Mon Jul 6');

  // This is the one that catches a regression to nextBusinessDay(d) (strictly-after):
  // a date that is ALREADY a trading day must come back unchanged, not advance another day.
  ok(toIsoDate(actualPaymentDate(jul6, holidays)) === '2026-07-06',
    'actualPaymentDate(Mon Jul 6, already a trading day) is UNCHANGED, not advanced to Jul 7');

  // ── actualPaymentDate default holiday set (weekend-only rolling for callers with no data) ──
  const sat = localDate('2026-04-04'); // Saturday
  ok(toIsoDate(actualPaymentDate(sat)) === '2026-04-06', 'actualPaymentDate weekend-only rolling works with default empty holiday set');
  const wed = localDate('2026-04-01'); // ordinary Wednesday
  ok(toIsoDate(actualPaymentDate(wed)) === '2026-04-01', 'actualPaymentDate leaves an ordinary weekday unchanged');

  // ── lastBusinessDayOfMonth: the last weekday that is not a bond holiday ──
  ok(toIsoDate(lastBusinessDayOfMonth(2027, 1)) === '2027-02-26', 'lastBusinessDayOfMonth(Feb 2027) is Fri Feb 26 (Feb 28 is a Sunday)');
  ok(toIsoDate(lastBusinessDayOfMonth(2028, 1)) === '2028-02-29', 'lastBusinessDayOfMonth(Feb 2028) is Tue Feb 29 (leap year)');
  ok(toIsoDate(lastBusinessDayOfMonth(2027, 1, new Set(['2027-02-26']))) === '2027-02-25', 'lastBusinessDayOfMonth skips a holiday on the last weekday');

  // ── marketSettleIso: the Download Date advanced one bond trading day ──
  ok(marketSettleIso('2026-11-06 17:05', new Set()) === '2026-11-09', 'marketSettleIso: a Friday Download Date settles the next Monday');
  ok(marketSettleIso('2026-11-10 17:05', new Set(['2026-11-11'])) === '2026-11-12', 'marketSettleIso: a Bond Holiday is skipped');
  ok(marketSettleIso('2026-11-10 17:05', holidays) === '2026-11-12', 'marketSettleIso: Veterans Day 2026 in the live S16 is skipped');
  ok(marketSettleIso('2026-11-10') === '2026-11-11', 'marketSettleIso: a date with no time, and no holiday set');
  ok(marketSettleIso(null, new Set()) === null && marketSettleIso('11/10/2026', new Set()) === null, 'marketSettleIso: no Download Date gives null');

  console.log(`\n${fail === 0 ? 'PASS' : 'FAIL'} — ${pass} passed, ${fail} failed`);
  process.exit(fail === 0 ? 0 : 1);
}

main().catch(err => { console.error(err); process.exit(1); });
