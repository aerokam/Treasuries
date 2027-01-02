import { test, expect } from '@playwright/test';
import { wait } from '../../../scripts/retry-timeout.js';
import { routeStores, buildStores } from './store-routes.js';
import { parseYieldCurvesCsv } from '../../../shared/src/yield-curve-stores.js';

// ─── Shared fixture data ───────────────────────────────────────────────────────
// The four stores the writer of Yield curves (S13), Breakeven inflation (S14) and Bid and ask
// spreads (S15) reads; store-routes.js builds the three the app reads from them.

const SETTLE = '2026-03-25';

const FED_YIELDS_CSV = [
  SETTLE,
  'type,cusip,maturity,coupon,price,yield',
  'MARKET BASED BILL,912797TB3,2026-06-26,0.000,99.060,0.000',
  'MARKET BASED NOTE,91282CBT7,2028-03-25,0.04250,100.000,0.04250',
  'MARKET BASED NOTE,91282CKH3,2031-03-25,0.04350,100.000,0.04350',
  'MARKET BASED BOND,912810PS1,2036-03-25,0.04750,100.000,0.04750',
  'MARKET BASED BOND,912810XX1,2056-03-25,0.04850,100.000,0.04850',
  'TIPS,91282CCA7,2026-04-15,0.00125,100.0625,0.000',
  'TIPS,912828S50,2026-07-15,0.00125,101.4375,0.000',
  'TIPS,91282CDC2,2026-10-15,0.00125,100.96875,0.000',
].join('\n');

const REF_CPI_CSV = [
  'Ref CPI Date,Ref CPI NSA,Ref CPI SA,SA Factor',
  '2026-04-15,325.96740,326.99493,0.99686',
  '2026-07-15,321.09758,320.44561,1.00203',
  '2026-10-15,323.46710,322.67571,1.00245',
  '2026-03-25,324.74961,326.35442,0.99508',
  '2026-03-26,324.74961,326.35442,0.99508',
].join('\n');

const HOLIDAYS_CSV = '"Wednesday, January 1, 2025",New Year\'s Day\n';

// Market quotes (S7): the Download Date line first, then the header. The quote settles T+1 from the
// Download Date (2026-03-26), and both quoted sides are priced to that date.
const MARKET_QUOTES_CSV = [
  '2026-03-25 08:27',
  'type,cusip,maturity,coupon,askPrice,bidPrice,adjAskPrice,adjBidPrice',
  'Treasury,912797TB3,2026-06-26,0,99.06,99.04,,',
  'Treasury,91282CBT7,2028-03-25,0.0425,100,99.9,,',
  'Treasury,91282CKH3,2031-03-25,0.0435,100,99.9,,',
  'Treasury,912810PS1,2036-03-25,0.0475,100,99.9,,',
  'Treasury,912810XX1,2056-03-25,0.0485,100,99.9,,',
  'TIPS,91282CCA7,2026-04-15,0.00125,100.132,100.062,124.098594,124.011839',
  'TIPS,912828S50,2026-07-15,0.00125,101.284,101.231,137.335026,137.263162',
  'TIPS,91282CDC2,2026-10-15,0.00125,100.738,100.68,119.820799,119.751812',
].join('\n');

// ─── Setup helpers ────────────────────────────────────────────────────────────

async function setupRoutes(page, quotesText = MARKET_QUOTES_CSV) {
  await routeStores(page, { yieldsText: FED_YIELDS_CSV, refCpiText: REF_CPI_CSV, holidayText: HOLIDAYS_CSV, quotesText });
}

// Load on TIPS tab, wait for initial render + market data
async function loadTips(page) {
  await setupRoutes(page);
  await page.goto('./');
  await expect(page.locator('#saTable tbody tr')).toHaveCount(3, { timeout: wait(10000) });
  await expect(page.locator('#chkTipsBroker')).not.toBeDisabled({ timeout: wait(5000) });
}

