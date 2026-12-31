// Unit tests: the ticks and minor grid lines of shared/src/chart-time-axis.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { calendarTimeAxis } from '../src/chart-time-axis.js';

const at = (y, m = 1) => new Date(y, m - 1, 1).getTime();
const ym = t => { const d = new Date(t.value); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };

function build(min, max, width, opts = { minorGridColor: '#eee' }) {
  const axis = calendarTimeAxis(opts);
  const scale = { min, max, width };
  axis.afterBuildTicks(scale);
  const labels = scale.ticks.map((t, i) => axis.ticks.callback(t.value, i, scale.ticks));
  return { axis, ticks: scale.ticks, minor: scale.ticks.filter(t => t.minor).map(ym), labels: labels.filter(Boolean) };
}

test('without minorGridColor there are no minor grid lines', () => {
  const r = build(at(2024), at(2027, 2), 880, {});
  assert.equal(r.minor.length, 0);
  assert.equal(r.labels.length, r.ticks.length);
});

test('a 3-year span labels January and July and adds April and October', () => {
  const r = build(at(2024), at(2027, 2), 880);
  assert.deepEqual(r.labels, ['Jan 2024', 'Jul 2024', 'Jan 2025', 'Jul 2025', 'Jan 2026', 'Jul 2026', 'Jan 2027']);
  assert.deepEqual(r.minor, ['2024-04', '2024-10', '2025-04', '2025-10', '2026-04', '2026-10']);
});

test('a span labeled by year adds April, July and October', () => {
  const r = build(at(2018), at(2027), 880);
  assert.deepEqual(r.labels.slice(0, 2), ['2018', '2019']);
  assert.deepEqual(r.minor.slice(0, 6), ['2018-04', '2018-07', '2018-10', '2019-04', '2019-07', '2019-10']);
});

test('minor grid lines closer than 8 pixels use a longer interval', () => {
  assert.equal(build(at(2000), at(2027), 880).minor[0], '2000-04');
  assert.equal(build(at(2000), at(2027), 600).minor[0], '2000-07');
  assert.equal(build(at(2000), at(2027), 300).minor[0], '2001-01');
  assert.equal(build(at(1913), at(2027), 880).minor[0], '1915-01');
  assert.equal(build(at(2000), at(2027), 100).minor.length, 0);
});

test('a minor grid line before the first label is drawn, and ticks ascend without repeats', () => {
  const r = build(at(2017, 3), at(2027), 880);
  assert.equal(r.minor[0], '2017-04');
  const v = r.ticks.map(t => t.value);
  assert.ok(v.every((x, i) => i === 0 || x > v[i - 1]));
});

test('the grid colour follows the tick', () => {
  const { axis } = build(at(2018), at(2027), 880, { gridColor: 'a', minorGridColor: 'b' });
  assert.equal(axis.grid.color({ tick: { minor: true } }), 'b');
  assert.equal(axis.grid.color({ tick: {} }), 'a');
});
