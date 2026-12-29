// before-state-lib.js — Standalone Before-state preview computation
// (3.0 §Before-State Preview and Bracket-Year Excess Detection).
//
// This module is architecturally DECOUPLED from the duration-match / self-financing engine
// (rebalance-lib.js `runRebalance` / `runFundedRebalance`) — it must NEVER import either. It
// answers a genuinely different question than the engine: "what does the portfolio already look
// like" (a plain holdings valuation), not "what should the portfolio become" (the engine's solved
// target). See top-level CLAUDE.md's single-source-of-truth rule for why these stay separate
// modules rather than one wrapping the other — they are two independent computations over the
// same holdings, not one duplicated copy of the other's math.
//
// It DOES reuse a couple of already-general, non-engine holdings-valuation helpers exported by
// rebalance-lib.js (`computePortfolioARAByYear`, `getGapYears`) — those never touch duration
// matching or self-financing, so reusing them is the single-source-of-truth rule working as
// intended, not a boundary violation.

import { bondCalcs } from '../../shared/src/bond-math.js';
import { fmtDate } from './date-util.js';
import { computePortfolioARAByYear, calculatePIPerBond, excessLowerYears, makeExpectedExcessARAOf, getGapYears, LOWEST_LOWER_BRACKET_YEAR } from './rebalance-lib.js';
import { selectFuture30yCovers, upperBracketBond, UPPER_BRACKET_YEAR } from './ladder-core.js';
import { findSpikes, evenSpread, MIN_SHAPE_POINTS } from './shape-math.js';

export { UPPER_BRACKET_YEAR };

// The maturity years of the Future 30Y cover pair, chosen by rule from market data (2.0 §Future 30Y
// Cover Pair; DD §5.1). A market-data lookup, not the duration-match engine.
export function future30yCoverYears(tipsMarketData, settlementDate = new Date()) {
  const c = selectFuture30yCovers({ tipsMarketData, settlementDate });
  return [c?.lowerCoverBond, c?.upperCoverBond].filter(Boolean).map(b => b.maturity.getFullYear());
}

// Same "middle of the sorted array" median convention used elsewhere in this app
// (rebalance-lib.js `derivePerYearDara`) — not an average-of-two-middles median.
function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

// Held-year median used for bracket-candidate detection: median raw ARA across held funded
// years, EXCLUDING `excludeYear` itself (3.0 §Before-State Preview: "the held-year median ...
// held funded years only, excluding the candidate itself"). `heldARAByYear` is the no-range form
// of computePortfolioARAByYear (held years only — empty LMI-only years never appear in it, so
// they can never collapse the median).
export function heldYearMedianExcluding(heldARAByYear, excludeYear) {
  const vals = Object.entries(heldARAByYear)
    .filter(([y]) => Number(y) !== excludeYear)
    .map(([, v]) => v)
    .filter(v => v > 0);
  return median(vals);
}

// The Active Lower Bracket (DATA_DICTIONARY.md §Active Lower Bracket; 3.0 §Bracket Identification
// Rules): the latest-maturing outstanding TIPS below minGapYear — the most recently issued
// 10-year. Computed from tipsMarketData only, the same search rebalance-lib.js's
// `identifyBrackets`/`anchorBefore` use — holdings never consulted.
export function getActiveLowerBracketYear(tipsMarketData) {
  const gapYears = getGapYears(tipsMarketData);
  if (gapYears.length === 0) return null;
  const minGap = Math.min(...gapYears);
  let activeYear = null;
  for (const b of tipsMarketData.values()) {
    if (!b.maturity) continue;
    const yr = b.maturity.getFullYear();
    if (yr >= LOWEST_LOWER_BRACKET_YEAR && yr < minGap) {
      if (activeYear == null || yr > activeYear) activeYear = yr;
    }
  }
  return activeYear;
}