// Load and switch to Treasuries tab, wait for render + market data
async function loadTreasuries(page) {
  await setupRoutes(page);
  await page.goto('./');
  await expect(page.locator('#saTable tbody tr')).toHaveCount(3, { timeout: wait(10000) });
  await page.click('[data-tab="treasuries"]');
  await expect(page.locator('#nominalsTable tbody tr')).toHaveCount(5, { timeout: wait(10000) });
  await expect(page.locator('#chkMarket')).not.toBeDisabled({ timeout: wait(5000) });
}

// Same as MARKET_QUOTES_CSV, but the Bill's CUSIP root is one shared/src/treasury-cusip.js
// does not recognise -- proves the Unclassified checkbox actually appears/hides based on
// real data, not just that the code compiles: the writer stores that CUSIP with Type Unclassified.
const MARKET_QUOTES_UNCLASSIFIED_CSV = MARKET_QUOTES_CSV.replace(/912797TB3/g, '999999TB3');

test('Unclassified checkbox: hidden with no unrecognized CUSIP, appears when one occurs', async ({ page }) => {
  await setupRoutes(page, MARKET_QUOTES_UNCLASSIFIED_CSV);
  await page.goto('./');
  await expect(page.locator('#saTable tbody tr')).toHaveCount(3, { timeout: wait(10000) });
  await page.click('[data-tab="treasuries"]');
  await expect(page.locator('#nominalsTable tbody tr')).toHaveCount(5, { timeout: wait(10000) });

  await expect(page.locator('#filterUnclassifiedRow')).toBeVisible();
  await expect(page.locator('#filterUnclassified')).toBeChecked();
  await expect(page.locator('#nominalsTable tbody tr', { hasText: '999999TB3' })).toContainText('Unclassified');

  // Unchecking it removes just that one row, same as any other type checkbox.
  await page.locator('#filterUnclassified').uncheck();
  await expect(page.locator('#nominalsTable tbody tr', { hasText: '999999TB3' })).toHaveCount(0);
});

function spreadBtn(page) { return page.locator('.tab-btn[data-mode="spread"]'); }
function yieldBtn(page)  { return page.locator('.tab-btn[data-mode="yield"]'); }

// ─── Spread mode: persistence across tabs ────────────────────────────────────

test('spread mode persists when switching from TIPS to Treasuries', async ({ page }) => {
  await loadTips(page);
  await spreadBtn(page).click();
  await expect(spreadBtn(page)).toHaveClass(/active/);
  await page.click('[data-tab="treasuries"]');
  await expect(spreadBtn(page)).toHaveClass(/active/);
  await expect(page.locator('#spreadChartWrap')).toBeVisible();
  await expect(page.locator('#yieldChartWrap')).toBeHidden();
});

test('spread mode persists when switching from Treasuries to TIPS', async ({ page }) => {
  await loadTreasuries(page);
  await spreadBtn(page).click();
  await page.click('[data-tab="tips"]');
  await expect(spreadBtn(page)).toHaveClass(/active/);
  await expect(page.locator('#spreadChartWrap')).toBeVisible();
});

test('switching back to yield mode works', async ({ page }) => {
  await loadTips(page);
  await spreadBtn(page).click();
  await yieldBtn(page).click();
  await expect(yieldBtn(page)).toHaveClass(/active/);
  await expect(page.locator('#yieldChartWrap')).toBeVisible();
  await expect(page.locator('#spreadChartWrap')).toBeHidden();
});

// ─── FedInvest checkbox: grayed in spread, restored on exit ──────────────────

test('FedInvest disabled and grayed in TIPS spread mode', async ({ page }) => {
  await loadTips(page);
  await spreadBtn(page).click();
  await expect(page.locator('#chkTipsFed')).toBeDisabled();
  await expect(page.locator('#chkTipsFed').locator('..')).toHaveCSS('opacity', '0.4');
});

test('FedInvest restored when leaving TIPS spread mode', async ({ page }) => {
  await loadTips(page);
  await spreadBtn(page).click();
  await yieldBtn(page).click();
  await expect(page.locator('#chkTipsFed')).toBeEnabled();
  await expect(page.locator('#chkTipsFed').locator('..')).not.toHaveCSS('opacity', '0.4');
});

