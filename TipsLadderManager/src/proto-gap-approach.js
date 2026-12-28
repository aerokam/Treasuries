// PROTOTYPE, not yet specified. Active in the app only with ?proto=gap (proto-gap-ui.js).
// Three approaches to the gap years. Each runs the unchanged rebalance engine, differing only in
// the Per-Year DARA handed to it:
//   match  - Duration matching: the DARA as given (the app's behavior without the prototype).
//   retain - Retain current excess: a year holding more than its DARA keeps what it holds, the gap
//            years get a DARA of 0, and Excess TIPS are sold, earliest maturity year first, only to
//            pay for a funded year that a new issue has filled.
//   none   - No gap coverage: the gap years get a DARA of 0.
import { runFundedRebalance, computePortfolioARAByYear, getGapYears, calculatePIPerBond } from './rebalance-lib.js';
import { UPPER_BRACKET_YEAR } from './before-state-lib.js';
import { bondCalcs, calculateMDuration } from '../../shared/src/bond-math.js';

export const APPROACHES = [
  ['retain', 'Retain current excess'],
  ['match', 'Duration matching'],
  ['none', 'No gap coverage'],
];

const LOWEST_EXCESS_YEAR = 2032;

function statedDara(args) {
  const { dara, daraByYear, firstYearOverride, lastYearOverride, holdings, tipsMarketData } = args;
  const heldYears = holdings.map(h => tipsMarketData.get(h.cusip)?.maturity.getFullYear()).filter(Boolean);
  const first = Number.isFinite(firstYearOverride) ? firstYearOverride : Math.min(...heldYears);
  const last = Number.isFinite(lastYearOverride) ? lastYearOverride : Math.max(...heldYears);
  const map = new Map();
  for (let y = first; y <= last; y++) map.set(y, daraByYear?.get(y) ?? dara);
  return map;
}

const rowsOfYear = (result, year) => result.details.filter(d => d.fundedYear === year);
const qtyAfter = d => (d.fundedYearQtyAfter || 0) + (d.excessQtyAfter || 0);

export function runGapApproach(approach, args) {
  if (approach === 'match') return runFundedRebalance(args);
  if (args.daraPlanUnedited && !args.daraPlanIsStated) {
    throw new Error('Load or set a DARA Plan first: without one, no year holds more than its DARA.');
  }
  const { holdings, tipsMarketData, refCPI } = args;
  const dara = statedDara(args);
  for (const y of getGapYears(tipsMarketData)) if (dara.has(y)) dara.set(y, 0);
  const run = daraByYear => runFundedRebalance({ ...args, daraByYear, daraPlanIsStated: true, daraPlanUnedited: false });
  if (approach === 'none') return run(dara);

  // Years holding more than their DARA by more than one TIPS.
  const held = computePortfolioARAByYear(holdings, tipsMarketData, refCPI);
  const bondOfYear = new Map();   // year -> the held TIPS of that year with the largest quantity
  for (const h of holdings) {
    const b = tipsMarketData.get(h.cusip);
    if (!b) continue;
    const y = b.maturity.getFullYear();
    if (!bondOfYear.has(y) || h.qty > bondOfYear.get(y).qty) bondOfYear.set(y, { qty: h.qty, bond: b, cusip: h.cusip });
  }
  const excess = [];
  for (const [y, target] of [...dara].sort((a, b) => a[0] - b[0])) {
    const h = bondOfYear.get(y);
    if (!h || y < LOWEST_EXCESS_YEAR || y > UPPER_BRACKET_YEAR) continue;
    const pi = calculatePIPerBond(h.cusip, h.bond.maturity, refCPI, tipsMarketData);
    if ((held[y] ?? 0) - target <= pi) continue;
    excess.push({ year: y, pi, cpb: bondCalcs(h.bond, refCPI).costPerBond, spare: Math.floor(((held[y] ?? 0) - target) / pi) });
    dara.set(y, Math.round(held[y]));
  }
  const first = run(dara);

  // Funded years above the latest excess year that hold nothing: a new issue has filled a gap year.
  const lower = excess.filter(e => e.year < UPPER_BRACKET_YEAR);
  if (!lower.length) return first;
  const latest = lower[lower.length - 1].year;
  let need = 0;
  for (const [y, target] of dara) {
    if (y <= latest || y >= UPPER_BRACKET_YEAR || bondOfYear.has(y) || !(target > 0)) continue;
    for (const d of rowsOfYear(first, y)) {
      const b = tipsMarketData.get(d.cusip);
      if (b) need += qtyAfter(d) * bondCalcs(b, refCPI).costPerBond;
    }
  }
  if (need <= 0) return first;
  for (const e of excess) {
    const sell = Math.min(e.spare, Math.max(0, Math.round(need / e.cpb)));
    if (!sell) continue;
    dara.set(e.year, Math.round(dara.get(e.year) - sell * e.pi));
    need -= sell * e.cpb;
  }
  return run(dara);
}

// The results of all three approaches side by side.
export function compareApproaches(args) {
  const match = runFundedRebalance(args);
  const { tipsMarketData, refCPI, settlementDate } = args;
  const gapCost = match.summary.gapParams?.totalCost || 0;
  const gapDuration = match.summary.gapParams?.avgDuration || 0;
  // The quantity each year needs for itself, from the Duration matching run.
  const need = new Map();
  for (const d of match.details) need.set(d.fundedYear, (need.get(d.fundedYear) || 0) + (d.fundedYearQtyAfter || 0));

  return APPROACHES.map(([key, label]) => {
    let result;
    try { result = key === 'match' ? match : runGapApproach(key, args); }
    catch (error) { return { key, label, error: error.message }; }
    let sold = 0, bought = 0, value = 0, sensitivity = 0;
    const years = new Set();
    for (const d of result.details) {
      const delta = (d.fundedYearQtyDelta || 0) + (d.excessQtyDelta || 0);
      if (delta < 0) sold -= delta; else bought += delta;
      years.add(d.fundedYear);
    }
    // No gap coverage holds no excess; the quantities its years need differ by a few TIPS from the
    // Duration matching run, which counts the interest of the Excess TIPS.
    for (const y of key === 'none' ? [] : years) {
      if (y < LOWEST_EXCESS_YEAR || y > UPPER_BRACKET_YEAR) continue;
      let spare = -(need.get(y) || 0);
      for (const d of rowsOfYear(result, y)) spare += qtyAfter(d);
      if (spare <= 0) continue;
      const rows = rowsOfYear(result, y).filter(d => qtyAfter(d) > 0);
      const b = tipsMarketData.get(rows[rows.length - 1]?.cusip);
      if (!b) continue;
      const cost = spare * bondCalcs(b, refCPI).costPerBond;
      value += cost;
      sensitivity += cost * calculateMDuration(settlementDate, b.maturity, b.coupon ?? 0, b.yield ?? 0);
    }
    return {
      key, label, sold, bought,
      netCash: result.summary.costDeltaSum,
      gapCostCovered: gapCost ? value / gapCost : null,
      durationMatch: gapCost && gapDuration ? sensitivity / (gapCost * gapDuration) : null,
    };
  });
}
