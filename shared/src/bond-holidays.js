// bond-holidays.js — the US Bond Holidays of misc/BondHolidaysSifma.csv (S16).
// Spec: knowledge/1.19_Update_Bond_Holidays.md
//
// Two independent derivations of the same dates, so that one verifies the other:
//   parseSifmaHolidays(html)  what SIFMA publishes (authoritative: it states the judgment calls)
//   computeBondHolidays(year) what the market-holiday rules give (the check)
// compareHolidays() states where they disagree. Neither is a fallback for the other.

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August',
  'September', 'October', 'November', 'December'];
const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const pad = n => String(n).padStart(2, '0');
const isoOf = d => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const utc = (y, m, d) => new Date(Date.UTC(y, m - 1, d));
const addDays = (d, n) => new Date(d.getTime() + n * 86400000);

// nth (1-based) weekday of a month; n = -1 is the last.
function nthWeekday(y, m, weekday, n) {
  if (n > 0) {
    const first = utc(y, m, 1);
    return addDays(first, (weekday - first.getUTCDay() + 7) % 7 + 7 * (n - 1));
  }
  const last = utc(y, m + 1, 0);
  return addDays(last, -((last.getUTCDay() - weekday + 7) % 7));
}

// Gregorian Easter Sunday (anonymous / Meeus algorithm).
function easterSunday(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return utc(y, month, day);
}

// A fixed-date holiday: a Sunday one closes the Monday; a Saturday one closes the Friday before
// (satFriday) or closes nothing on a weekday (!satFriday).
function observed(date, satFriday) {
  const dow = date.getUTCDay();
  if (dow === 6) return satFriday ? addDays(date, -1) : null;
  if (dow === 0) return addDays(date, 1);
  return date;
}

// The Bond Holidays of one calendar year, ascending: [{ iso: 'YYYY-MM-DD', name }].
export function computeBondHolidays(year) {
  const rows = [
    ['New Year\'s Day', observed(utc(year, 1, 1), false)],
    ['Martin Luther King Day', nthWeekday(year, 1, 1, 3)],
    ['Presidents Day', nthWeekday(year, 2, 1, 3)],
    ['Good Friday', addDays(easterSunday(year), -2)],
    ['Memorial Day', nthWeekday(year, 5, 1, -1)],
    ['Juneteenth', observed(utc(year, 6, 19), true)],
    ['U.S. Independence Day', observed(utc(year, 7, 4), true)],
    ['Labor Day', nthWeekday(year, 9, 1, 1)],
    ['Columbus Day', nthWeekday(year, 10, 1, 2)],
    ['Veterans Day', observed(utc(year, 11, 11), false)],
    ['Thanksgiving Day', nthWeekday(year, 11, 4, 4)],
    ['Christmas Day', observed(utc(year, 12, 25), true)],
  ];
  return rows.filter(([, d]) => d && d.getUTCFullYear() === year)
    .map(([name, d]) => ({ iso: isoOf(d), name }))
    .sort((a, b) => a.iso.localeCompare(b.iso));
}

// ── SIFMA page ───────────────────────────────────────────────────────────────
// sifma.org/resources/guides-playbooks/holiday-schedule is a Next.js page: its data is in the
// `self.__next_f.push([1,"..."])` chunks, one JSON element tree per row, linked by "$<id>" or
// "$L<id>" references. The U.S. section is the row holding id "us"; the U.K. and Japan sections
// are other rows. Following the references from the U.S. row (and nowhere else) reads only U.S.
// holidays. A holiday is a card: an h3 (name), a span (its full-close date) and a p (early close,
// if any). A card with no span (Good Friday 2026: an early close only) closes nothing.

const REF = /^\$L?([0-9a-f]+)$/;

function flightRows(html) {
  let flight = '';
  for (const m of html.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g)) flight += JSON.parse(m[1]);
  const rows = new Map();
  for (const line of flight.split('\n')) {
    const m = line.match(/^([0-9a-f]+):(.*)$/);
    if (!m) continue;
    try { rows.set(m[1], JSON.parse(m[2])); } catch { /* not an element row */ }
  }
  return rows;
}

function hasUsAnchor(node) {
  if (Array.isArray(node)) return node.some(hasUsAnchor);
  if (node && typeof node === 'object') return node.id === 'us' || Object.values(node).some(hasUsAnchor);
  return false;
}

function textOf(node, rows) {
  if (typeof node !== 'string') return null;
  const ref = node.match(REF);
  return ref && rows.has(ref[1]) ? textOf(rows.get(ref[1]), rows) : node;
}