test('FedInvest disabled and grayed in Treasuries spread mode', async ({ page }) => {
  await loadTreasuries(page);
  await spreadBtn(page).click();
  await expect(page.locator('#chkFedInvest')).toBeDisabled();
  await expect(page.locator('#chkFedInvest').locator('..')).toHaveCSS('opacity', '0.4');
});

test('FedInvest restored when leaving Treasuries spread mode', async ({ page }) => {
  await loadTreasuries(page);
  await spreadBtn(page).click();
  await yieldBtn(page).click();
  await expect(page.locator('#chkFedInvest')).toBeEnabled();
  await expect(page.locator('#chkFedInvest').locator('..')).not.toHaveCSS('opacity', '0.4');
});

// ─── Controls visibility ──────────────────────────────────────────────────────

test('nominalsControls visible in Treasuries yield mode', async ({ page }) => {
  await loadTreasuries(page);
  await expect(page.locator('#nominalsControls')).toBeVisible();
});

test('nominalsControls visible in Treasuries spread mode', async ({ page }) => {
  await loadTreasuries(page);
  await spreadBtn(page).click();
  await expect(page.locator('#nominalsControls')).toBeVisible();
});

test('tipsControls visible in TIPS yield mode', async ({ page }) => {
  await loadTips(page);
  await expect(page.locator('#tipsControls')).toBeVisible();
});

test('TIPS spread mode shows Clip Outliers alone of the Show row', async ({ page }) => {
  await loadTips(page);
  await spreadBtn(page).click();
  await expect(page.locator('#tipsClipOutliers')).toBeVisible();
  for (const id of ['showTipsAsk', 'showTipsSa', 'showTipsSao', 'showTipsSpot', 'tipsShowAll']) await expect(page.locator('#' + id), id).toBeHidden();
  await page.click('[data-mode="yield"]');
  await expect(page.locator('#showTipsAsk')).toBeVisible();
});

test('tipsControls hidden on Treasuries tab', async ({ page }) => {
  await loadTreasuries(page);
  await expect(page.locator('#tipsControls')).toBeHidden();
});

test('nominalsControls hidden on TIPS tab', async ({ page }) => {
  await loadTips(page);
  await expect(page.locator('#nominalsControls')).toBeHidden();
});

// ─── STRIPS checkbox not disabled in spread mode ──────────────────────────────

test('STRIPS checkbox enabled in Treasuries spread mode', async ({ page }) => {
  await loadTreasuries(page);
  await spreadBtn(page).click();
  await expect(page.locator('#filterStrips')).toBeEnabled();
});

// ─── Bond type selection in spread mode ──────────────────────────────────────

test('unchecking Bonds in Treasuries spread removes Bonds series', async ({ page }) => {
  await loadTreasuries(page);
  await spreadBtn(page).click();
  // Spread chart should render
  await expect(page.locator('#spreadChartWrap')).toBeVisible();
  // Uncheck Bonds — no error, chart still shown
  await page.locator('#filterBonds').uncheck();
  await expect(page.locator('#spreadChartWrap')).toBeVisible();
  // Re-check
  await page.locator('#filterBonds').check();
  await expect(page.locator('#spreadChartWrap')).toBeVisible();
});

test('unchecking Bills+Notes in Treasuries spread shows only Bonds', async ({ page }) => {
  await loadTreasuries(page);
  await spreadBtn(page).click();
  await page.locator('#filterBills').uncheck();
  await page.locator('#filterNotes').uncheck();
  await expect(page.locator('#spreadChartWrap')).toBeVisible();
  // Re-check all
  await page.locator('#filterBills').check();
  await page.locator('#filterNotes').check();
  await expect(page.locator('#spreadChartWrap')).toBeVisible();
});

// ─── Drill popups: stored values, Data Dictionary labels (3.2.7 Answer drill request) ─────

