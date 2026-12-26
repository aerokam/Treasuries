// bond-holidays.test.js — Regression coverage for shared/src/bond-holidays.js.
// Run: node --test shared/tests/bond-holidays.test.js
//
// The expected dates are SIFMA's published U.S. full closes (sifma.org holiday schedule, read 2026-12-26),
// so computeBondHolidays is pinned to what SIFMA states, not to itself.

import test from 'node:test';
import assert from 'node:assert/strict';
import { computeBondHolidays, parseSifmaHolidays, compareHolidays, lastFullYear, formatHolidayRow } from '../src/bond-holidays.js';

const dates = year => computeBondHolidays(year).map(r => r.iso);

test('computeBondHolidays 2027 matches SIFMA (Sunday July 4 closes Monday, Saturday Dec 25 closes Friday)', () => {
  assert.deepEqual(dates(2027), ['2027-01-01', '2027-01-18', '2027-02-15', '2027-03-26', '2027-05-31', '2027-06-18',
    '2027-07-05', '2027-09-06', '2027-10-11', '2027-11-11', '2027-11-25', '2027-12-24']);
});

test('computeBondHolidays 2028 matches SIFMA (Saturday Jan 1 and Saturday Nov 11 close nothing)', () => {
  assert.deepEqual(dates(2028), ['2028-01-17', '2028-02-21', '2028-04-14', '2028-05-29', '2028-06-19',
    '2028-07-04', '2028-09-04', '2028-10-09', '2028-11-23', '2028-12-25']);
});

test('computeBondHolidays 2026 matches SIFMA except Good Friday, which SIFMA made an early close', () => {
  assert.deepEqual(dates(2026), ['2026-01-01', '2026-01-19', '2026-02-16', '2026-04-03', '2026-05-25', '2026-06-19',
    '2026-07-03', '2026-09-07', '2026-10-12', '2026-11-11', '2026-11-26', '2026-12-25']);
});

test('Good Friday follows Easter', () => {
  const gf = y => computeBondHolidays(y).find(r => r.name === 'Good Friday').iso;
  assert.equal(gf(2025), '2025-04-18');
  assert.equal(gf(2027), '2027-03-26');
  assert.equal(gf(2038), '2038-04-23');
});

test('formatHolidayRow writes the S16 format', () => {
  assert.equal(formatHolidayRow({ iso: '2027-07-05', name: 'U.S. Independence Day' }), '"Monday, July 5, 2027",U.S. Independence Day');
});

// A page of the shape SIFMA serves: Flight rows holding element trees, linked by "$L<id>" references.
const card = (name, date, early) => ['$', 'div', null, { children: [
  ['$', 'h3', null, { children: name }],
  ...(date ? [date.startsWith('$') ? date : ['$', 'span', null, { children: date }]] : []),
  ...(early ? [['$', 'p', null, { children: early }]] : []),
] }];
const fixture = () => {
  const rows = [
    ['48', ['$', '$1', '0', { children: [['$', 'div', null, { id: 'us' }], '$L58'] }]],
    ['58', ['$', 'div', null, { children: [
      card('Martin Luther King Day', 'Monday, January 18, 2027'),
      card('Juneteenth', '$L68'),                                                  // date is a row of its own
      card('Good Friday ', null, 'Early Close (12:00 p.m. Eastern Time): Friday, April 3, 2026'), // early close only
      card('U.S. Independence Day (observed)', 'Monday, July 5, 2027'),
      card('Veterans Day', 'Saturday, November 11, 2028'),                          // a weekend: closes nothing
      card('New Year\u2019s Day 2026/2027', 'Friday, January 1, 2027', 'Early Close'),
    ] }]],
    ['68', ['$', 'span', null, { children: 'Friday, June 18, 2027' }]],
    ['49', ['$', '$1', '1', { children: [['$', 'div', null, { id: 'uk' }], '$L59'] }]],
    ['59', ['$', 'div', null, { children: [card('Boxing Day', 'Monday, December 27, 2027')] }]],
  ];
  const flight = rows.map(([id, v]) => `${id}:${JSON.stringify(v)}`).join('\n') + '\n';
  return `<html><script>self.__next_f.push([1,${JSON.stringify(flight)}])</script></html>`;
};

test('parseSifmaHolidays reads the U.S. section only, resolves references, drops early closes and weekends', () => {
  assert.deepEqual(parseSifmaHolidays(fixture()), [
    { iso: '2027-01-01', name: 'New Year\'s Day' },
    { iso: '2027-01-18', name: 'Martin Luther King Day' },
    { iso: '2027-06-18', name: 'Juneteenth' },
    { iso: '2027-07-05', name: 'U.S. Independence Day' },
  ]);
});

test('parseSifmaHolidays fails on a page without the U.S. section', () => {
  assert.throws(() => parseSifmaHolidays('<html></html>'), /U\.S\. section not found/);
});

test('compareHolidays: a full year must equal the rules; a part year must lie within them; the past is ignored', () => {
  const sifma2027 = computeBondHolidays(2027);
  assert.deepEqual(compareHolidays(sifma2027, '2027-01-01'), { onlySifma: [], onlyComputed: [] });
  const wrong = sifma2027.map(r => r.iso === '2027-07-05' ? { ...r, iso: '2027-07-04' } : r);
  assert.deepEqual(compareHolidays(wrong, '2027-01-01'), { onlySifma: ['2027-07-04'], onlyComputed: ['2027-07-05'] });
  assert.deepEqual(compareHolidays(wrong, '2027-08-01'), { onlySifma: [], onlyComputed: [] });
  assert.deepEqual(compareHolidays([{ iso: '2029-01-01', name: 'New Year\'s Day' }], '2026-12-26'), { onlySifma: [], onlyComputed: [] });
});

test('lastFullYear counts a year only when SIFMA states at least 9 dates for it', () => {
  assert.equal(lastFullYear([...computeBondHolidays(2027), { iso: '2028-01-17', name: 'x' }]), 2027);
  assert.equal(lastFullYear([]), null);
});
