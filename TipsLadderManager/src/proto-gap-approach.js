// PROTOTYPE, not yet specified. Active in the app only with ?proto=gap (proto-gap-ui.js).
// Three approaches to the gap years. A year before the Upper Bracket Year that holds more than its
// DARA is an Excess TIPS year in all three (the engine's `retention` option):
//   match  - Duration matching: the engine sizes the excess (2.0 §Retained Bracket Excess).
//   retain - Retain current excess: the excess held is kept and no more is bought. It is sold, earliest
//            maturity year first, only to pay for a funded year that a new issue has filled.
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

const qtyAfter = d => (d.fundedYearQtyAfter || 0) + (d.excessQtyAfter || 0);

// The years older than the Upper Bracket Year that hold more than their DARA by more than one TIPS.
function excessYears(args, dara) {
  const { holdings, tipsMarketData, refCPI } = args;
  const held = computePortfolioARAByYear(holdings, tipsMarketData, refCPI);
  const years = [];
  for (const [y, target] of [...dara].sort((a, b) => a[0] - b[0])) {
    if (y < LOWEST_EXCESS_YEAR || y >= UPPER_BRACKET_YEAR) continue;
    const h = holdings.filter(h => tipsMarketData.get(h.cusip)?.maturity.getFullYear() === y).sort((a, b) => b.qty - a.qty)[0];
    if (!h) continue;
    const pi = calculatePIPerBond(h.cusip, tipsMarketData.get(h.cusip).maturity, refCPI, tipsMarketData);
    if ((held[y] ?? 0) - target > pi) years.push(y);
  }
  return years;
}

export function runGapApproach(approach, args) {
  const unstated = args.daraPlanUnedited && !args.daraPlanIsStated;
  if (approach === 'match' && unstated) return runFundedRebalance(args);
  if (unstated) throw new Error('Load or set a DARA Plan first: without one, no year holds more than its DARA.');
  const { holdings, tipsMarketData, refCPI } = args;
  const dara = statedDara(args);
  const years = excessYears(args, dara);
  const run = extra => runFundedRebalance({ ...args, daraByYear: dara, daraPlanIsStated: true, daraPlanUnedited: false, ...extra });
  if (approach === 'match') return run({ retention: { years } });
  if (approach === 'none') {
    for (const y of getGapYears(tipsMarketData)) if (dara.has(y)) dara.set(y, 0);
    return run({ retention: { years } });
  }

  const sell = new Map();   // cusip -> quantity of excess to sell
  const hold = () => run({ bracketMode: '3bracket', retention: { years, hold: true, sell } });
  const first = hold();

  // Funded years above the latest excess year that hold nothing: a new issue has filled a gap year.
  if (!years.length) return first;
  const latest = years[years.length - 1];
  const heldYears = new Set(holdings.map(h => tipsMarketData.get(h.cusip)?.maturity.getFullYear()));
  let need = 0;
  for (const d of first.details) {
    if (d.fundedYear <= latest || d.fundedYear >= UPPER_BRACKET_YEAR || heldYears.has(d.fundedYear)) continue;
    const b = tipsMarketData.get(d.cusip);
    if (b) need += qtyAfter(d) * bondCalcs(b, refCPI).costPerBond;
  }
  if (need <= 0) return first;
  for (const d of [...first.details].sort((a, b) => a.fundedYear - b.fundedYear)) {
    if (!years.includes(d.fundedYear) || !(d.excessQtyAfter > 0)) continue;
    const cpb = bondCalcs(tipsMarketData.get(d.cusip), refCPI).costPerBond;
    const n = Math.min(d.excessQtyAfter, Math.max(0, Math.round(need / cpb)));
    if (!n) continue;
    sell.set(d.cusip, n);
    need -= n * cpb;
  }
  return sell.size ? hold() : first;
}

// The results of all three approaches side by side.
export function compareApproaches(args) {
  const { tipsMarketData, refCPI, settlementDate } = args;
  const match = runGapApproach('match', args);
  const gapCost = match.summary.gapParams?.totalCost || 0;
  const gapDuration = match.summary.gapParams?.avgDuration || 0;

  return APPROACHES.map(([key, label]) => {
    let result;
    try { result = key === 'match' ? match : runGapApproach(key, args); }
    catch (error) { return { key, label, error: error.message }; }
    let sold = 0, bought = 0, value = 0, sensitivity = 0;
    for (const d of result.details) {
      const delta = (d.fundedYearQtyDelta || 0) + (d.excessQtyDelta || 0);
      if (delta < 0) sold -= delta; else bought += delta;
      if (!(d.excessQtyAfter > 0) || d.isFuture30yCover) continue;
      const b = tipsMarketData.get(d.cusip);
      if (!b) continue;
      const cost = d.excessQtyAfter * bondCalcs(b, refCPI).costPerBond;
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