test('SA and SAO drill popups show the values stored on the row of Yield curves (S13)', async ({ page }) => {
  await loadTips(page);
  const stored = parseYieldCurvesCsv(buildStores({ yieldsText: FED_YIELDS_CSV, refCpiText: REF_CPI_CSV, holidayText: HOLIDAYS_CSV, quotesText: MARKET_QUOTES_CSV }).yieldCurvesCsv)
    .securities.find(r => r.source === 'Market' && r.cusip === '91282CCA7');
  const modal = page.locator('#drill-modal');

  await page.locator('#tableBody td.drillable[data-drill="sa"][data-cusip="91282CCA7"]').click();
  for (const label of ['Settlement Date SA Factor', 'Naive Maturity SA Factor', 'Maturity SA Factor', 'SA Price Factor', 'SA Price', 'SA Yield']) {
    await expect(modal).toContainText(label);
  }
  await expect(modal).toContainText(stored.saPriceFactor.toFixed(5));
  await expect(modal).toContainText(stored.settleSaFactor.toFixed(5));
  await expect(modal).not.toContainText('S-Factor');
  await expect(modal).not.toContainText('Adjustment Ratio');
  await expect(modal).not.toContainText('Adjusted Price');
  await page.click('#drill-close');

  await page.locator('#tableBody td.drillable[data-drill="sao"][data-cusip="91282CCA7"]').click();
  await expect(modal).toContainText('Near-Maturity');   // Term under 0.5y
  await expect(modal).toContainText(`${(stored.sao * 100).toFixed(3)}%`);
  await expect(modal).toContainText(`${(stored.sa * 100).toFixed(3)}%`);
  await expect(modal).not.toContainText('Curve weight');
});

// ─── BEI tab: Spot BEI series wiring ─────────────────────────────────────────

test('BEI tab loads with the Spot BEI toggle and no crash', async ({ page }) => {
  await loadTips(page);
  await page.click('[data-tab="bei"]');
  await expect(page.locator('#beiTableBody tr')).toHaveCount(3, { timeout: wait(10000) });
  await expect(page.locator('#showBeiSpot')).not.toBeChecked();   // off by default — opt in
  // toggling it must not throw even when the curve did not fit (tiny fixture)
  await page.locator('#showBeiSpot').check();
  await page.locator('#showBeiSpot').uncheck();
  await expect(page.locator('#yieldChart')).toBeVisible();
});

test('Treasuries + TIPS SHOW rows carry Spot / Spot SA', async ({ page }) => {
  await loadTreasuries(page);
  await page.click('[data-tab="tips"]');
  await expect(page.locator('#showTipsSpot')).toBeVisible();
  await expect(page.locator('#showTipsSpotSa')).toBeVisible();
});

test('Treasuries Spot toggle is off by default and toggles without crash', async ({ page }) => {
  await loadTreasuries(page);
  await expect(page.locator('#showTsySpot')).not.toBeChecked();   // off by default — opt in
  await page.locator('#showTsySpot').check();
  await page.locator('#showTsySpot').uncheck();
  await expect(page.locator('#yieldChart')).toBeVisible();
});

test('Treasuries Spot label opens a help popup', async ({ page }) => {
  await loadTreasuries(page);
  await page.click('#nominalsControls a.col-help[data-col="spot-tsy"]');
  await expect(page.locator('#drill-modal')).toContainText('Zero-Coupon Yield Curve');
});

// Help (YieldCurves/knowledge/3.2_Render_Charts_And_Tables.md#show-help)
test('Help shows the terms of the tab and mode on screen', async ({ page }) => {
  await loadTips(page);
  const modal = page.locator('#drill-modal');
  await page.click('#help-btn');
  await expect(page.locator('#drill-title')).toHaveText('Yield Curves: TIPS');
  await expect(modal).toContainText('SA: Seasonally Adjusted.');
  await expect(modal).toContainText('SAO: Seasonally Adjusted and Other Adjusted.');
  await expect(modal).not.toContainText('Breakeven Inflation');
  await expect(modal).not.toContainText('Price Spread %');
  await page.keyboard.press('Escape');
  await expect(modal).toBeHidden();

  await page.click('[data-mode="spread"]');
  await page.click('#help-btn');
  await expect(modal).toContainText('Price Spread %');
  await expect(modal).not.toContainText('SAO');
  await page.click('#drill-close');

  await page.click('[data-tab="treasuries"]');
  await page.click('[data-mode="yield"]');
  await page.click('#help-btn');
  await expect(modal).toContainText('STRIPS: Separate Trading');
  await expect(modal).not.toContainText('SAO');
  await page.click('#drill-close');

  await page.click('[data-tab="bei"]');
  await page.click('#help-btn');
  await expect(page.locator('#drill-title')).toHaveText('Yield Curves: BEI');
  await expect(modal).toContainText('BEI: Breakeven Inflation');
});