// Lower-bracket CANDIDATE years for excess-flagging: every TIPS maturity year in
// [LOWEST_LOWER_BRACKET_YEAR, activeLowerBracketYear): from LOWEST_LOWER_BRACKET_YEAR up to the year before the active lower bracket year. EXCLUDES the Active Lower
// Bracket year itself (2036) from this specific pool only — 2036 is still detected, just
// independently below (see detectBracketFlags), so it can flag alongside a genuine retained-leg
// flag instead of always winning this pool's "highest excess" tie-break by virtue of usually
// carrying the largest raw ARA (3.0 §Bracket-year excess detection: "Lower bracket candidates:
// 2032–2035").
export function getLowerBracketCandidateYears(tipsMarketData) {
  const activeYear = getActiveLowerBracketYear(tipsMarketData);
  if (activeYear == null) return [];
  const years = new Set();
  for (const b of tipsMarketData.values()) {
    if (!b.maturity) continue;
    const yr = b.maturity.getFullYear();
    if (yr >= LOWEST_LOWER_BRACKET_YEAR && yr < activeYear) years.add(yr);
  }
  return [...years].sort((a, b) => a - b);
}

// Detect bracket-candidate excess flags (3.0 §Before-State Preview and Bracket-Year Excess
// Detection; RETAINED_BRACKET_TODO.md rulings 1-2). Returns Map<year, { value, excess }> — one
// entry per FLAGGED year only. `value` is the year's filled-in DARA guess: the ladder's own
// fitted curve at that year, not a flat median — a year is excess when it stands off the curve,
// not when it merely exceeds a single number (ruling 1), and the baseline moves with the metric
// (ruling 2).
//
// `heldARAByYear` = computePortfolioARAByYear(holdings, tipsMarketData, refCPI) (no-range form: held
// years only). `lastYear` gates lower/upper candidates the same way
// rebalance-lib.js's getGapYearBracketCandidates does — a ladder that hasn't reached the
// structural gap yet has no candidates at all.
export function detectBracketFlags({ heldARAByYear, tipsMarketData, lastYear, settlementDate = new Date() }) {
  const flags = new Map();
  const heldYears = new Set(Object.keys(heldARAByYear).map(Number));
  const gapYears = getGapYears(tipsMarketData);
  const minGap = gapYears.length ? Math.min(...gapYears) : null;
  const activeYear = getActiveLowerBracketYear(tipsMarketData);

  // One curve fit over every held maturity year at once, rather than a per-candidate
  // excluding-itself median: a year stands out (or doesn't) against the ladder's own shape, and
  // its filled-in DARA is the curve's own value there. Below MIN_SHAPE_POINTS held years,
  // smoothCurve/findSpikes have no shape to fit at all (see shape-math.js), so detection falls
  // back to `evenSpread`: every held year's total, spread across the assumed rung span (min to
  // max held year, inclusive) rather than just the count of held points — two holdings bracketing
  // a 3-year gap represent five rungs' worth of income between them, not two, so a held year is
  // excess when it exceeds that fair SHARE, not when it exceeds the other held years' own raw
  // average (which only ever flags the larger of two, arbitrarily, even though a sparse ladder's
  // real deficiency is that BOTH holdings are large relative to a single rung's fair share).
  const orderedYears = [...heldYears].sort((a, b) => a - b);
  const orderedValues = orderedYears.map(y => heldARAByYear[y]);
  const spikeByYear = new Map();
  if (orderedValues.length >= MIN_SHAPE_POINTS) {
    for (const s of findSpikes(orderedValues)) spikeByYear.set(orderedYears[s.index], { value: s.curve, excess: s.excess });
  } else {
    const spanCount = orderedYears.length ? orderedYears[orderedYears.length - 1] - orderedYears[0] + 1 : 0;
    const fairShare = evenSpread(orderedValues, spanCount);
    if (fairShare != null) {
      for (let i = 0; i < orderedYears.length; i++) {
        if (orderedValues[i] > fairShare) spikeByYear.set(orderedYears[i], { value: fairShare, excess: orderedValues[i] - fairShare });
      }
    }
  }

  // Lower bracket (2032-2035, i.e. below the Active Lower Bracket year — the active bracket
  // itself, e.g. 2036 today, is never a candidate; see getLowerBracketCandidateYears): keep only
  // the one with the HIGHEST excess when more than one candidate is a spike — the real engine
  // (`identifyBrackets`) still only ever acts on a single cross-year retained maturity
  // (RETAINED_BRACKET_TODO.md item 2 / project-retained-bracket-excess-worklist.md, not yet
  // generalized to identify more than one), so the preview flags at most one too, to keep from
  // showing an excess the engine wouldn't honor at Run. There is no reason to favor an earlier
  // maturity as a tie-break on principle — a 2026-09-27 pass tried that (favoring the earlier year
  // whenever the two were within 5%) after a synthetic test fixture with two near-tied artificial
  // spikes read as "obviously the earlier one" to a quick look at its DARA column; checked against
  // the developer's real holdings, where 2034 and 2035 are NOT close, plain highest-excess-wins
  // already picks the right year, and the fixture's near-tie turned out to be a property of that
  // one hand-edited file, not a general pattern worth a special-cased tie-break for. Ties
  // (astronomically unlikely with real dollar ARAs) fall back to latest-maturing as a
  // deterministic last resort.
  if (minGap != null && lastYear >= minGap) {
    const lowerCandidates = getLowerBracketCandidateYears(tipsMarketData).filter(y => heldYears.has(y));
    const exceeding = lowerCandidates.filter(y => spikeByYear.has(y)).map(y => ({ year: y, ...spikeByYear.get(y) }));
    if (exceeding.length > 0) {
      const chosen = exceeding.reduce((a, b) =>
        b.excess > a.excess ? b : (b.excess === a.excess && b.year > a.year ? b : a));
      flags.set(chosen.year, { value: chosen.value, excess: chosen.excess });
    }
  }

  // Active Lower Bracket year itself (e.g. 2036), Upper bracket (2040), and each Future 30Y cover
  // (future30yCoverYears) — each evaluated independently of the lower-candidate pool above and of each
  // other; each may flag on its own. The active bracket year is INTENTIONALLY handled here rather
  // than folded into the lower-candidate pool's "highest excess wins" competition: unlike an older
  // retained leg, it's expected to legitimately carry both real funded income and gap-coverage
  // excess, so it must be able to flag alongside a genuine retained-leg flag, not compete with it
  // for a single slot (3.0 §Before-State Preview and Bracket-Year Excess Detection).
  for (const y of [activeYear, UPPER_BRACKET_YEAR, ...future30yCoverYears(tipsMarketData, settlementDate)]) {
    if (y == null || !heldYears.has(y)) continue;
    if ((y === UPPER_BRACKET_YEAR || y === activeYear) && (minGap == null || lastYear < minGap)) continue;
    if (spikeByYear.has(y)) flags.set(y, spikeByYear.get(y));
  }
  return flags;
}

