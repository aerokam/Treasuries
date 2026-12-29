// The market of a preview (4.6 §Preview of the next January TIPS): today's TIPS Market Data with the next January TIPS issued, settling on its
// issue date. Prices and yields are today's. The index ratios, the payments made and the settlement year are those of the issue date.
import { getGapYears, gapIssueDate } from './ladder-core.js';
import { gapAnchors, interpolateYield, syntheticCoupon } from './gap-math.js';
import { priceFromYield } from '../../shared/src/bond-math.js';
import { nextBondTradingDay } from '../../shared/src/market-data.js';
import { lookupRefCpi } from '../../shared/src/ref-cpi.js';
import { parseCsv } from '../../shared/src/csv.js';
import { R2_ROOT } from '../../shared/src/market-data.js';
import { localDate, toDateStr } from './date-util.js';

// Shown for the CUSIP until the auction of the new TIPS is announced.
export const PREVIEW_CUSIP = 'NOT ISSUED';

// The CUSIP Auction results (S5) states for the TIPS maturing January 15 of the year, or null before its auction is announced.
export function announcedCusip(auctionsCsv, year) {
  const row = parseCsv(auctionsCsv).find(r => r.inflation_protected === 'Yes' && r.maturity_date === year + '-01-15');
  return row?.cusip || null;
}

export async function fetchAnnouncedCusip(year) {
  const res = await fetch(R2_ROOT + '/Treasuries/Auctions.csv', { cache: 'no-cache' });
  if (!res.ok) throw new Error('Auctions.csv: HTTP ' + res.status);
  return announcedCusip(await res.text(), year);
}

const dayBefore = iso => { const d = localDate(iso); d.setDate(d.getDate() - 1); return toDateStr(d); };

// The year of the TIPS to preview (the first gap year), its issue date and the trading day before it; null when there is no gap year.
export function previewDates(tipsMarketData, bondHolidays) {
  const year = getGapYears(tipsMarketData)[0];
  if (year == null) return null;
  const issueDateStr = toDateStr(gapIssueDate(year, bondHolidays));
  let tradeDateStr = dayBefore(issueDateStr);
  while (nextBondTradingDay(dayBefore(tradeDateStr), bondHolidays) !== tradeDateStr) tradeDateStr = dayBefore(tradeDateStr);
  return { year, issueDateStr, tradeDateStr };
}

// The yield the new TIPS is given when the holder states none: interpolated as for the Synthetic TIPS of its year (2.0 §Gap Parameter Calculation).
export function previewYield(tipsMarketData, year) {
  const gapYears = getGapYears(tipsMarketData);
  const { anchorBefore, anchorAfter } = gapAnchors(tipsMarketData, gapYears[0], gapYears.at(-1));
  return interpolateYield(anchorBefore, anchorAfter, new Date(year, 0, 15));
}

// todaySettlementDate prices the new TIPS from its yield, as today's prices and yields settle today's T+1.
export function previewMarket({ tipsMarketData, refCpiRows, bondHolidays, todaySettlementDate, yld = null, cusip = null }) {
  const dates = previewDates(tipsMarketData, bondHolidays);
  if (!dates) return null;
  const { year, issueDateStr } = dates;
  const issueDate = localDate(issueDateStr);
  const datedDateRefCpi = lookupRefCpi(refCpiRows, `${year - 10}-01-15`);
  if (!datedDateRefCpi || !lookupRefCpi(refCpiRows, issueDateStr)) return null;
  const y = yld ?? previewYield(tipsMarketData, year);
  const coupon = syntheticCoupon(y);
  const maturity = new Date(year, 0, 15);
  // A TIPS that has matured by the issue date is not in the market of that date.
  const market = new Map([...tipsMarketData].filter(([, b]) => !b.maturity || b.maturity > issueDate));
  const id = cusip ?? PREVIEW_CUSIP;
  market.set(id, {
    cusip: id, maturity, coupon, datedDateRefCpi, yield: y,
    price: priceFromYield(y, coupon, todaySettlementDate, maturity), saYield: null,
  });
  return { ...dates, yield: y, coupon, tipsMarketData: market };
}