// Vertical axis of the Price Spread chart (YieldCurves/knowledge/3.2_Render_Charts_And_Tables.md#draw-spreads)
test('TIPS Price Spread chart shows every point, one far above its neighbors included', async ({ page }) => {
  const HIGH = '2036-07-15';
  const tips = ['2034-04-15', '2034-07-15', '2034-10-15', '2035-04-15', '2035-07-15', '2035-10-15', HIGH]
    .map((m, i) => { const bid = m === HIGH ? 98.5 : 99.8; return `TIPS,91282CX${i}0,${m},0.0175,100,${bid},110,${(bid * 1.1).toFixed(3)}`; });
  await setupRoutes(page, [...MARKET_QUOTES_CSV.split('\n'), ...tips].join('\n'));
  await page.goto('./');
  await expect(spreadBtn(page)).toBeEnabled({ timeout: wait(8000) });
  await spreadBtn(page).click();
  await page.fill('#startMaturity', '2034-01-15');
  await page.fill('#endMaturity', '2037-02-15');
  const view = () => page.evaluate(() => {
    const c = Chart.getChart('spreadPriceChart'), { min, max } = c.scales.y;
    return { min, max, ys: c.data.datasets[0].data.map(p => p.y) };
  });
  await expect.poll(async () => (await view()).ys.length).toBe(tips.length);
  // The legend marker is the mark on the chart: a cross for the securities, a line for the average.
  expect(await page.evaluate(() => Chart.getChart('spreadPriceChart').legend.legendItems.map(i => i.pointStyle))).toEqual(['line', 'crossRot']);
  for (const when of ['first draw', 'after Reset Zoom']) {
    const { min, max, ys } = await view();
    expect(Math.max(...ys), when).toBeCloseTo(1.5, 1);
    expect(max, when).toBeGreaterThanOrEqual(Math.max(...ys));
    expect(min, when).toBeLessThanOrEqual(Math.min(...ys));
    await page.click('#resetZoom');
  }
});

test('TIPS Yield Spread chart leaves out an outlier only while Clip Outliers is checked', async ({ page }) => {
  // The bid yield of the 2036-07-15 TIPS is far above those of its neighbors.
  const tips = ['2034-04-15', '2034-07-15', '2034-10-15', '2035-04-15', '2035-07-15', '2035-10-15', '2036-07-15']
    .map((m, i) => { const bid = i === 6 ? 90 : 99.8; return `TIPS,91282CX${i}0,${m},0.0175,100,${bid},110,${(bid * 1.1).toFixed(3)}`; });
  await setupRoutes(page, [...MARKET_QUOTES_CSV.split('\n'), ...tips].join('\n'));
  await page.goto('./');
  await expect(spreadBtn(page)).toBeEnabled({ timeout: wait(8000) });
  await spreadBtn(page).click();
  await page.fill('#startMaturity', '2034-01-15');
  await page.fill('#endMaturity', '2037-02-15');
  const highestShown = () => page.evaluate(() => {
    const c = Chart.getChart('spreadYieldChart'), ys = c.data.datasets[0].data.map(p => p.y);
    return ys.length === 7 ? c.scales.y.max >= Math.max(...ys) : null;
  });
  const clip = page.locator('#tipsClipOutliers');
  await expect(clip).toBeChecked();
  await expect.poll(highestShown).toBe(false);
  await clip.uncheck();
  await expect.poll(highestShown).toBe(true);
  await page.click('#resetZoom');
  expect(await highestShown(), 'after Reset Zoom').toBe(true);
  await page.click('[data-mode="yield"]');
  await expect(clip).not.toBeChecked();
  await spreadBtn(page).click();
  await expect.poll(highestShown).toBe(true);
  await clip.check();
  await expect.poll(highestShown).toBe(false);
});