// Recompute a flagged year's excess against an arbitrary DARA value — the median guess, OR a
// value the user has since typed in. Plain subtraction, never duration-matching, either way
// (3.0 §Before-State Preview, final paragraph).
export function excessAgainstDara(rawARA, daraValue) {
  return rawARA - daraValue;
}

// Held qty/cost per year, straight off current holdings — no DARA, no funded/excess split
// (3.0 §Before-State Preview: "Qty Before / Cost Before are never affected by any of this").
function heldQtyCostByYear(holdings, tipsMarketData, refCPI) {
  const byYear = {};
  for (const h of holdings) {
    const bond = tipsMarketData.get(h.cusip);
    if (!bond?.maturity) continue;
    const { costPerBond } = bondCalcs(bond, refCPI);
    const year = bond.maturity.getFullYear();
    if (!byYear[year]) byYear[year] = { qty: 0, cost: 0 };
    byYear[year].qty += h.qty;
    byYear[year].cost += h.qty * costPerBond;
  }
  return byYear;
}

// A year with an entered DARA holds Excess TIPS by the rule of the rebalance (3.0 §Retained Maturities), and not by the
// shape of the ladder: flags is updated for every such year from LOWEST_LOWER_BRACKET_YEAR to the gap years, and the upper bracket year.
function applyEnteredDara(flags, { holdings, tipsMarketData, refCPI, firstYear, lastYear, daraByYear, araByYear, settlementDate }) {
  const gapYears = getGapYears(tipsMarketData);
  if (!daraByYear?.size || !gapYears.length) return;
  const minGapYear = Math.min(...gapYears);
  if (lastYear < minGapYear) return;
  const enriched = holdings
    .map(h => { const maturity = tipsMarketData.get(h.cusip)?.maturity; return maturity && { ...h, maturity, year: maturity.getFullYear() }; })
    .filter(Boolean);
  const entered = [...daraByYear.values()].sort((a, b) => a - b);
  const DARA = entered[Math.floor(entered.length / 2)];
  const upperCUSIP = enriched.find(h => h.year === UPPER_BRACKET_YEAR && h.maturity.getMonth() === 1)?.cusip || upperBracketBond(tipsMarketData)?.cusip;
  const activeYear = getActiveLowerBracketYear(tipsMarketData);
  const excessYears = excessLowerYears({ holdings: enriched, tipsMarketData, refCPI, araByYear, DARA, daraByYear, firstYear, minGapYear, upperCUSIP,
    expectedExcessARAOf: makeExpectedExcessARAOf({ tipsMarketData, refCPI, settlementDate, DARA, holdings: enriched, lastYear, daraByYear }) });
  for (const year of new Set([...enriched.map(h => h.year), ...flags.keys()])) {
    if (year < LOWEST_LOWER_BRACKET_YEAR || year < firstYear || !daraByYear.has(year)) continue;
    const excess = (araByYear[year] ?? 0) - daraByYear.get(year);
    let holds;
    if (year < activeYear) holds = excessYears.has(year);
    else if (year === activeYear || year === UPPER_BRACKET_YEAR) {
      // The bracket years: whatever is beyond the funded need, more than one TIPS, is Excess TIPS.
      const h = enriched.find(x => x.year === year);
      holds = !!h && excess > calculatePIPerBond(h.cusip, h.maturity, refCPI, tipsMarketData);
    } else continue;
    if (holds) flags.set(year, { value: daraByYear.get(year), excess });
    else flags.delete(year);
  }
}