function collectCards(node, rows, seen, out) {
  if (typeof node === 'string') {
    const ref = node.match(REF);
    if (ref && rows.has(ref[1]) && !seen.has(ref[1])) { seen.add(ref[1]); collectCards(rows.get(ref[1]), rows, seen, out); }
    return;
  }
  if (Array.isArray(node)) {
    // A card's parts may be references to other rows (Juneteenth's date is one).
    const kids = node[0] === '$' && node[1] === 'div' && node[3] && Array.isArray(node[3].children)
      ? node[3].children.map(k => (typeof k === 'string' && REF.test(k) && rows.get(k.match(REF)[1])) || k) : null;
    const part = tag => kids && kids.find(k => Array.isArray(k) && k[1] === tag);
    if (part('h3') && part('span')) {
      out.push({ name: textOf(part('h3')[3].children, rows), date: textOf(part('span')[3].children, rows) });
      return;
    }
    if (kids && part('h3')) return; // a card with no full-close date
    node.forEach(n => collectCards(n, rows, seen, out));
    return;
  }
  if (node && typeof node === 'object') Object.values(node).forEach(n => collectCards(n, rows, seen, out));
}

const cleanName = s => s.replace(/\u2019/g, '\'').replace(/\s*\(observed\)\s*$/i, '').replace(/^New Year's Day.*/, 'New Year\'s Day').trim();

// The full-close dates SIFMA recommends for the U.S., every year the page states, weekends dropped,
// ascending: [{ iso, name }]. Throws when the U.S. section or its cards cannot be found.
export function parseSifmaHolidays(html) {
  const rows = flightRows(html);
  const usRow = [...rows.entries()].find(([, v]) => hasUsAnchor(v));
  if (!usRow) throw new Error('SIFMA page: U.S. section not found');
  const cards = [];
  collectCards(usRow[1], rows, new Set([usRow[0]]), cards);

  const seen = new Set();
  const out = [];
  for (const { name, date } of cards) {
    const m = date && date.match(/^(?:[A-Z][a-z]+), ([A-Z][a-z]+) (\d{1,2}), (\d{4})$/);
    const month = m && MONTH_NAMES.indexOf(m[1]) + 1;
    if (!month) continue;
    const d = utc(+m[3], month, +m[2]);
    if (d.getUTCDay() === 0 || d.getUTCDay() === 6) continue;
    const row = { iso: isoOf(d), name: cleanName(name) };
    if (!seen.has(row.iso + row.name)) { seen.add(row.iso + row.name); out.push(row); }
  }
  if (!out.length) throw new Error('SIFMA page: no holiday cards found in the U.S. section');
  return out.sort((a, b) => a.iso.localeCompare(b.iso));
}

// Where SIFMA's dates and the rules' dates disagree, from `fromIso` on. A year SIFMA states in full
// (at least 9 dates) must equal the computed year; a year it states in part (the next New Year's
// Day) must lie within the computed year. Returns { onlySifma, onlyComputed } as ISO date arrays.
export function compareHolidays(sifmaRows, fromIso) {
  const byYear = new Map();
  for (const r of sifmaRows) {
    const y = +r.iso.slice(0, 4);
    byYear.set(y, [...(byYear.get(y) || []), r.iso]);
  }
  const onlySifma = [], onlyComputed = [];
  for (const [year, dates] of byYear) {
    const computed = computeBondHolidays(year).map(r => r.iso);
    onlySifma.push(...dates.filter(d => d >= fromIso && !computed.includes(d)));
    if (dates.length >= 9) onlyComputed.push(...computed.filter(d => d >= fromIso && !dates.includes(d)));
  }
  return { onlySifma: onlySifma.sort(), onlyComputed: onlyComputed.sort() };
}

// The latest year for which SIFMA states a full year (at least 9 dates), or null.
export function lastFullYear(sifmaRows) {
  const counts = new Map();
  for (const r of sifmaRows) counts.set(+r.iso.slice(0, 4), (counts.get(+r.iso.slice(0, 4)) || 0) + 1);
  const full = [...counts].filter(([, n]) => n >= 9).map(([y]) => y);
  return full.length ? Math.max(...full) : null;
}

// One CSV line: "Weekday, Month D, YYYY",Name — the format of S16 (no header row).
export function formatHolidayRow({ iso, name }) {
  const [y, m, d] = iso.split('-').map(Number);
  return `"${WEEKDAY_NAMES[utc(y, m, d).getUTCDay()]}, ${MONTH_NAMES[m - 1]} ${d}, ${y}",${name}`;
}