// The real yield spreads of January 2034 to February 2040 are within 2 bps of each other.
test('TIPS spread charts: a spread 2 bps above its neighbors stays in scale, and the average is straight where no TIPS mature', async ({ page }) => {
  const tips = ['2034-01-15', '2034-07-15', '2035-01-15', '2035-07-15', '2036-01-15', '2036-07-15', '2040-02-15']
    .map((m, i) => { const bid = [99.83, 99.84, 99.84, 99.79, 99.82, 99.66, 99.66][i]; return `TIPS,91282CX${i}0,${m},0.0175,100,${bid},110,${(bid * 1.1).toFixed(3)}`; });
  await setupRoutes(page, [...MARKET_QUOTES_CSV.split('\n'), ...tips].join('\n'));
  await page.goto('./');
  await expect(spreadBtn(page)).toBeEnabled({ timeout: wait(8000) });
  await spreadBtn(page).click();
  await page.fill('#startMaturity', '2034-01-01');
  await page.fill('#endMaturity', '2040-02-28');
  await expect(page.locator('#tipsClipOutliers')).toBeChecked();
  const view = id => page.evaluate(i => {
    const c = Chart.getChart(i), pts = c.data.datasets[0].data;
    return { max: c.scales.y.max, x: pts.map(p => p.x), y: pts.map(p => p.y), avg: c.data.datasets[1]?.data };
  }, id);
  await expect.poll(async () => (await view('spreadYieldChart')).y.length).toBe(tips.length);
  for (const id of ['spreadYieldChart', 'spreadPriceChart']) {
    const { max, x, y, avg } = await view(id);
    expect(max, id).toBeGreaterThanOrEqual(Math.max(...y));
    expect(avg.map(p => p.x), id).toEqual(x);
  }
});

// Definitions (YieldCurves/knowledge/3.2_Render_Charts_And_Tables.md#show-definitions)
test('hovering over a term shows its definition in the legend, the Show row and the column header', async ({ page }) => {
  const tip = page.locator('#col-tooltip');
  // The centre of the legend item of `text`, in viewport pixels.
  const legendPoint = text => page.evaluate(t => {
    const { legend, canvas } = Chart.getChart('yieldChart');
    const i = legend.legendItems.findIndex(it => it.text === t);
    if (i < 0) throw new Error('no legend item ' + t);
    const b = legend.legendHitBoxes[i], c = canvas.getBoundingClientRect();
    return { x: c.left + b.left + b.width / 2, y: c.top + b.top + b.height / 2 };
  }, text);
  const expectTip = async (title, at) => {
    await expect(tip, at).toBeVisible();
    await expect(tip.locator('b').first(), at).toHaveText(title);
    const box = await tip.boundingBox(), view = page.viewportSize();
    expect(box.y, at).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height, at).toBeLessThanOrEqual(view.height);
    expect(box.x + box.width, at).toBeLessThanOrEqual(view.width);
  };
  const TERMS = [['Ask', 'ask-yield', 'Ask Yield'], ['SA', 'sa-yield', 'SA Yield — Seasonal Adjustment'], ['SAO', 'sao-yield', 'SAO Yield — Smooth Curve Fit']];

  await loadTips(page);
  for (const { tab, controls, table, suffix } of [
    { tab: 'tips', controls: '#tipsControls', table: '#saTable', suffix: '' },
    { tab: 'bei', controls: '#beiControls', table: '#beiTable', suffix: ' BEI' },
  ]) {
    await page.click(`[data-tab="${tab}"]`);
    await expect.poll(() => page.evaluate(() => Chart.getChart('yieldChart')?.legend.legendItems.map(i => i.text).join())).toContain('SAO' + suffix);
    for (const [term, key, title] of TERMS) {
      const p = await legendPoint(term + suffix);
      await page.mouse.move(p.x, p.y);
      await expectTip(title, `${tab} legend ${term}`);
      // Straight to the Show row: the leave of the legend item, reported a frame late, must not hide this popup.
      await page.hover(`${controls} a[data-col="${key}"]`);
      await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
      await expectTip(title, `${tab} Show row ${term}`);
      await page.locator(`${table} th[data-tip="${key}"]`).last().hover();
      await expectTip(title, `${tab} column header ${term}`);
      await page.hover('h1');
      await expect(tip).toBeHidden();
    }
  }
  // A click still opens the popup that stays.
  await page.click('#beiControls a[data-col="sa-yield"]');
  await expect(page.locator('#drill-title')).toHaveText('SA Yield — Seasonal Adjustment');
  await expect(tip).toBeHidden();
});

