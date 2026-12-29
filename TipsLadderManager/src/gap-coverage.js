// Gap coverage: the two approaches to the gap years, chosen by the user after a rebalance.
//   match  - Duration matching (the default): the rebalance as the engine runs it (2.0 §Duration Matching).
//   use    - Use current excess: the Excess TIPS held stays where it is, up to the gap total cost. What the gap years do not
//            need is sold, earliest maturity year first. A shortfall is bought at the Active Lower Bracket.
//            A gap year with a DARA of 0 gets no coverage.
// Both approaches find the same Excess TIPS (3.0 §Retained Maturities).
import { runFundedRebalance } from './rebalance-lib.js';
import { bondCalcs, calculateMDuration } from '../../shared/src/bond-math.js';

export const APPROACHES = [
  ['match', 'Duration matching'],
  ['use', 'Use current excess'],
];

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

export function runGapApproach(approach, args) {
  if (approach === 'match') return runFundedRebalance(args);
  const { tipsMarketData, refCPI } = args;
  const dara = statedDara(args);
  const run = extra => runFundedRebalance({ ...args, daraByYear: dara, daraPlanIsStated: true, daraPlanUnedited: false, ...extra });

  const sell = new Map();   // cusip -> quantity of excess to sell (negative: to buy)
  const hold = () => run({ bracketMode: '3bracket', retention: { hold: true, sell } });
  const first = hold();

  const costOf = cusip => bondCalcs(tipsMarketData.get(cusip), refCPI).costPerBond;
  const excess = first.details.filter(d => d.isGapBracket && d.excessQtyAfter > 0).sort((a, b) => a.fundedYear - b.fundedYear);
  let surplus = excess.reduce((s, d) => s + d.excessQtyAfter * costOf(d.cusip), 0) - (first.summary.gapParams?.totalCost ?? 0);
  if (surplus > 0) {
    for (const d of excess) {
      const n = Math.min(d.excessQtyAfter, Math.floor(surplus / costOf(d.cusip) + 1e-9));
      if (!n) continue;
      sell.set(d.cusip, n);
      surplus -= n * costOf(d.cusip);
    }
  } else if (first.summary.newLowerCUSIP) {
    const n = Math.round(-surplus / costOf(first.summary.newLowerCUSIP));
    if (n) sell.set(first.summary.newLowerCUSIP, -n);
  }
  return sell.size ? hold() : first;
}

// The results of both approaches side by side.
export function compareApproaches(args) {
  const { tipsMarketData, refCPI, settlementDate } = args;
  const match = runGapApproach('match', args);
  const gapCost = match.summary.gapParams?.totalCost || 0;
  const gapDuration = match.summary.gapParams?.avgDuration || 0;

  return APPROACHES.map(([key, label]) => {
    let result;
    try { result = key === 'match' ? match : runGapApproach(key, args); }
    catch (error) { return { key, label, error: error.message }; }
    let sold = 0, bought = 0, excessCost = 0, sensitivity = 0;
    for (const d of result.details) {
      const delta = (d.fundedYearQtyDelta || 0) + (d.excessQtyDelta || 0);
      if (delta < 0) sold -= delta; else bought += delta;
      if (!(d.excessQtyAfter > 0) || d.isFuture30yCover) continue;
      const b = tipsMarketData.get(d.cusip);
      if (!b) continue;
      const cost = d.excessQtyAfter * bondCalcs(b, refCPI).costPerBond;
      excessCost += cost;
      sensitivity += cost * calculateMDuration(settlementDate, b.maturity, b.coupon ?? 0, b.yield ?? 0);
    }
    return {
      key, label, sold, bought,
      netCash: result.summary.costDeltaSum,
      excessCost, gapCost,
      excessDuration: excessCost ? sensitivity / excessCost : null,
      gapDuration,
    };
  });
}