// ─── Standalone before-state row builder ──────────────────────────────────────
// Builds a `details`-shaped rows array directly consumable by render.js's `renderTable`
// (mode: 'rebal') showing ONLY Before-side figures: current holdings valued at market, no DARA,
// no duration matching, no engine call whatsoever. After-side fields (araAfterTotal,
// fundedYearQtyAfter, excessQtyAfter, fundedYearQtyDelta, excessQtyDelta, ...) are simply never
// set, so render.js's existing null-safe formatting renders those columns blank
// (4.5.1 §COLS Schema, fyLevel/drillCond null handling already supports this — no render.js change
// needed for the "hide After columns pre-Run" behavior itself).
//
// `daraByYear` (optional Map<year, number>) supplies the CURRENT per-year DARA store so a flagged
// year the user has already edited recalculates its excess against the entered value instead of
// the median (3.0: "If the user edits a flagged year's DARA input ... the excess recalculates
// immediately — raw ARA − entered DARA").
export function computeBeforeState({ holdings, tipsMarketData, refCPI, firstYear, lastYear, daraByYear = null, settlementDate = new Date() }) {
  const heldARAByYear = computePortfolioARAByYear(holdings, tipsMarketData, refCPI);
  const rangeARAByYear = computePortfolioARAByYear(holdings, tipsMarketData, refCPI, { firstYear, lastYear });
  const qtyCostByYear = heldQtyCostByYear(holdings, tipsMarketData, refCPI);
  const gapYears = getGapYears(tipsMarketData).filter(y => y >= firstYear && y <= lastYear);
  const tipsYears = [...tipsMarketData.values()].filter(b => b.maturity).map(b => b.maturity.getFullYear());
  const maxTipsYear = tipsYears.length ? Math.max(...tipsYears) : 0;
  const future30yYears = [];
  for (let y = maxTipsYear + 1; y <= lastYear; y++) future30yYears.push(y);

  const flags = detectBracketFlags({ heldARAByYear, tipsMarketData, lastYear, settlementDate });
  applyEnteredDara(flags, { holdings, tipsMarketData, refCPI, firstYear, lastYear, daraByYear, araByYear: rangeARAByYear, settlementDate });

  // Group held CUSIPs by funded year (consolidated qty across accounts/rows sharing a CUSIP).
  const byYearCusip = new Map(); // year -> Map(cusip -> qty)
  for (const h of holdings) {
    const bond = tipsMarketData.get(h.cusip);
    if (!bond?.maturity) continue;
    const year = bond.maturity.getFullYear();
    if (year < firstYear || year > lastYear) continue;
    if (!byYearCusip.has(year)) byYearCusip.set(year, new Map());
    const m = byYearCusip.get(year);
    m.set(h.cusip, (m.get(h.cusip) ?? 0) + h.qty);
  }

  const rows = [];
  for (let y = firstYear; y <= lastYear; y++) {
    const flag = flags.get(y);
    const enteredDara = daraByYear?.get(y);
    const rawARA = rangeARAByYear[y] ?? 0;
    const cusipMap = byYearCusip.get(y);
    const yearDara = enteredDara ?? (flag ? flag.value : rawARA);

    if (!cusipMap || cusipMap.size === 0) {
      // Informational row — no CUSIP held for this year (ordinary empty year, or a structural
      // gap year that can never be held directly). Gap years show no Amount Before of their own —
      // their coverage lives entirely in an adjacent bracket year's excess.
      rows.push({
        cusip: '', maturityStr: '', fundedYear: y, coupon: 0, yield: null, nPeriods: 2, principalPerBond: 0,
        costPerBond: 0, price: null, refCPI, datedDateRefCpi: null, indexRatio: null, paymentIndexRatio: null,
        fundedYearQtyBefore: 0, excessQtyBefore: 0, qtyBefore: 0, isBracketTarget: false,
        araBeforeTotal: gapYears.includes(y) ? null : rawARA,
        araBeforeLaterMatInt: rawARA, araBeforeHoldings: [], excessLMI_Before: 0, DARA: yearDara,
        isGapBracket: false,
      });
      continue;
    }

    // Popup breakdown for the Amount Before drill (4.5.2 §Popup Routing `amtBefore`; drill.js reads
    // `d.araBeforeHoldings` / `d.araBeforeLaterMatInt` off whichever row the group header's
    // fyLevel aggregation picks — build it once per year and attach to every row in the group so
    // it's there regardless of which row ends up "first").
    //
    // NOTE: `bondCalcs()` (shared/src/bond-math.js) does NOT return `coupon` in its result object
    // (it only returns indexRatio/principalPerBond/costPerBond/nPeriods/couponPerPeriod/ownRungInt/
    // piPerBond/annualInt) — destructuring `coupon` off its return value silently yields `undefined`,
    // which drill.js's popups (bondVarRows' "Coupon per period", buildPIPerBondDrill's coupon
    // interest, the costBefore P+I-per-TIPS lines) then do arithmetic on, producing
    // NaN throughout those popups even though the OTHER bondCalcs-derived fields (price, indexRatio,
    // costPerBond, principalPerBond) were correct. `coupon` (and `yield`, which bondCalcs never
    // touches at all — drill.js's bondVarRows reads it too) must come from the bond record itself.
    const araBeforeHoldings = [];
    let ownSum = 0;
    for (const [cusip, qty] of cusipMap) {
      const bond = tipsMarketData.get(cusip);
      const { principalPerBond, nPeriods } = bondCalcs(bond, refCPI);
      const coupon = bond.coupon ?? 0;
      araBeforeHoldings.push({
        cusip, maturityMonth: bond.maturity.getMonth(), maturityYear: y, qty, principalPerBond, nPeriods, coupon,
      });
      ownSum += principalPerBond * (1 + coupon / 2 * nPeriods) * qty;
    }
    const araBeforeLaterMatInt = rawARA - ownSum;

    // Flagged-year funded/excess qty & cost split (3.0 §Before-State Preview "Qty Before / Cost
    // Before split for a flagged year"; 4.5.1 §Bracket-Year Excess Flag). Only a flagged year's split
    // differs from the plain "full held qty is the funded figure" rule every other year uses — the
    // SAME LMI-based DARA→qty conversion this app already uses for empty rungs (3.0 §Intentional
    // empty rungs: `round((DARA − LMI) / piPerBond)`), applied against the flagged CUSIP's own
    // P+I per bond and this year's own `araBeforeLaterMatInt` (the SAME incoming-LMI figure the raw
    // ARA above is built from — not re-derived). Plain bond arithmetic, never duration-matching.
    let flaggedFundedQty = null;
    if (flag) {
      const daraForSplit = enteredDara ?? flag.value;
      const [firstCusip] = cusipMap.keys();
      const flaggedBond = tipsMarketData.get(firstCusip);
      const { piPerBond: flaggedPiPerBond } = bondCalcs(flaggedBond, refCPI);
      flaggedFundedQty = flaggedPiPerBond > 0
        ? Math.max(0, Math.round((daraForSplit - araBeforeLaterMatInt) / flaggedPiPerBond))
        : 0;
    }

    let first = true;
    for (const [cusip, qty] of cusipMap) {
      const bond = tipsMarketData.get(cusip);
      const { costPerBond, piPerBond, principalPerBond, nPeriods, indexRatio, paymentIndexRatio } = bondCalcs(bond, refCPI);
      const coupon = bond.coupon ?? 0;
      const row = {
        cusip, maturityStr: fmtDate(bond.maturity), fundedYear: y,
        coupon, yield: bond.yield ?? null, nPeriods, principalPerBond, paymentIndexRatio, costPerBond, piPerBond,
        price: bond.price ?? null, refCPI, datedDateRefCpi: bond.datedDateRefCpi ?? refCPI, indexRatio,
        // Qty/Cost Before are never split by the funded/excess guess for an ORDINARY year (3.0
        // §Before-State Preview) — the full held quantity is the funded-side figure. A FLAGGED
        // year's first row below overrides this with the actual split. `isBracketTarget` is a
        // post-duration-match concept (which CUSIP the engine chose for gap coverage) that doesn't
        // exist yet pre-Run, so it's always false here — the popups render their plain (non-
        // bracket-target) layout, which is fully populated and correct on its own.
        fundedYearQtyBefore: qty, excessQtyBefore: 0, qtyBefore: qty, isBracketTarget: false,
        araBeforeTotal: null, araBeforeLaterMatInt, araBeforeHoldings, excessLMI_Before: 0, DARA: yearDara,
        isGapBracket: false,
      };
      if (flag && first) {
        const daraForExcess = enteredDara ?? flag.value;
        row.araBeforeTotal = daraForExcess;
        row.excessAmtBefore = excessAgainstDara(rawARA, daraForExcess);
        row.isGapBracket = true;
        // Only the flagged CUSIP's own row carries the split — qty is drawn from THIS row's own
        // held quantity, not the year's combined total, so a multi-CUSIP flagged year's split still
        // reconciles per-row (fundedYearQtyBefore + excessQtyBefore === this row's held qty).
        row.fundedYearQtyBefore = Math.min(flaggedFundedQty, qty);
        row.excessQtyBefore = qty - row.fundedYearQtyBefore;
        // costBefore's popup (drill.js) reads d.fundedYearQtyBefore vs. the RAW d.qtyBefore based
        // on d.isBracketTarget — this row now genuinely carries a funded/excess split (unlike an
        // ordinary before-state row, which has none), so the popup must agree with what the Cost
        // Before CELL actually shows (fundedYearQtyBefore × costPerBond, per render.js's COLS),
        // not fall back to the undivided held total. `isBracketTarget` is otherwise a post-Run/
        // duration-match concept, but every other place drill.js reads it is unreachable pre-Run
        // (After-side popups, which have no data yet) — this is the one place it's actually
        // consequential before Run, so it must be true here to keep popup and cell consistent.
        row.isBracketTarget = true;
      } else if (first) {
        row.araBeforeTotal = rawARA;
      }
      rows.push(row);
      first = false;
    }
  }

  return { rows, flags, gapYears, future30yYears, heldARAByYear, rangeARAByYear, qtyCostByYear };
}