test('every Help link names an anchor or a document that exists', async ({ page }) => {
  await loadTips(page);
  const { anchors, docs } = await page.evaluate(() => {
    const t = document.getElementById('help-template').content;
    return { anchors: [...t.querySelectorAll('a[data-dd]')].map(a => a.dataset.dd), docs: [...t.querySelectorAll('a[data-doc]')].map(a => a.dataset.doc) };
  });
  expect(anchors.length).toBeGreaterThan(0);
  const dd = await (await page.request.get('/knowledge/DATA_DICTIONARY.md')).text();
  for (const a of anchors) expect(dd, a).toContain(`<a id="${a}"></a>`);
  for (const d of docs) expect((await page.request.get('/' + d)).ok(), d).toBe(true);
});

test('Treasuries: unchecking Bills/Notes/Bonds with Spot on leaves only Spot curve rows', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await loadTreasuries(page);
  await page.locator('#showTsySpot').check();
  await page.locator('#filterBills').uncheck();
  await page.locator('#filterNotes').uncheck();
  await page.locator('#filterBonds').uncheck();
  // Security rows are gone, but Spot curve rows remain — the curve fits the full non-STRIP
  // set regardless of which security types are checked (per 3.2.3 Draw Treasuries view).
  const rows = page.locator('#nominalsTable tbody tr');
  await expect(rows.first()).toContainText('Spot (');
  await expect(page.locator('#nominalsTable tbody tr', { hasText: '912797TB3' })).toHaveCount(0);
  // re-check restores the per-bond rows too
  await page.locator('#filterNotes').check();
  await expect(page.locator('#nominalsTable tbody tr', { hasText: '91282CBT7' })).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('Treasuries Ask column: implied by any security type, gone when none are checked', async ({ page }) => {
  await loadTreasuries(page);
  await expect(page.locator('#nominalsTable thead th', { hasText: 'Ask' })).toHaveCount(1);
  // Unclassified stays hidden for this fixture (no unrecognized CUSIP root in it), so it
  // can't be unchecked here and doesn't need to be — Bills/Notes/Bonds off is already every
  // visible, relevant type off.
  await expect(page.locator('#filterUnclassifiedRow')).toBeHidden();
  await page.locator('#filterBills').uncheck();
  await page.locator('#filterNotes').uncheck();
  await page.locator('#filterBonds').uncheck();
  // Ask has no checkbox of its own — with every security type off, there is nothing left
  // for it to imply, so the column disappears too.
  await expect(page.locator('#nominalsTable thead th', { hasText: 'Ask' })).toHaveCount(0);
  await page.locator('#filterBonds').check();
  await expect(page.locator('#nominalsTable thead th', { hasText: 'Ask' })).toHaveCount(1);
});

test('Treasuries All/None covers Spot too, since Ask has no checkbox of its own', async ({ page }) => {
  await loadTreasuries(page);
  await page.locator('#showTsySpot').check();
  await page.locator('#nominalsShowNone').click();
  await expect(page.locator('#filterBills')).not.toBeChecked();
  await expect(page.locator('#filterNotes')).not.toBeChecked();
  await expect(page.locator('#filterBonds')).not.toBeChecked();
  await expect(page.locator('#filterStrips')).not.toBeChecked();
  await expect(page.locator('#showTsySpot')).not.toBeChecked();
  await page.locator('#nominalsShowAll').click();
  await expect(page.locator('#filterBills')).toBeChecked();
  await expect(page.locator('#filterNotes')).toBeChecked();
  await expect(page.locator('#filterBonds')).toBeChecked();
  await expect(page.locator('#filterStrips')).toBeChecked();
  await expect(page.locator('#showTsySpot')).toBeChecked();
});

// ─── Maturity Range recomputes to match whatever is currently checked ────────────────────

test('Treasuries: checking Bills after None sets the range to match Bills, not the old range', async ({ page }) => {
  await loadTreasuries(page);
  await page.locator('#nominalsShowNone').click();
  await page.locator('#filterBills').check();
  const end = await page.locator('#endMaturity').inputValue();
  // The fixture's only Bill matures 2026-06-26 — the range must shrink to match it, not
  // stay at whatever wide span (out to the 2056 Bond) was showing before None was clicked.
  expect(new Date(end).getFullYear()).toBeLessThan(2030);
});

test('Treasuries: checking Spot alongside Bills-only expands the range to the full curve', async ({ page }) => {
  await loadTreasuries(page);
  await page.locator('#nominalsShowNone').click();
  await page.locator('#filterBills').check();
  const endBillsOnly = await page.locator('#endMaturity').inputValue();
  await page.locator('#showTsySpot').check();
  const endWithSpot = await page.locator('#endMaturity').inputValue();
  expect(new Date(endWithSpot).getTime()).toBeGreaterThan(new Date(endBillsOnly).getTime());
});

test('Treasuries: unchecking Bonds narrows the range back down to what remains checked', async ({ page }) => {
  await loadTreasuries(page);
  const endBefore = await page.locator('#endMaturity').inputValue();   // Bills+Notes+Bonds
  await page.locator('#filterBonds').uncheck();
  const endAfter = await page.locator('#endMaturity').inputValue();    // Bills+Notes only
  expect(new Date(endAfter).getTime()).toBeLessThan(new Date(endBefore).getTime());
  await page.locator('#filterBonds').check();
  await expect(page.locator('#endMaturity')).toHaveValue(endBefore);
});

test('Treasuries: a manually typed range holds until the next checkbox change', async ({ page }) => {
  await loadTreasuries(page);
  const before = await page.locator('#nominalsTable tbody tr').count();
  await page.evaluate(() => {
    const el = document.getElementById('endMaturity');
    el.value = '2027-01-01';
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
  const narrowed = await page.locator('#nominalsTable tbody tr').count();
  expect(narrowed).toBeLessThan(before);
  // The next checkbox change recomputes the range and drops the manual value.
  await page.locator('#filterBonds').uncheck();
  await page.locator('#filterBonds').check();
  await expect(page.locator('#endMaturity')).not.toHaveValue('2027-01-01');
});

test('Treasuries Spot fit spans the full nominal set regardless of which security types are checked', async ({ page }) => {
  await loadTreasuries(page);
  await page.locator('#showTsySpot').check();
  await page.locator('#filterBills').uncheck();
  await page.locator('#filterNotes').uncheck();
  await page.locator('#filterStrips').uncheck();
  // Only Bonds is left checked, but the Spot curve still fits the whole non-STRIP set — its
  // first term should come from the Bill's short maturity, not from the Bonds' 10y+ range.
  const firstCurveRow = page.locator('#nominalsTable tbody tr', { hasText: 'Spot (' }).first();
  await expect(firstCurveRow).toBeVisible();
  const termText = await firstCurveRow.locator('td').first().innerText();
  const term = parseFloat(termText.match(/\(([\d.]+)y\)/)[1]);
  expect(term).toBeLessThan(2);
});

// ─── Spot dataset is fully absent from the chart when unchecked, not merely hidden ───────

test('Treasuries: unchecked Spot has no chart dataset at all (no struck-through legend entry)', async ({ page }) => {
  await loadTreasuries(page);
  await expect(page.locator('#showTsySpot')).not.toBeChecked();
  const hasSpotBefore = await page.evaluate(() =>
    Object.values(Chart.instances).some(c => c.data.datasets.some(ds => ds.label.startsWith('Spot'))));
  expect(hasSpotBefore).toBe(false);
  await page.locator('#showTsySpot').check();
  const hasSpotAfter = await page.evaluate(() =>
    Object.values(Chart.instances).some(c => c.data.datasets.some(ds => ds.label.startsWith('Spot'))));
  expect(hasSpotAfter).toBe(true);
});
