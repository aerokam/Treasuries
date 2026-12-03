// tips-reference-rows.js — the TIPS Reference Rows (DD §6.7): one row per TIPS of TIPS reference
// data (S2) with its figures at a Settlement Date, and its quote when that date is the Settlement
// Date of the quotes. Specs: TipsReference/knowledge/6.1_Load_TIPS_Data.md and
// 6.2_Calculate_Index_Ratios_And_Coupons.md. SharedModules.md M24.
//
// TipsReference and the TIPS Reference popup of TipsLadderManager both build their table from
// these functions, so the two show the same figure for the same TIPS.

import { lookupRefCpi, indexRatio, TREASURY_ROUNDING, NO_ROUNDING } from './ref-cpi.js';
import { calculateDuration, calculateMDuration, termYears, accruedInterestAdjusted, _nextCouponOnOrAfter } from './bond-math.js';
import { localDate, toIsoDate, actualPaymentDate, todayEt } from './settlement.js';

// The payment date of a maturity or coupon date: the next bond trading day when it falls on a weekend or a Bond Holiday.
function effectivePaymentDate(isoStr, bondHolidays) {
  return toIsoDate(actualPaymentDate(localDate(isoStr), bondHolidays));
}

// Whether the Settlement Date selected is the Settlement Date of the quotes and is today or later (6.2 §Next Coupon).
function isQuoteDateTodayOrLater(settlementDateStr, quoteSettlementDateStr, todayStr) {
  return settlementDateStr === quoteSettlementDateStr && settlementDateStr >= todayStr;
}

// 6.1 and 6.2. `quotes` is any iterable of { cusip, price, yield, saYield }, priced at quoteSettlementDateStr;
// at any other settlementDateStr a row has no quote and no figure calculated from a price.
// Returns { rows, settlementRefCpi, hasQuotes, cpnKnown }.
export function buildTipsReferenceRows({ tipsRefRows, quotes, refCpiRows, bondHolidays, settlementDateStr,
  quoteSettlementDateStr = settlementDateStr, todayStr = todayEt() }) {
  const hasQuotes = settlementDateStr === quoteSettlementDateStr;
  const quoteByCusip = new Map();
  if (hasQuotes) for (const q of quotes) quoteByCusip.set(q.cusip, q);
  const settleDate = localDate(settlementDateStr);
  const settlementRefCpi = lookupRefCpi(refCpiRows, settlementDateStr);
  const showsCouponPaidToday = isQuoteDateTodayOrLater(settlementDateStr, quoteSettlementDateStr, todayStr);
  const todayDate = localDate(todayStr);
  // A weekend and an adjacent Bond Holiday can move the payment of a coupon forward by several calendar days, so a
  // coupon dated a few days before today can still be paid today: look back far enough to find it (7 days covers any
  // realistic stack of weekend and holidays).
  const couponLookbackDate = new Date(todayDate.getFullYear(), todayDate.getMonth(), todayDate.getDate() - 7);

  const rows = tipsRefRows.map(ref => {
    const q = quoteByCusip.get(ref.cusip);
    const price = q?.price ?? null;
    const yld = q?.yield ?? null;
    const matDate = ref.maturity ? localDate(ref.maturity) : null;
    const term = (matDate && matDate > settleDate) ? termYears(settleDate, matDate) : null;
    const macDuration = (matDate && ref.coupon != null && yld != null && !isNaN(yld))
      ? calculateDuration(settleDate, matDate, ref.coupon, yld) : null;
    const modDuration = macDuration != null ? calculateMDuration(settleDate, matDate, ref.coupon, yld) : null;

    // A TIPS that matured before the Settlement Date was redeemed at the Ref CPI of its Maturity Date.
    const isMatured = !!ref.maturity && ref.maturity < settlementDateStr;
    const rowRefCpi = isMatured ? lookupRefCpi(refCpiRows, ref.maturity) : settlementRefCpi;
    const ir = indexRatio(rowRefCpi, ref.datedDateRefCpi, TREASURY_ROUNDING);
    // Adj Price is a broker's adjusted price, which does not round the Index Ratio (DD Index Ratio).
    const irUnrounded = indexRatio(rowRefCpi, ref.datedDateRefCpi, NO_ROUNDING);

    // Accrued Interest (Adjusted) at the Settlement Date; none once matured, and none before the Dated Date.
    const accrued = (matDate && ref.coupon != null && ref.datedDate && settlementDateStr >= ref.datedDate)
      ? accruedInterestAdjusted(ref.coupon, settleDate, matDate, settlementRefCpi, ref.datedDateRefCpi)
      : null;

    // At a quotes' Settlement Date of today or later, a coupon (the final one is paid with the principal) whose payment
    // date is today is the one shown. Otherwise it is the first coupon on or after the Settlement Date.
    let cpnFromDate = settleDate;
    if (showsCouponPaidToday && matDate) {
      const candidate = ref.maturity < todayStr ? matDate : _nextCouponOnOrAfter(couponLookbackDate, matDate);
      if (candidate && effectivePaymentDate(toIsoDate(candidate), bondHolidays) === todayStr) cpnFromDate = candidate;
    }
    const nextCpn = (matDate && matDate >= cpnFromDate) ? _nextCouponOnOrAfter(cpnFromDate, matDate) : null;
    const nextCoupon = nextCpn ? toIsoDate(nextCpn) : null;
    const cpnDateIR = nextCoupon ? indexRatio(lookupRefCpi(refCpiRows, nextCoupon), ref.datedDateRefCpi, TREASURY_ROUNDING) : null;

    return {
      cusip: ref.cusip,
      maturity: ref.maturity,
      coupon: ref.coupon,
      datedDate: ref.datedDate,
      originalIssueDate: ref.originalIssueDate,
      datedDateRefCpi: ref.datedDateRefCpi,
      price,
      indexRatio: ir,
      adjPrice: (irUnrounded != null && price != null) ? price * irUnrounded : null,
      yield: yld,
      saYield: q?.saYield ?? null,
      term,
      macDuration,
      modDuration,
      accruedInterest: accrued,
      nextCoupon,
      cpnDateIR,
      cpnPayment: (cpnDateIR != null && ref.coupon != null) ? (ref.coupon / 2) * cpnDateIR * 1000 : null,
    };
  });
  return { rows, settlementRefCpi, hasQuotes, cpnKnown: rows.some(r => r.cpnPayment != null) };
}

// 6.3 §Table: a TIPS is outstanding at the Settlement Date when it has been issued by then and the payment date of its
// Maturity Date has not passed. At a quotes' Settlement Date of today or later the payment date is compared with today.
export function isOutstanding(row, { bondHolidays, settlementDateStr, quoteSettlementDateStr = settlementDateStr, todayStr = todayEt() }) {
  if (!row.maturity) return false;
  if (row.originalIssueDate && row.originalIssueDate > settlementDateStr) return false;
  const asOf = isQuoteDateTodayOrLater(settlementDateStr, quoteSettlementDateStr, todayStr) ? todayStr : settlementDateStr;
  return effectivePaymentDate(row.maturity, bondHolidays) >= asOf;
}
