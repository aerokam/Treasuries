// E2E regression tests — guards against GUI breakage (inop buttons, broken table render, drill popups)
// Run: npx playwright test
// Mocks EVERY R2 fetch (YieldsFromFedInvestPrices.csv, MarketQuotes.csv,
// RefCPI.csv, TipsRef.csv, YieldCurves.csv, BondHolidaysSifma.csv) via page.route() in beforeEach below, fulfilled with the file's current R2 content (r2Text, fetched once per run; nothing market-related is committed);
// the test browser has no live network egress in a sandboxed session, so an unmocked R2 URL fails with
// "Failed to fetch" (this is by design, not flakiness; well-known, see TESTING.md §Mock every R2 fetch).
// Any new required R2 fetch added to shared/src/market-data.js MUST get a matching route() mock here, or
// every test hangs/fails at the beforeEach's data-load wait, not just tests that touch the new field.

import { test, expect } from 'playwright/test';
import { wait } from '../../../scripts/retry-timeout.js';
import { readFileSync, writeFileSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { nextBondTradingDay, R2_ROOT, parseTipsRefRows } from '../../../shared/src/market-data.js';
import { indexRatio, lookupRefCpi, parseRefCpiRows, TREASURY_ROUNDING, NO_ROUNDING } from '../../../shared/src/ref-cpi.js';
import { parseHolidaySet, actualPaymentDate } from '../../../shared/src/settlement.js';
import { parseCsv as parseCsvRows } from '../../../shared/src/csv.js';
import { defaultFirstYear, tipsMaturingAfterExclusion } from '../../src/ladder-core.js';
import { localDate } from '../../src/date-util.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

// The Coupons link is on the settlement year's row only (4.5.1 §Coupon Counting link). With no TIPS maturing in the settlement year
// in today's quotes, the Rebalance ladder has no such row, and the tests of that link have nothing to act on.
const NO_SETTLEMENT_YEAR_ROW = 'no TIPS in the quotes matures in the settlement year, so the ladder has no settlement-year row to carry the Coupons link';

// Series the monthly jobs keep current are read from R2, once per run, not mirrored in tests/e2e.
const liveR2 = new Map();
function r2Text(r2Path) {
  if (!liveR2.has(r2Path)) liveR2.set(r2Path, fetch(R2_ROOT + '/' + r2Path, { cache: 'no-cache' }).then(res => {
    if (!res.ok) throw new Error(r2Path + ': HTTP ' + res.status);
    return res.text();
  }));
  return liveR2.get(r2Path);
}

// Compute today's T+1 settlement date using the same logic as the live app.
async function computeSettleDateStr() {
  const holidayText = await r2Text('misc/BondHolidaysSifma.csv');
  const bondHolidays = parseHolidaySet(parseCsvRows(holidayText, false));
  const now = new Date();
  const todayISO = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
  return nextBondTradingDay(todayISO, bondHolidays);
}

// Yields CSV with line 1 replaced by today's T+1 settlement date.
async function yieldsWithTodaySettlement() {
  const raw = await r2Text('Treasuries/YieldsFromFedInvestPrices.csv');
  const lines = raw.split('\n');
  lines[0] = await computeSettleDateStr();
  return lines.join('\n');
}

// Market quotes with the Download Date replaced by today's actual date (not T+1 —
// the app derives T+1 itself from this date, same as a real download would settle T+1 from
// today).
async function marketQuotesWithTodayDownloadDate() {
  const raw = await r2Text('Treasuries/MarketQuotes.csv');
  const now = new Date();
  const mo = String(now.getMonth() + 1).padStart(2, '0');
  const dy = String(now.getDate()).padStart(2, '0');
  return raw.replace(/^[^\n]*/, `${now.getFullYear()}-${mo}-${dy} 12:00`);
}

// Holdings CSV for rebalance tests (Format 3: cusip,qty) — single canonical copy in data/
const HOLDINGS_PATH = path.join(ROOT, 'data', 'SampleHoldings.csv');
// The Build tab's default First Year (DD §5.1 Default First Year), set before each test, so years in these tests
// are written relative to it (SY + 1 is the second year) and do not go stale when the calendar turns.
let SY = 0;

// The default First Year derived from today's quotes with the helper the app itself uses.
async function defaultFirstYearFromQuotes() {
  const tips = new Map();
  for (const f of parseCsvRows(await r2Text('Treasuries/MarketQuotes.csv'), false)) {
    if (f[0] === 'TIPS') tips.set(f[1], { maturity: localDate(f[2]) });
  }
  return defaultFirstYear(tips, localDate(await computeSettleDateStr()));
}

// cusip -> maturity year for every TIPS in today's quotes, to tell which year a bond in an exported file belongs to.
// The structural gap, read from the First Year dropdown (the gap years are labelled): Build tab only.
async function gapYears(page) {
  return page.locator('#first-year option').evaluateAll(os => os.filter(o => /gap/.test(o.textContent)).map(o => Number(o.value)));
}

async function maturityYears() {
  const years = new Map();
  for (const f of parseCsvRows(await r2Text('Treasuries/MarketQuotes.csv'), false)) {
    if (f[0] === 'TIPS') years.set(f[1], Number(f[2].slice(0, 4)));
  }
  return years;
}

// A holdings file made the way a user makes one: Build a ladder, export CUSIP/Qty. `dropYears` removes the bonds of
// those years, to leave interior holes. Only the bond rows are kept (no per-year DARA block), so the result reads
// as a plain position list.
async function makeLadderFile(page, name, { lastYear, dropYears = [] }) {
  await page.locator('.tab-btn[data-mode="build"]').click();
  await page.locator('#last-year').selectOption({ value: String(lastYear) });
  await page.locator('#dara').fill('40000');
  await page.locator('#run-btn').click();
  await expect(page.locator('#build-output')).toHaveCSS('display', 'block', { timeout: wait(4_000) });
  const dl = page.waitForEvent('download');
  await chooseMenu(page, 'export-menu', 'cusip-qty');
  const raw = test.info().outputPath(name + '-raw.csv');
  await (await dl).saveAs(raw);
  const years = await maturityYears();
  const drop = new Set(dropYears);
  const lines = readFileSync(raw, 'utf8').split(/\r?\n/).filter(l => /^[A-Z0-9]{9},/.test(l) && !drop.has(years.get(l.split(',')[0])));
  const out = test.info().outputPath(name);
  writeFileSync(out, ['cusip,qty,excess', ...lines].join('\n') + '\n');
  await page.locator('.tab-btn[data-mode="rebalance"]').click();
  return out;
}

// The #dara box shows a literal number for a flat scalar, or is blank with a "by year" placeholder
// whenever the shape is custom per-year (a single number would be misleading there).
// Returns the value as a string when set, or the literal token 'by year' when blank+placeholder.
async function daraDisplay(page) {
  const dara = page.locator('#dara');
  const val = (await dara.inputValue()).trim();
  if (val !== '') return val;
  const placeholder = await dara.getAttribute('placeholder');
  return placeholder === 'by year' ? 'by year' : '';
}

// Import/Export are a button+popup, not a native <select> (4.5 §Row 1 — WebKit doesn't
// carry a strong enough user gesture through a <select>'s 'change' event to open a file picker/save).
// `menu` is 'import-menu' or 'export-menu'; `choice` is the target item's data-choice value.
async function chooseMenu(page, menu, choice) {
  await page.locator(`#${menu}-btn`).click();
  await page.locator(`#${menu}-list .menu-dropdown-item[data-choice="${choice}"]`).click();
}

// The sample holdings carry no DARA Plan, so their derived Per-Year DARA is confirmed before a Rebalance.
async function loadSample(page) {
  await page.locator('#holdings-file').setInputFiles(HOLDINGS_PATH);
  await page.locator('#confirm-dara-btn').click();
}

test.beforeEach(async ({ page }) => {
  const yieldsBody = await yieldsWithTodaySettlement();
  SY = await defaultFirstYearFromQuotes();
  await page.route('**/Treasuries/YieldsFromFedInvestPrices.csv', r =>
    r.fulfill({ body: yieldsBody, contentType: 'text/csv' }));
  await page.route('**/Treasuries/MarketQuotes.csv', async r =>
    r.fulfill({ body: await marketQuotesWithTodayDownloadDate(), contentType: 'text/csv' }));
  await page.route('**/TIPS/RefCPI.csv', async r =>
    r.fulfill({ body: await r2Text('TIPS/RefCPI.csv'), contentType: 'text/csv' }));
  await page.route('**/TIPS/TipsRef.csv', async r =>
    r.fulfill({ body: await r2Text('TIPS/TipsRef.csv'), contentType: 'text/csv' }));
  await page.route('**/Treasuries/YieldCurves.csv', async r =>
    r.fulfill({ body: await r2Text('Treasuries/YieldCurves.csv'), contentType: 'text/csv' }));
  await page.route('**/misc/BondHolidaysSifma.csv', async r =>
    r.fulfill({ body: await r2Text('misc/BondHolidaysSifma.csv'), contentType: 'text/csv' }));
  // Allow sample pre-populate to succeed (fetches data/SampleHoldings.csv via serve)
  await page.goto('./');
  // Wait for data load: run button must be enabled
  await expect(page.locator('#run-btn')).not.toBeDisabled({ timeout: wait(4_000) });
  // The run button is enabled before the startup preload of the sample holdings and their DARA plan
  // has finished; a test that uploads its own file in that window races it.
  await expect(page.locator('html')).toHaveAttribute('data-startup-loaded', 'true', { timeout: wait(4_000) });
  // Maturity preference, Allocation policy, Pre-ladder interest and the other such fields are under Settings.
  await page.locator('#gap-settings-btn').click();
});

// A TIPS maturing within EXCLUDE_MATURING_WITHIN_MONTHS months of the Settlement Date is not counted: the First Year choices and the default start at
// the Default First Year (DD §5.1), and a default build runs from it.
test('Build First Year: the choices and the default start at the Default First Year, and the default build runs', async ({ page }) => {
  await page.locator('.tab-btn[data-mode="build"]').click();
  const values = await page.locator('#first-year option').evaluateAll(os => os.map(o => o.value).filter(v => v !== ''));
  expect(Number(values[0]), 'the first choice is the Default First Year').toBe(SY);
  await expect(page.locator('#first-year')).toHaveValue(String(SY));
  await page.locator('#dara').fill('40000');
  await page.locator('#run-btn').click();
  await expect(page.locator('#build-output')).toHaveCSS('display', 'block', { timeout: wait(4_000) });
  await expect(page.locator('#val-range')).toContainText(String(SY) + '–');
});

// ── 1. Data load ──────────────────────────────────────────────────────────────
// @SampleHoldings marks the tests whose result depends on what data/SampleHoldings.csv holds (and the
// two that catch a file that no longer loads). A push that changes only the sample files runs just
// these (knowledge/Testing.md §3.0).
test('data loads: info strip shows Trade/Settle, no Ref CPI control in either mode, run button enabled', { tag: '@SampleHoldings' }, async ({ page }) => {
  await expect(page.locator('#info-source')).toContainText('Trade:');
  await expect(page.locator('#info-source')).toContainText('Settle:');
  await expect(page.locator('#run-btn')).not.toBeDisabled();

  // Both modes price at the settlement date, so neither offers a Ref CPI date to change
  // (3.0 §Ref CPI Date). A ladder stated at an older date arrives as a file that records
  // one, not as a control the user sets.
  for (const mode of ['rebalance', 'build']) {
    if (mode === 'build') await page.locator('.tab-btn[data-mode="build"]').click();
    await expect(page.locator('#info-source')).not.toContainText('Ref CPI:');
    await expect(page.locator('#refcpi-link')).toHaveCount(0);
    await expect(page.locator('#refcpi-picker')).toHaveCount(0);
  }
});

// ── 2. Mode toggle ────────────────────────────────────────────────────────────
test('mode toggle: switching to Build narrows the Import menu to DARA Plan, shows year fields; run button re-labeled', async ({ page }) => {
  // Start in Rebalance mode
  await expect(page.locator('#run-btn')).toHaveText('Rebalance Ladder');
  await expect(page.locator('#import-menu-btn')).toBeVisible();
  await expect(page.locator('#import-opt-cusip-qty')).toBeEnabled();
  await expect(page.locator('#field-last-year')).not.toBeVisible();

  // Switch to Build — Import menu stays visible (DARA Plan still importable there) but loses the
  // CUSIP/Qty option, since Build has no holdings to browse for.
  await page.locator('.tab-btn[data-mode="build"]').click();
  await expect(page.locator('#run-btn')).toHaveText('Build Ladder');
  await expect(page.locator('#import-menu-btn')).toBeVisible();
  await expect(page.locator('#import-opt-cusip-qty')).toBeHidden();
  await expect(page.locator('#field-last-year')).toBeVisible();

  // Switch back to Rebalance
  await page.locator('.tab-btn[data-mode="rebalance"]').click();
  await expect(page.locator('#run-btn')).toHaveText('Rebalance Ladder');
  await expect(page.locator('#import-menu-btn')).toBeVisible();
  await expect(page.locator('#import-opt-cusip-qty')).toBeEnabled();
  await expect(page.locator('#field-last-year')).not.toBeVisible();
});

// ── 2b. Import/Export popup open/close ─────────────────────────────────────────
// Regression test for a real bug this exact setup produced: `.menu-dropdown`/`.menu-dropdown-item`
// both set `display` explicitly, which silently overrides the `[hidden]` attribute's default
// `display:none` at equal CSS specificity — the popup rendered open at all times regardless of the
// `hidden` attribute the toggle logic was setting. Playwright's .click() doesn't care whether an
// element was already visually open, so every earlier test still passed even with this bug present;
// this test asserts the actual visual open/closed state, not just that a click has an effect.
test('Import menu popup is closed by default, opens on button click, closes on outside click', async ({ page }) => {
  await expect(page.locator('#import-menu-list')).toBeHidden();
  await page.locator('#import-menu-btn').click();
  await expect(page.locator('#import-menu-list')).toBeVisible();
  await page.locator('body').click({ position: { x: 5, y: 5 } });
  await expect(page.locator('#import-menu-list')).toBeHidden();
});

// ── 3. Rebalance run ──────────────────────────────────────────────────────────
test('rebalance: uploading holdings and clicking Run renders table with rows', { tag: '@SampleHoldings' }, async ({ page }) => {
  await loadSample(page);
  await page.locator('#run-btn').click();

  // Table must appear with at least one data row (td, not th)
  const table = page.locator('#simple-table');
  await expect(table).toBeVisible({ timeout: wait(4_000) });
  const rows = table.locator('tbody tr');
  await expect(rows).toHaveCount(await rows.count()); // stabilizes
  expect(await rows.count()).toBeGreaterThan(0);
});

test('rebalance: net-cash-inline visible and DARA populated after run', { tag: '@SampleHoldings' }, async ({ page }) => {
  await loadSample(page);
  await page.locator('#run-btn').click();
  await expect(page.locator('#simple-table tbody tr').first()).toBeVisible({ timeout: wait(4_000) });
  await expect(page.locator('#net-cash-inline')).toBeVisible();
  // DARA is set from portfolio ARA on file load — shows either a number or "by year"
  expect(await daraDisplay(page)).not.toBe('');
});

test('rebalance: net cash value populated after run', { tag: '@SampleHoldings' }, async ({ page }) => {
  await loadSample(page);
  await page.locator('#run-btn').click();
  await expect(page.locator('#simple-table tbody tr').first()).toBeVisible({ timeout: wait(4_000) });
  // net-cash-inline uses CSS display:none with style.display='' override — check content directly
  const val = await page.locator('#net-cash-val').textContent();
  expect(val).toBeTruthy();
});

// ── 4. Build run ──────────────────────────────────────────────────────────────
test('build: selecting last year and clicking Run renders build table', async ({ page }) => {
  await page.locator('.tab-btn[data-mode="build"]').click();
  await expect(page.locator('#run-btn')).toHaveText('Build Ladder');

  // DARA defaults to 10000 in build mode; pick the last available year (ensures range > 1 rung)
  const lastYearSel = page.locator('#last-year');
  const optionCount = await lastYearSel.locator('option').count();
  await lastYearSel.selectOption({ index: optionCount - 1 });

  await page.locator('#run-btn').click();

  // build-output becomes display:block after successful run
  await expect(page.locator('#build-output')).toHaveCSS('display', 'block', { timeout: wait(4_000) });
  const rows = page.locator('#build-table tbody tr');
  expect(await rows.count()).toBeGreaterThan(0);
});

// Maturity preference (2.0 §Maturity Selection Within a Funded Year) is shared UI, visible in
// both modes since Rebalance's target side reads it too (rebalance-lib.js allocationPolicy B) --
// previously Build-only. Each mode keeps its own independent selection (see the next test).
test('maturity preference field visible in both Rebalance and Build', async ({ page }) => {
  await expect(page.locator('#field-build-maturity')).toBeVisible();
  await page.locator('.tab-btn[data-mode="build"]').click();
  await expect(page.locator('#field-build-maturity')).toBeVisible();
  await page.locator('.tab-btn[data-mode="rebalance"]').click();
  await expect(page.locator('#field-build-maturity')).toBeVisible();
});

// Maturity preference / Allocation policy live directly in the main form card, not gated behind
// a DARA existing. Asserted with NO holdings loaded and no DARA entered (freshest possible state).
test('Maturity preference and Allocation policy are visible before any DARA exists', async ({ page }) => {
  await expect(page.locator('#field-build-maturity')).toBeVisible();
  await expect(page.locator('#field-alloc-policy')).toBeVisible();
});

// Maturity preference 'last'/'first' already commits every year to one fixed direction, which is
// exactly what allocation policy 'maturity' expresses -- letting 'equal'/'saYield' apply on top of
// a fixed direction is what caused priority order to look wrong regardless of which was picked.
// The dropdown locks to 'Maturity order' (disabled) under 'last'/'first' and unlocks for
// 'all'/'semiannual'/'select', which have no single fixed direction of their own.
test('allocation policy locks to Maturity order under a fixed maturity preference, unlocks otherwise', async ({ page }) => {
  await expect(page.locator('#build-maturity')).toHaveValue('last'); // default
  await expect(page.locator('#rebal-alloc-policy')).toBeDisabled();
  await expect(page.locator('#rebal-alloc-policy')).toHaveValue('maturity');

  await page.locator('#build-maturity').selectOption('all');
  await expect(page.locator('#rebal-alloc-policy')).toBeEnabled();

  await page.locator('#build-maturity').selectOption('first');
  await expect(page.locator('#rebal-alloc-policy')).toBeDisabled();
  await expect(page.locator('#rebal-alloc-policy')).toHaveValue('maturity');

  await page.locator('#build-maturity').selectOption('semiannual');
  await expect(page.locator('#rebal-alloc-policy')).toBeEnabled();
});

test('maturity preference: Rebalance and Build keep independent selections across a mode switch', async ({ page }) => {
  await page.locator('#build-maturity').selectOption('first');
  await page.locator('.tab-btn[data-mode="build"]').click();
  await expect(page.locator('#build-maturity')).toHaveValue('last'); // Build's own untouched default
  await page.locator('#build-maturity').selectOption('all');
  await page.locator('.tab-btn[data-mode="rebalance"]').click();
  await expect(page.locator('#build-maturity')).toHaveValue('first'); // Rebalance's own selection survives
  await page.locator('.tab-btn[data-mode="build"]').click();
  await expect(page.locator('#build-maturity')).toHaveValue('all'); // Build's own selection survives too
});

test('build: first-to-mature preference runs successfully', async ({ page }) => {
  await page.locator('.tab-btn[data-mode="build"]').click();
  const lastYearSel = page.locator('#last-year');
  const optionCount = await lastYearSel.locator('option').count();
  await lastYearSel.selectOption({ index: optionCount - 1 });
  await page.locator('#build-maturity').selectOption('first');
  await page.locator('#run-btn').click();
  await expect(page.locator('#build-output')).toHaveCSS('display', 'block', { timeout: wait(4_000) });
  expect(await page.locator('#build-table tbody tr').count()).toBeGreaterThan(0);
});

test('pre-ladder interest checkbox visible in both Build and Rebalance', async ({ page }) => {
  // PLI is shown in Rebalance (default mode) — allows Build→Rebalance symmetry testing
  await expect(page.locator('#field-pre-ladder')).toBeVisible();
  await page.locator('.tab-btn[data-mode="build"]').click();
  await expect(page.locator('#field-pre-ladder')).toBeVisible();
  await page.locator('.tab-btn[data-mode="rebalance"]').click();
  await expect(page.locator('#field-pre-ladder')).toBeVisible();
});

test('build: pre-ladder interest zeroes early years and all row amounts stay near DARA', async ({ page }) => {
  // Regression guard: zeroed years must show ~DARA (preLadderCredit + laterMatInt),
  // NOT just laterMatInt (~24k when DARA=100k).
  await page.locator('.tab-btn[data-mode="build"]').click();

  // Pick a firstYear well into the future (~2030) so pool = preLadderYears × annualInt
  // is large enough to zero at least one funded year.
  const firstYearSel = page.locator('#first-year');
  const fyCount = await firstYearSel.locator('option').count();
  const fyIdx = Math.min(5, fyCount - 1); // option ~2030, or last if fewer options
  await firstYearSel.selectOption({ index: fyIdx });

  const lastYearSel = page.locator('#last-year');
  const optionCount = await lastYearSel.locator('option').count();
  await lastYearSel.selectOption({ index: optionCount - 1 });

  await page.locator('#dara').fill('100000');
  await page.locator('#pre-ladder-interest').check();
  await page.locator('#run-btn').click();
  await expect(page.locator('#build-output')).toHaveCSS('display', 'block', { timeout: wait(4_000) });

  // Amount is a fyLevel column: value lives in group header rows (td[1] after the colspan label),
  // not in child rows (which render blank). Check group headers only.
  // Before fix: zeroed rows showed only laterMatInt (~24k) — far below 40k threshold.
  const headers = page.locator('#build-table tbody tr.fy-group-header');
  const rowCount = await headers.count();
  for (let i = 0; i < rowCount; i++) {
    const amtText = await headers.nth(i).locator('td').nth(1).textContent().catch(() => '');
    const amt = parseFloat((amtText ?? '').replace(/[^0-9.-]/g, ''));
    if (!isNaN(amt) && amt > 0) {
      expect(amt, `Group header ${i} amount ${amt} is unexpectedly low (pre-ladder credit missing?)`).toBeGreaterThan(40000);
    }
  }
});

// ── 5. Help modal ─────────────────────────────────────────────────────────────
test('help modal: opens on ? button, closes on × button', async ({ page }) => {
  const overlay = page.locator('#help-overlay');
  await expect(overlay).not.toBeVisible();

  await page.locator('#help-btn').click();
  await expect(overlay).toBeVisible();

  await page.locator('#help-close').click();
  await expect(overlay).not.toBeVisible();
});

test('help modal: closes on backdrop click', async ({ page }) => {
  await page.locator('#help-btn').click();
  await expect(page.locator('#help-overlay')).toBeVisible();

  // Click the overlay background (not the inner modal)
  await page.locator('#help-overlay').click({ position: { x: 5, y: 5 } });
  await expect(page.locator('#help-overlay')).not.toBeVisible();
});

// Regression: the help modal is supposed to be draggable/resizable like every other modal
// (src/modal.js makeDraggableResizable), but the wiring (id, resize handles, position:fixed,
// the makeDraggableResizable() call itself) went missing at some point. Drag the title bar and
// confirm the modal actually moves.
test('help modal: draggable via its title bar', async ({ page }) => {
  await page.locator('#help-btn').click();
  const modal = page.locator('#help-modal');
  await expect(modal).toBeVisible();

  const before = await modal.boundingBox();
  const title = page.locator('#help-title');
  const titleBox = await title.boundingBox();

  await page.mouse.move(titleBox.x + titleBox.width / 2, titleBox.y + 10);
  await page.mouse.down();
  await page.mouse.move(titleBox.x + titleBox.width / 2 + 80, titleBox.y + 60, { steps: 5 });
  await page.mouse.up();

  const after = await modal.boundingBox();
  expect(after.x, 'modal moved horizontally after dragging its title bar').not.toBe(before.x);
  expect(after.y, 'modal moved vertically after dragging its title bar').not.toBe(before.y);
});

// ── 6. Drill popup ────────────────────────────────────────────────────────────
test('drill popup: clicking a drillable cell opens popup, × closes it', async ({ page }) => {
  // Run rebalance to get a table first
  await loadSample(page);
  await page.locator('#run-btn').click();
  await expect(page.locator('#simple-table tbody tr').first()).toBeVisible({ timeout: wait(4_000) });

  // Click the first drillable cell (td with data-col attribute)
  const drillCell = page.locator('#simple-table tbody td[data-col]').first();
  await expect(drillCell).toBeVisible();
  await drillCell.click();

  await expect(page.locator('#drill-overlay')).toBeVisible({ timeout: wait(4_000) });
  await expect(page.locator('#drill-content')).not.toBeEmpty();

  // Close with × button
  await page.locator('#drill-close').click();
  await expect(page.locator('#drill-overlay')).not.toBeVisible();
});

test('drill popup: closes on backdrop click', async ({ page }) => {
  await loadSample(page);
  await page.locator('#run-btn').click();
  await expect(page.locator('#simple-table tbody tr').first()).toBeVisible({ timeout: wait(4_000) });

  await page.locator('#simple-table tbody td[data-col]').first().click();
  await expect(page.locator('#drill-overlay')).toBeVisible({ timeout: wait(4_000) });

  // Click outside the modal (top-left of overlay)
  await page.locator('#drill-overlay').click({ position: { x: 5, y: 5 } });
  await expect(page.locator('#drill-overlay')).not.toBeVisible();
});

// ── 8. Level 3 Drill-down ────────────────────────────────────────────────────
test('drill popup: clicking Ref CPI in Level 2 opens Level 3 Ref CPI popup', async ({ page }) => {
  await loadSample(page);
  await page.locator('#run-btn').click();
  await expect(page.locator('#simple-table tbody tr').first()).toBeVisible({ timeout: wait(4_000) });
  // Groups collapsed after render — expand first group so drillable cells are visible
  await page.locator('#simple-table tbody tr.fy-group-header').first().click();

  await page.locator('#simple-table tbody td[data-col="costBefore"]').first().click();
  await expect(page.locator('#drill-overlay')).toBeVisible();

  const refCpiLabel = page.locator('.drill-l3[data-l3="refCPI"]');
  await expect(refCpiLabel).toBeVisible();
  await refCpiLabel.click();

  const l3Popup = page.locator('#shared-popup');
  await expect(l3Popup).toBeVisible();
  await expect(l3Popup).toContainText('Ref CPI Interpolation');
  await expect(l3Popup).toContainText('Interpolation Formula');
  
  // Check for CFR link
  const cfrLink = l3Popup.locator('a[href*="356"]');
  await expect(cfrLink).toBeVisible();

  await l3Popup.locator('#sp-close').click();
  await expect(l3Popup).not.toBeVisible();
});

test('drill popup: clicking Index Ratio in Level 2 opens Level 3 Index Ratio popup', async ({ page }) => {
  await loadSample(page);
  await page.locator('#run-btn').click();
  await expect(page.locator('#simple-table tbody tr').first()).toBeVisible({ timeout: wait(4_000) });
  // Groups collapsed after render — expand first group so drillable cells are visible
  await page.locator('#simple-table tbody tr.fy-group-header').first().click();

  await page.locator('#simple-table tbody td[data-col="costBefore"]').first().click();
  await expect(page.locator('#drill-overlay')).toBeVisible();

  const irLabel = page.locator('.drill-l3[data-l3="indexRatio"]');
  await expect(irLabel).toBeVisible();
  await irLabel.click();

  const l3Popup = page.locator('#shared-popup');
  await expect(l3Popup).toBeVisible();
  await expect(l3Popup).toContainText('Index Ratio Calculation');
  await expect(l3Popup).toContainText('Authority');

  await l3Popup.locator('#sp-close').click();
  await expect(l3Popup).not.toBeVisible();
});

test('drill popup: clicking Pre-ladder credit opens Level 3 pool composition with the Future 30Y interest line', async ({ page }) => {
  // Regression guard: the L3 handler must read `summary` in its own scope (it was previously
  // block-scoped to the `if (drill)` branch, so clicking Pre-ladder credit threw and did nothing).
  await page.locator('.tab-btn[data-mode="build"]').click();

  const firstYearSel = page.locator('#first-year');
  const fyCount = await firstYearSel.locator('option').count();
  await firstYearSel.selectOption({ index: Math.min(5, fyCount - 1) }); // ~2032 → real pre-ladder window
  const lastYearSel = page.locator('#last-year');
  const lyCount = await lastYearSel.locator('option').count();
  await lastYearSel.selectOption({ index: lyCount - 1 });               // the ladder's last year at most → Future 30Y years

  await page.locator('#dara').fill('100000');
  await page.locator('#pre-ladder-interest').check();
  await page.locator('#run-btn').click();
  await expect(page.locator('#build-output')).toHaveCSS('display', 'block', { timeout: wait(4_000) });

  // Find a funded year whose Amount popup has a drillable "Pre-ladder credit" line.
  const amtCells = page.locator('#build-table td.drillable[data-col="amount"]');
  const n = await amtCells.count();
  expect(n, 'no drillable Amount cells rendered').toBeGreaterThan(0);

  let found = false;
  for (let i = 0; i < n; i++) {
    await amtCells.nth(i).click();
    await expect(page.locator('#drill-overlay')).toBeVisible({ timeout: wait(4_000) });
    const plc = page.locator('.drill-l3[data-l3="plcpool"]');
    if (await plc.count() > 0) {
      await plc.first().click();
      const l3 = page.locator('#shared-popup');
      await expect(l3).toBeVisible();                                   // was failing: nothing happened
      await expect(l3).toContainText('Total Pre-Ladder Interest');
      await expect(l3).toContainText('Pre-ladder coupon interest');
      await expect(l3).toContainText('Pre-ladder interest from the Simulated Outstanding Future 30Y TIPS and the Excess TIPS');
      await expect(l3).toContainText('Net Cash');                      // the issue dates before the ladder starts
      await l3.locator('#sp-close').click();
      found = true;
      break;
    }
    await page.locator('#drill-close').click();
    await expect(page.locator('#drill-overlay')).not.toBeVisible();
  }
  expect(found, 'no funded year exposed a drillable Pre-ladder credit line').toBe(true);
});

test('drill popup: gap-year PLI credit drills into pool composition', async ({ page }) => {
  // A gap year's Amount, on its group header row, lists its Pre-ladder credit; it must drill into the
  // shared pool composition (slice encoded in the data-l3 key as plcpool:<slice>).
  await page.locator('.tab-btn[data-mode="build"]').click();
  const gap = await gapYears(page);
  await page.locator('#first-year').selectOption({ label: String(gap[0] - 1) });    // the gap years get PLI credit
  const lastYearSel = page.locator('#last-year');
  const lyCount = await lastYearSel.locator('option').count();
  await lastYearSel.selectOption({ index: lyCount - 1 });               // Future 30Y years → their interest in the pool

  await page.locator('#dara').fill('80000');
  await page.locator('#pre-ladder-interest').check();
  await page.locator('#run-btn').click();
  await expect(page.locator('#build-output')).toHaveCSS('display', 'block', { timeout: wait(4_000) });

  // The first gap year's group header row carries its Amount (2.0 §Amount of a Gap Year and a Future 30Y Year).
  const gapCell = page.locator(`#build-table tr.fy-group-header[data-fy="${gap[0]}"] td.drillable[data-col="yearAmount"]`);
  await expect(gapCell).toBeVisible();
  await gapCell.click();
  await expect(page.locator('#drill-overlay')).toBeVisible({ timeout: wait(4_000) });

  const gapPli = page.locator('.drill-l3[data-l3^="plcpool:"]').first();
  await expect(gapPli).toBeVisible();                                    // the Pre-ladder credit line
  await gapPli.click();

  const l3 = page.locator('#shared-popup');
  await expect(l3).toBeVisible();
  await expect(l3).toContainText('Total Pre-Ladder Interest');
  await expect(l3).toContainText('Pre-ladder interest from the Simulated Outstanding Future 30Y TIPS and the Excess TIPS');
  await expect(l3).toContainText('Applied to this year');
  await l3.locator('#sp-close').click();
  await expect(l3).not.toBeVisible();
});

// ── 9. Error handling ─────────────────────────────────────────────────────────
test('rebalance: running without holdings file shows status error', async ({ page, context }) => {
  // Block the pre-populate fetch so no sample file is loaded into the input
  await page.route('**/data/SampleHoldings.csv', r => r.abort());
  await page.reload();
  await expect(page.locator('#run-btn')).not.toBeDisabled({ timeout: wait(4_000) });

  await page.locator('#run-btn').click();
  await expect(page.locator('#status')).toContainText(/holdings|csv|file/i);
});

test('build: running without selecting last year shows status error', async ({ page }) => {
  await page.locator('.tab-btn[data-mode="build"]').click();
  // Clear DARA so we get an error before year check, set it
  await page.locator('#dara').fill('10000');
  // Clear the default last-year selection to trigger the error
  await page.locator('#last-year').selectOption('');
  await page.locator('#run-btn').click();
  await expect(page.locator('#status')).toContainText(/year/i);
});

// ── 9. Low-DARA edge cases ────────────────────────────────────────────────────
test('build: DARA below $1,000 is rejected before running', async ({ page }) => {
  await page.locator('.tab-btn[data-mode="build"]').click();
  const lastYearSel = page.locator('#last-year');
  const optionCount = await lastYearSel.locator('option').count();
  await lastYearSel.selectOption({ index: optionCount - 1 });
  await page.locator('#dara').fill('500');
  await page.locator('#run-btn').click();
  await expect(page.locator('#status')).toContainText(/1,000/i);
});

test('build: DARA $2,000 either renders table or shows DARA-too-low error with no crash', async ({ page }) => {
  await page.locator('.tab-btn[data-mode="build"]').click();
  const lastYearSel = page.locator('#last-year');
  const optionCount = await lastYearSel.locator('option').count();
  await lastYearSel.selectOption({ index: optionCount - 1 });
  await page.locator('#dara').fill('2000');
  await page.locator('#run-btn').click();

  // Must not leave the page in a broken state — either table renders or a clear error appears
  const tableVisible = await page.locator('#build-output').isVisible().catch(() => false);
  const statusText   = await page.locator('#status').textContent().catch(() => '');
  expect(tableVisible || /dara|too low/i.test(statusText)).toBeTruthy();

  // If table rendered: all Funded Year Amount cells must be non-negative
  if (tableVisible) {
    const rows = page.locator('#build-table tbody tr:not(.excess-subrow):not(.fy-group-header)');
    const rowCount = await rows.count();
    for (let i = 0; i < rowCount; i++) {
      const amtText = await rows.nth(i).locator('td').nth(4).textContent();
      const amt = parseFloat((amtText ?? '').replace(/[^0-9.-]/g, ''));
      if (!isNaN(amt)) expect(amt, `Row ${i} amount ${amt} is negative`).toBeGreaterThanOrEqual(0);
    }
  }
});

test('rebalance: DARA below $1,000 is rejected', async ({ page }) => {
  await loadSample(page);
  await page.locator('#dara').fill('500');
  await page.locator('#run-btn').click();
  await expect(page.locator('#status')).toContainText(/1,000/i);
});

// ── 10. No NaN in output ─────────────────────────────────────────────────────
async function assertNoNaN(page, tableSelector) {
  const cells = page.locator(tableSelector + ' td');
  const count = await cells.count();
  for (let i = 0; i < count; i++) {
    const text = (await cells.nth(i).textContent()) ?? '';
    expect(text, `Cell ${i} in ${tableSelector} contains NaN`).not.toContain('NaN');
  }
}

test('rebalance: no NaN in table cells or drill popup (auto-infer DARA)', { tag: '@SampleHoldings' }, async ({ page }) => {
  await loadSample(page);
  await page.locator('#run-btn').click();
  await expect(page.locator('#simple-table tbody tr').first()).toBeVisible({ timeout: wait(4_000) });
  await assertNoNaN(page, '#simple-table');

  const drillCell = page.locator('#simple-table tbody td[data-col]').first();
  await drillCell.click();
  await expect(page.locator('#drill-overlay')).toBeVisible({ timeout: wait(4_000) });
  expect(await page.locator('#drill-content').textContent()).not.toContain('NaN');
  await page.locator('#drill-close').click();
});

test('rebalance: no NaN in table cells at low DARA ($5,000)', { tag: '@SampleHoldings' }, async ({ page }) => {
  await loadSample(page);
  await page.locator('#dara').fill('5000');
  await page.locator('#run-btn').click();
  await expect(page.locator('#simple-table tbody tr').first()).toBeVisible({ timeout: wait(4_000) });
  await assertNoNaN(page, '#simple-table');
});

test('build: no NaN in table cells or drill popup', async ({ page }) => {
  await page.locator('.tab-btn[data-mode="build"]').click();
  const lastYearSel = page.locator('#last-year');
  const optionCount = await lastYearSel.locator('option').count();
  await lastYearSel.selectOption({ index: optionCount - 1 });
  await page.locator('#run-btn').click();
  await expect(page.locator('#build-output')).toHaveCSS('display', 'block', { timeout: wait(4_000) });
  await assertNoNaN(page, '#build-table');

  const drillCell = page.locator('#build-table tbody td[data-col]').first();
  await drillCell.click();
  await expect(page.locator('#drill-overlay')).toBeVisible({ timeout: wait(4_000) });
  expect(await page.locator('#drill-content').textContent()).not.toContain('NaN');
  await page.locator('#drill-close').click();
});

// ── 11. Per-year DARA (table-integrated) ────────────────────────────────────────
test('build: per-year DARA inputs render inline in the table once built', async ({ page }) => {
  await page.locator('.tab-btn[data-mode="build"]').click();
  const lastYearSel = page.locator('#last-year');
  const optionCount = await lastYearSel.locator('option').count();
  await lastYearSel.selectOption({ index: optionCount - 1 });

  // Build mode has no pre-build preview (unlike Rebalance's before-state) — the inline per-year
  // inputs only exist once a ladder has actually been built (DARA already '40000' by default).
  await page.locator('#run-btn').click();
  await expect(page.locator('#build-output')).toHaveCSS('display', 'block', { timeout: wait(4_000) });

  // Must have at least one row with a data-year input
  const yearInputs = page.locator('#build-table .fy-dara-input[data-year]');
  expect(await yearInputs.count()).toBeGreaterThan(0);
});

test('build: editing a per-year DARA input blanks the DARA field to "by year"', async ({ page }) => {
  await page.locator('.tab-btn[data-mode="build"]').click();
  const lastYearSel = page.locator('#last-year');
  const optionCount = await lastYearSel.locator('option').count();
  await lastYearSel.selectOption({ index: optionCount - 1 });

  await page.locator('#run-btn').click();
  // Scoped to #build-table — the Rebalance side's before-state preview (auto-loaded sample
  // holdings) also has matching .fy-dara-input elements earlier in DOM order, just hidden.
  await expect(page.locator('#build-table .fy-dara-input[data-year]').first()).toBeVisible({ timeout: wait(4_000) });

  // Change first year's target to something different from the default
  const firstYearInput = page.locator('#build-table .fy-dara-input[data-year]').first();
  await firstYearInput.fill('20000');   // fires input event → updateDaraInput()

  // A single top-level number would now be misleading — the box goes blank with a "by year" hint
  // rather than showing a stale/misleading number.
  await expect(page.locator('#dara')).toHaveValue('');
  await expect(page.locator('#dara')).toHaveAttribute('placeholder', 'by year');
});

// ── Select maturities determines the ladder's real range, not the stale First/Last Year fields ──
// Regression: picking only October maturities (which run out well before 2056) left the panel
// still using the untouched Last Year field's value. Clearing every column then picking one
// column's "All" reproduces "select just one maturity month" without depending on which exact
// years that column happens to cover in the fixture data.
async function _pickOnlyColumn(page, monthLabel) {
  for (const btn of await page.locator('.mp-col-none').all()) await btn.click();
  const col = await page.locator('.mp-col-hdr', { hasText: monthLabel }).locator('.mp-col-all').getAttribute('data-col');
  await page.locator(`.mp-col-all[data-col="${col}"]`).click();
}

test('build: Select maturities picks determine the ladder range, not the stale Last Year field', async ({ page }) => {
  test.setTimeout(wait(20_000));
  await page.locator('.tab-btn[data-mode="build"]').click();
  await page.locator('#last-year').selectOption({ value: '2056' });
  await page.locator('#build-maturity').selectOption({ value: 'select' });
  await expect(page.locator('#maturity-picker-overlay')).toBeVisible({ timeout: wait(2_000) });

  await _pickOnlyColumn(page, 'Oct');
  await page.locator('#maturity-picker-apply').click();
  await expect(page.locator('#build-output')).toHaveCSS('display', 'block', { timeout: wait(4_000) });

  const rangeText = await page.locator('#val-range').textContent();
  expect(rangeText, `Range should reflect the October-only picks, not the untouched 2056 field (got "${rangeText}")`).not.toContain('2056');

  // Last Year stays visible (not hidden) but disabled, and mirrors what the picks actually produced.
  await expect(page.locator('#last-year')).toBeDisabled();
  const lastYearShown = await page.locator('#last-year').inputValue();
  expect(lastYearShown).not.toBe('2056');
  expect(rangeText).toContain(lastYearShown);
});

// Regression: deselecting every maturity in the year the ladder started at, and picking the NEXT
// year instead, must move the ladder's real first year forward — it previously stayed pinned to
// the original (now fully-deselected) first year with a forced $0 there.
test('build: deselecting the first year entirely moves the ladder\'s real first year forward', async ({ page }) => {
  test.setTimeout(wait(20_000));
  await page.locator('.tab-btn[data-mode="build"]').click();
  await page.locator('#last-year').selectOption({ value: String(SY + 4) });
  await page.locator('#build-maturity').selectOption({ value: 'select' });
  await expect(page.locator('#maturity-picker-overlay')).toBeVisible({ timeout: wait(2_000) });

  for (const btn of await page.locator('.mp-col-none').all()) await btn.click();
  await page.locator(`input[type=checkbox][data-year="${SY + 1}"]`).first().check();
  await page.locator('#maturity-picker-apply').click();
  await expect(page.locator('#build-output')).toHaveCSS('display', 'block', { timeout: wait(4_000) });

  const rangeText = await page.locator('#val-range').textContent();
  expect(rangeText, `Range should start at ${SY + 1} (the earliest actual pick), not ${SY} (got "${rangeText}")`).toContain(String(SY + 1));
  expect(rangeText).not.toContain(String(SY));
  await expect(page.locator('#first-year')).toBeDisabled();
  await expect(page.locator('#first-year')).toHaveValue(String(SY + 1));
});

// A TIPS maturing within EXCLUDE_MATURING_WITHIN_MONTHS months of the Settlement Date (DD §5.1) is not offered by the picker in Build. The expected set is
// derived from today's quotes with the helper the app uses, not from a hard-coded year or CUSIP.
test('build: Select maturities does not offer a TIPS maturing within EXCLUDE_MATURING_WITHIN_MONTHS months', async ({ page }) => {
  test.setTimeout(wait(20_000));
  const tips = new Map();
  for (const f of parseCsvRows(await r2Text('Treasuries/MarketQuotes.csv'), false)) {
    if (f[0] === 'TIPS') tips.set(f[1], { cusip: f[1], maturity: localDate(f[2]) });
  }
  const settle = localDate(await computeSettleDateStr());
  const beyond = new Set(tipsMaturingAfterExclusion(tips, settle).map(b => b.cusip));
  const excluded = [...tips.values()].filter(b => b.maturity > settle && !beyond.has(b.cusip)).map(b => b.cusip);
  await page.locator('.tab-btn[data-mode="build"]').click();
  await page.locator('#last-year').selectOption({ value: String(SY + 4) });
  await page.locator('#build-maturity').selectOption({ value: 'select' });
  await expect(page.locator('#maturity-picker-overlay')).toBeVisible({ timeout: wait(2_000) });
  const offered = await page.locator('#maturity-picker-overlay input[type=checkbox][data-year]').evaluateAll(els => els.map(e => e.value));
  expect(offered.length).toBeGreaterThan(0);
  for (const cusip of excluded) expect(offered, 'a TIPS maturing within the excluded months is not offered').not.toContain(cusip);
  for (const cusip of offered) expect(beyond.has(cusip), 'every offered TIPS matures after the excluded months').toBe(true);
});

// Regression: switching the Maturity preference away from "Select maturities" used to wipe every
// pick, forcing the whole picker to be redone from scratch just to adjust the range via a named
// policy and come back. Picks must now survive that round trip.
test('build: Select maturities picks survive switching to a named policy and back', async ({ page }) => {
  test.setTimeout(wait(20_000));
  await page.locator('.tab-btn[data-mode="build"]').click();
  await page.locator('#last-year').selectOption({ value: String(SY + 4) });
  await page.locator('#build-maturity').selectOption({ value: 'select' });
  await expect(page.locator('#maturity-picker-overlay')).toBeVisible({ timeout: wait(2_000) });

  for (const btn of await page.locator('.mp-col-none').all()) await btn.click();
  await page.locator(`input[type=checkbox][data-year="${SY + 1}"]`).first().check();
  await page.locator('#maturity-picker-apply').click();
  await expect(page.locator('#build-output')).toHaveCSS('display', 'block', { timeout: wait(4_000) });

  await page.locator('#build-maturity').selectOption({ value: 'last' });
  await page.locator('#build-maturity').selectOption({ value: 'select' });
  await expect(page.locator('#maturity-picker-overlay')).toBeVisible({ timeout: wait(2_000) });
  await expect(page.locator(`input[type=checkbox][data-year="${SY + 1}"]`).first()).toBeChecked();
});

// Same rule applies in Rebalance — not just Build. Loads real holdings, then narrows via Select
// maturities to a single year; First/Last Year must go disabled-but-visible and mirror that year,
// same as Build.
test('rebalance: Select maturities picks determine the effective range there too', async ({ page }) => {
  test.setTimeout(wait(20_000));
  await loadSample(page);
  await expect(page.locator('.fy-dara-input[data-year]').first()).toBeVisible({ timeout: wait(4_000) });

  await page.locator('#build-maturity').selectOption({ value: 'select' });
  await expect(page.locator('#maturity-picker-overlay')).toBeVisible({ timeout: wait(2_000) });
  for (const btn of await page.locator('.mp-col-none').all()) await btn.click();
  await page.locator(`input[type=checkbox][data-year="${SY + 1}"]`).first().check();
  await page.locator('#maturity-picker-apply').click();
  await expect(page.locator('#maturity-picker-overlay')).toBeHidden();

  await expect(page.locator('#rebal-first-year')).toBeDisabled();
  await expect(page.locator('#rebal-last-year')).toBeDisabled();
  await expect(page.locator('#rebal-first-year')).toHaveValue(String(SY + 1));
  await expect(page.locator('#rebal-last-year')).toHaveValue(String(SY + 1));
});

// Rebalance with Pre-Ladder Interest: the Pre-Ladder Interest popup states the years before the first funded year, and the amount it applied to the year is the Pre-ladder credit the Amount popup shows (Available Cash is a separate line).
test('rebalance: the Pre-Ladder Interest popup agrees with the Pre-ladder credit of the Amount popup', async ({ page }) => {
  await page.locator('#pre-ladder-interest').check();
  // Two years before the first funded year: the year after the settlement year is a whole year of interest whatever the date, where the settlement year counts only the coupons still to arrive.
  await page.locator('#rebal-first-year').selectOption(String(SY + 2));
  await page.locator('#run-btn').click();
  await expect(page.locator('#simple-table')).toBeVisible({ timeout: wait(4_000) });
  await page.locator('#simple-table tr.fy-group-header[data-fy="' + (SY + 2) + '"]').locator('td[data-col="amtAfter"]').click();
  const creditRow = page.locator('#drill-content tr', { hasText: 'Pre-ladder credit' }).first();
  const credit = (await creditRow.locator('td').last().innerText()).trim();
  await page.locator('.drill-l3[data-l3="plcpool"]').first().click();
  const l3 = page.locator('#shared-popup');
  await expect(l3).toContainText('Total Pre-Ladder Interest');
  await expect(l3).not.toContainText('0 yr');
  const applied = (await l3.locator('tr', { hasText: 'Applied to this year' }).first().locator('td').last().innerText()).trim();
  expect(applied, `Applied to this year (${applied}) must equal the Pre-ladder credit (${credit})`).toBe(credit);
});

// Select maturities in Rebalance: a year inside the picked range with no pick has a DARA of 0, as in Build.
test('rebalance: Select maturities gives a year in the picked range with no pick a DARA of 0', async ({ page }) => {
  test.setTimeout(wait(20_000));
  await loadSample(page);
  await expect(page.locator('.fy-dara-input[data-year]').first()).toBeVisible({ timeout: wait(4_000) });
  await page.locator('#build-maturity').selectOption({ value: 'select' });
  await expect(page.locator('#maturity-picker-overlay')).toBeVisible({ timeout: wait(2_000) });
  for (const btn of await page.locator('.mp-col-none').all()) await btn.click();
  await page.locator(`input[type=checkbox][data-year="${SY + 1}"]`).first().check();
  await page.locator(`input[type=checkbox][data-year="${SY + 3}"]`).first().check();
  await page.locator('#maturity-picker-apply').click();
  await expect(page.locator('#maturity-picker-overlay')).toBeHidden();
  await page.locator('#run-btn').click();
  await expect(page.locator('#simple-table')).toBeVisible({ timeout: wait(4_000) });
  await expect(page.locator(`.fy-dara-input[data-year="${SY + 2}"]`)).toHaveValue('0');
  expect(Number(await page.locator(`.fy-dara-input[data-year="${SY + 1}"]`).inputValue())).toBeGreaterThan(0);
  expect(Number(await page.locator(`.fy-dara-input[data-year="${SY + 3}"]`).inputValue())).toBeGreaterThan(0);
});

// Rebuilding #simple-table on every Rebalance Ladder run wipes every fy-group-header's
// data-expanded attribute -- _captureExpandedState/_restoreOrDefaultGroupsExpanded carry the prior
// expand/collapse state across the rebuild so re-running after a Maturity preference/Allocation
// policy change doesn't collapse whatever the user had open.
test('rebalance: expanded/collapsed funded years survive re-running Rebalance Ladder', async ({ page }) => {
  await loadSample(page);
  await page.locator('#run-btn').click();
  await expect(page.locator('#simple-table tbody tr').first()).toBeVisible({ timeout: wait(4_000) });

  const headers = page.locator('#simple-table tbody tr.fy-group-header');
  const first = headers.first();
  const second = headers.nth(1);
  // Ordinary (non-bracket) groups start collapsed by default -- confirm before changing anything.
  await expect(first).toHaveAttribute('data-expanded', 'false');
  await expect(second).toHaveAttribute('data-expanded', 'false');

  await first.click(); // expand only the first group
  await expect(first).toHaveAttribute('data-expanded', 'true');

  await page.locator('#run-btn').click();
  await expect(page.locator('#simple-table tbody tr').first()).toBeVisible({ timeout: wait(4_000) });
  await expect(headers.first()).toHaveAttribute('data-expanded', 'true');
  await expect(headers.nth(1)).toHaveAttribute('data-expanded', 'false');
});

test('rebalance: per-year DARA inputs render inline after loading holdings and entering DARA', async ({ page }) => {
  await loadSample(page);
  // Typing into DARA fires 'input' → renderDaraByYearPanel → refreshes the before-state preview;
  // holdings already loaded above.
  await page.locator('#dara').fill('10000');
  await expect(page.locator('.fy-dara-input[data-year]').first()).toBeVisible({ timeout: wait(3_000) });

  const yearInputs = page.locator('.fy-dara-input[data-year]');
  expect(await yearInputs.count()).toBeGreaterThan(0);
});

test('rebalance: priority-order modal reorders chips with left/right buttons, not up/down', async ({ page }) => {
  await loadSample(page);
  await page.locator('#dara').fill('10000');
  await expect(page.locator('.fy-dara-input[data-year]').first()).toBeVisible({ timeout: wait(3_000) });

  // Allocation policy is locked to 'Maturity order' (and the dropdown disabled) whenever Maturity
  // preference is 'last'/'first' -- switch to 'all' to unlock it before opening the picker.
  await page.locator('#build-maturity').selectOption('all');
  await page.locator('#rebal-alloc-policy').selectOption('select');
  await expect(page.locator('#rank-picker-overlay')).toBeVisible();
  await expect(page.locator('.rp-chip .rp-left').first()).toBeVisible();
  await expect(page.locator('.rp-chip .rp-right').first()).toBeVisible();
  expect(await page.locator('.rp-up, .rp-down').count()).toBe(0);
});

// ── 12. Enter key triggers Run ────────────────────────────────────────────────
test('build: pressing Enter (no overlay open) triggers Build Ladder', async ({ page }) => {
  await page.locator('.tab-btn[data-mode="build"]').click();
  const lastYearSel = page.locator('#last-year');
  const optionCount = await lastYearSel.locator('option').count();
  await lastYearSel.selectOption({ index: optionCount - 1 });

  // Blur any focused element so no text field swallows the key
  await page.locator('.app-title').click();
  await page.keyboard.press('Enter');
  await expect(page.locator('#build-output')).toHaveCSS('display', 'block', { timeout: wait(4_000) });
});

test('rebalance: pressing Enter (no overlay open) triggers Rebalance Ladder', async ({ page }) => {
  await loadSample(page);
  await page.locator('.app-title').click();
  await page.keyboard.press('Enter');
  await expect(page.locator('#simple-table tbody tr').first()).toBeVisible({ timeout: wait(4_000) });
});

// ── 13. DARA populated from portfolio on file load ────────────────────────────
test('rebalance: DARA populated from portfolio ARA on file load', { tag: '@SampleHoldings' }, async ({ page }) => {
  await loadSample(page);

  // DARA is set from portfolio ARA at file load — shows numeric median or "by year"
  expect(await daraDisplay(page), 'DARA field empty after file load').not.toBe('');

  // Running must produce a table with no crash
  await page.locator('#run-btn').click();
  await expect(page.locator('#simple-table tbody tr').first()).toBeVisible({ timeout: wait(4_000) });
});

// ── 14. Export CSV button ──────────────────────────────────────────────────────
test('rebalance: export menu Ladder CSV/CUSIP-Qty options stay disabled until a run completes, DARA Plan does not', async ({ page }) => {
  await loadSample(page);
  await expect(page.locator('.fy-dara-input[data-year]').first()).toBeVisible({ timeout: wait(4_000) });
  await expect(page.locator('#export-opt-ladder-csv')).toBeDisabled();
  await expect(page.locator('#export-opt-cusip-qty')).toBeDisabled();
  await expect(page.locator('#export-menu-list .menu-dropdown-item[data-choice="dara-plan"]')).toBeEnabled();
});

test('rebalance: export button visible after run and triggers CSV download', async ({ page }) => {
  await loadSample(page);
  await page.locator('#run-btn').click();
  await expect(page.locator('#simple-table tbody tr').first()).toBeVisible({ timeout: wait(4_000) });

  await expect(page.locator('#export-opt-ladder-csv')).toBeEnabled();

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    chooseMenu(page, 'export-menu', 'ladder-csv'),
  ]);
  expect(download.suggestedFilename()).toMatch(/\.csv$/i);
});

test('build: export menu Ladder CSV option enabled after run', async ({ page }) => {
  await page.locator('.tab-btn[data-mode="build"]').click();
  const lastYearSel = page.locator('#last-year');
  const optionCount = await lastYearSel.locator('option').count();
  await lastYearSel.selectOption({ index: optionCount - 1 });

  await page.locator('#run-btn').click();
  await expect(page.locator('#build-output')).toHaveCSS('display', 'block', { timeout: wait(4_000) });
  await expect(page.locator('#export-opt-ladder-csv')).toBeEnabled();
});

// The Export's "Principal per TIPS" is the Inflation-Adjusted Principal Treasury pays: 1,000 times the Index Ratio
// truncated to six decimals and rounded to five (DD Inflation-Adjusted Principal), not times the unrounded
// Index Ratio. Independent derivation from the Ref CPI series (S3) and the dated date Ref CPI (S2).
for (const mode of ['build', 'rebalance']) {
  test(`${mode}: exported Principal per TIPS is 1,000 x the Index Ratio under Treasury's rule, for every row`, async ({ page }) => {
    if (mode === 'build') {
      await page.locator('.tab-btn[data-mode="build"]').click();
    } else {
      await loadSample(page);
    }
    await page.locator('#run-btn').click();
    await expect(page.locator(mode === 'build' ? '#build-output' : '#simple-table tbody tr').first()).toBeVisible({ timeout: wait(6_000) });
    await expect(page.locator('#export-opt-ladder-csv')).toBeEnabled();
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      chooseMenu(page, 'export-menu', 'ladder-csv'),
    ]);
    const rows = parseCsvRows(readFileSync(await download.path(), 'utf8'));
    const refCpiRows = parseRefCpiRows(await r2Text('TIPS/RefCPI.csv'));
    const datedByCusip = new Map(parseTipsRefRows(await r2Text('TIPS/TipsRef.csv')).map(r => [r.cusip, r.datedDateRefCpi]));
    const settleRefCpi = lookupRefCpi(refCpiRows, await computeSettleDateStr());
    expect(settleRefCpi, 'Ref CPI at the Settlement Date').not.toBeNull();

    let checked = 0, differsFromUnrounded = 0;
    for (const r of rows) {
      const dated = datedByCusip.get(r['CUSIP']);
      if (dated == null || r['Principal per TIPS'] === '' || r['Principal per TIPS'] == null) continue;
      const exported = parseFloat(r['Principal per TIPS']);
      const expected = 1000 * indexRatio(settleRefCpi, dated, TREASURY_ROUNDING);
      expect(exported, `${r['CUSIP']}: Principal per TIPS`).toBeCloseTo(expected, 6);
      if (Math.abs(1000 * indexRatio(settleRefCpi, dated, NO_ROUNDING) - expected) > 1e-6) differsFromUnrounded++;
      checked++;
    }
    expect(checked, 'rows checked').toBeGreaterThan(0);
    expect(differsFromUnrounded, 'rows where the unrounded ratio would give a different principal (the test can fail)').toBeGreaterThan(0);
  });
}

test('rebalance: no negative Qty After values at low DARA', { tag: '@SampleHoldings' }, async ({ page }) => {
  await loadSample(page);
  await page.locator('#dara').fill('5000');
  await page.locator('#run-btn').click();
  await expect(page.locator('#simple-table')).toBeVisible({ timeout: wait(4_000) });

  // Find the Qty After column index from the header row
  const headers = page.locator('#simple-table thead th');
  const headerCount = await headers.count();
  let qtyAfterIdx = -1;
  for (let i = 0; i < headerCount; i++) {
    const text = (await headers.nth(i).textContent() ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
    if ((text.includes('qty') || text.includes('quantity')) && text.includes('after')) { qtyAfterIdx = i; break; }
  }
  expect(qtyAfterIdx, 'Qty After column not found in table header').toBeGreaterThanOrEqual(0);

  const rows = page.locator('#simple-table tbody tr:not(.fy-group-header)');
  const rowCount = await rows.count();
  for (let i = 0; i < rowCount; i++) {
    const cellText = await rows.nth(i).locator('td').nth(qtyAfterIdx).textContent().catch(() => '');
    const val = parseFloat((cellText ?? '').replace(/[^0-9.-]/g, ''));
    if (!isNaN(val)) expect(val, `Row ${i} Qty After = ${val} is negative`).toBeGreaterThanOrEqual(0);
  }
});

// Helper: parse net cash from #net-cash-val text (strips $, commas, sign handling)
function parseNetCash(text) {
  if (!text) return NaN;
  const t = text.replace(/[$,]/g, '').trim();
  return parseFloat(t);
}

// ── 16. Net cash small and NON-NEGATIVE after rebalance with portfolio-derived DARA ────
test('rebalance: net cash is non-negative and small (self-financing scale)', { tag: '@SampleHoldings' }, async ({ page }) => {
  await loadSample(page);
  // The #holdings-file 'change' handler has one async gap (`await file.text()`); everything after
  // it — parsing, currentHoldingsArray, the rebal-first/last-year dropdowns, auto-inferred DARA —
  // is synchronous but doesn't land until that gap resolves. Clicking Run immediately can race
  // ahead of it and run against stale pre-upload state (e.g. the page-load sample-holdings
  // preload), producing a holdings/DARA mismatch that isn't self-financing. rebal-last-year is
  // cleared to '' right before the post-await population runs, so waiting for it to be non-empty
  // is a reliable "this upload's handler has finished" signal.
  await expect(page.locator('#rebal-last-year')).not.toHaveValue('', { timeout: wait(3_000) });

  // Default derived shape — run without any manual override. The Run-time shape-preserving
  // self-financing scale (3.0 §Funding the rebalance) must drive net cash to small, ≥ 0:
  // the funded rungs sell down proportionally to fund the duration-match bracket excess.
  await page.locator('#run-btn').click();
  await expect(page.locator('#simple-table tbody tr').first()).toBeVisible({ timeout: wait(4_000) });

  const raw = await page.locator('#net-cash-val').textContent();
  const netCash = parseNetCash(raw);
  expect(netCash, 'Net cash must be a number').not.toBeNaN();
  // Self-financing: net cash is a small POSITIVE number. -50 tolerance for integer-bond rounding.
  expect(netCash, `Net cash ${netCash} must be non-negative (rebalance must self-finance)`).toBeGreaterThanOrEqual(-50);
  expect(netCash, `Net cash ${netCash} is unreasonably large`).toBeLessThanOrEqual(3000);
});

// ── 16b. Gap-free portfolio with interior holes: no scale, no large trades ────
// Regression: a broker portfolio whose TIPS span 2027–2033 but hold NONE in 2029/2032
// (intentional interior holes — 2032 is a nominal note, dropped). There are no gap years
// (2037–39) or Future-30Y years in range, so the self-financing scale must NOT run: the
// derived Per-Year DARA already nets to ≈0. The old bug fed a held-years-only map to the scale, which
// sized the empty interior years to the scalar DARA (phantom BUYs) and then sold every rung
// ~30% to "fund" them — small net cash but huge trades. Assert the Qty Delta column is ~0.
// (3.0 §Funding the rebalance — the scale is gated on gap/Future-30Y years existing.)
test('rebalance: gap-free portfolio with interior holes makes no large trades', async ({ page }) => {
  await page.locator('#holdings-file').setInputFiles(await makeLadderFile(page, 'interior-holes.csv', { lastYear: SY + 7, dropYears: [SY + 3, SY + 6] }));
  await page.locator('#confirm-dara-btn').click();
  await page.locator('#run-btn').click();
  await expect(page.locator('#simple-table')).toBeVisible({ timeout: wait(4_000) });

  // Locate the Qty Delta column.
  const headers = page.locator('#simple-table thead th');
  const headerCount = await headers.count();
  let qtyDeltaIdx = -1;
  for (let i = 0; i < headerCount; i++) {
    const text = (await headers.nth(i).textContent() ?? '').replace(/\s+/g, ' ').trim().toLowerCase();
    if (text.includes('qty') && text.includes('delta')) { qtyDeltaIdx = i; break; }
  }
  expect(qtyDeltaIdx, 'Qty Delta column not found').toBeGreaterThanOrEqual(0);

  const rows = page.locator('#simple-table tbody tr:not(.fy-group-header)');
  const rowCount = await rows.count();
  let maxAbsDelta = 0;
  for (let i = 0; i < rowCount; i++) {
    const cellText = await rows.nth(i).locator('td').nth(qtyDeltaIdx).textContent().catch(() => '');
    const val = parseFloat((cellText ?? '').replace(/[^0-9.-]/g, ''));
    if (!isNaN(val)) maxAbsDelta = Math.max(maxAbsDelta, Math.abs(val));
  }
  // Honoring the derived by-year DARA is a no-op; allow ±3 bonds for integer rounding only.
  expect(maxAbsDelta, `Largest |Qty Delta| was ${maxAbsDelta} bonds — the gap-free derived Per-Year DARA must not trade`).toBeLessThanOrEqual(3);

  // Coupons already received this year are offered as Available Cash and applied toward the first rung, so
  // the no-op's net cash is that credit (one rung sells fewer bonds), not zero.
  const netCash = parseNetCash(await page.locator('#net-cash-val').textContent());
  const offered = Number(await page.locator('#available-cash').inputValue()) || 0;
  expect(Math.abs(netCash - offered), `Net cash ${netCash} should equal the Available Cash ${offered} credited, ±rounding`).toBeLessThanOrEqual(1500);
});

// ── 16c. Infer DARA over a selected range fills an empty interior year ────────
// Regression (pre-selection-model): the gap-free portfolio holds nothing in 2029 (an interior
// hole). Inferring a self-financing DARA over a range that spans 2029 must FILL 2029 to that value
// (target ≥ 1 bond) — an explicitly-raised empty year is the user's stated intent, not a hole
// (3.0 §Intentional empty rungs). Selects 2029 (empty) through 2031 (held) directly on the ladder
// table, then Infer DARA (3.0 §Per-Rung DARA Selection).
test('rebalance: Infer DARA over a selected range fills an empty interior year', async ({ page }) => {
  test.setTimeout(wait(20_000));
  await page.locator('#holdings-file').setInputFiles(await makeLadderFile(page, 'interior-holes.csv', { lastYear: SY + 7, dropYears: [SY + 3, SY + 6] }));
  await page.locator('#confirm-dara-btn').click();
  await expect(page.locator('.fy-dara-input[data-year]').first()).toBeVisible({ timeout: wait(4_000) });

  await page.locator(`#simple-table tr.fy-group-header[data-fy="${SY + 3}"]`).click({ delay: 650 });
  await page.locator(`#simple-table tr.fy-group-header[data-fy="${SY + 5}"]`).click({ modifiers: ['Shift'] });
  await expect(page.locator('#selection-toolbar')).toBeVisible();
  await page.locator('#selection-infer-btn').click();

  // Panel now shows a flat inferred DARA on 2029 (the empty year) — visible in the rung itself,
  // which is why Infer needs no separate Apply step and closes its own selection once done.
  const val2029 = await page.locator(`#simple-table .fy-dara-input[data-year="${SY + 3}"]`).inputValue();
  expect(parseFloat(val2029.replace(/[^0-9.-]/g, '')), `${SY + 3} shows the inferred DARA in the panel`).toBeGreaterThan(1000);
  await expect(page.locator('#selection-toolbar'), 'Infer DARA applies immediately and closes the selection, same as Set DARA').not.toBeVisible();

  await page.locator('#run-btn').click();
  await expect(page.locator('#simple-table')).toBeVisible({ timeout: wait(4_000) });

  // The per-funded-year total lives in the group-header row (e.g. "▶ 2029 … 0  64  +64 …").
  // Find the 2029 group row and assert it shows a positive Qty Delta — i.e. 2029 was BOUGHT to the
  // inferred DARA rather than left as an empty hole.
  const row2029 = page.locator(`#simple-table tr.fy-group-header[data-fy="${SY + 3}"]`).first();
  await expect(row2029).toBeVisible();
  const rowText = (await row2029.textContent() ?? '').replace(/\s+/g, ' ');
  expect(rowText, `${SY + 3} must FILL to the inferred DARA (got "${rowText.trim()}"), not stay an empty hole`).toMatch(/\+\s*[1-9]\d*/);
});

// A click-drag across rows (3.0 §Per-Rung DARA Selection §Selecting rungs) must show the row under
// the cursor as selected (yellow) WHILE the mouse is still over it, mid-drag, not only after the
// mouse leaves — a same-specificity `:hover` CSS rule used to win over `.selected` and mask the
// yellow until the cursor moved off the row (3.0 §Selecting rungs).
test('rebalance: click-drag selection highlights the row under the cursor immediately, before mouseup', async ({ page }) => {
  await loadSample(page);
  await expect(page.locator('.fy-dara-input[data-year]').first()).toBeVisible({ timeout: wait(4_000) });

  const rows = page.locator('#simple-table tr.fy-group-header');

  // Real dragging sweeps the cursor continuously through the rows as they're actually laid out on
  // screen (re-reading each row's position right before moving to it), not to stale precomputed
  // coordinates — the selection toolbar appearing mid-drag grows #top-row and shifts every row down,
  // so a naive one-shot jump to a coordinate captured before the drag started can under- or
  // over-shoot once that reflow happens.
  const startBox = await rows.nth(0).boundingBox();
  await page.mouse.move(startBox.x + 10, startBox.y + startBox.height / 2);
  await page.mouse.down();
  for (let i = 1; i <= 2; i++) {
    const box = await rows.nth(i).boundingBox();
    await page.mouse.move(box.x + 10, box.y + box.height / 2);
  }

  // Still holding the mouse over the last row (row index 2) — assert it's visibly yellow now, not
  // masked by the hover teal.
  const lastRow = rows.nth(2);
  await expect(lastRow).toHaveClass(/selected/);
  const bg = await lastRow.locator('td').first().evaluate(td => getComputedStyle(td).backgroundColor);
  expect(bg, 'row under the cursor mid-drag must already show the yellow selected background').toBe('rgb(255, 233, 168)');

  await page.mouse.up();
});

// A quick click and a selecting click are different gestures now (3.0 §Selecting rungs) — a quick
// click (press+release, no hold) only toggles expand/collapse and never highlights the row yellow;
// a press-and-hold past the ~600ms threshold only selects and never toggles.
test('rebalance: quick click toggles expand/collapse only, press-and-hold selects only', async ({ page }) => {
  await loadSample(page);
  await expect(page.locator('.fy-dara-input[data-year]').first()).toBeVisible({ timeout: wait(4_000) });

  const row = page.locator('#simple-table tr.fy-group-header').first();
  const expandedBefore = await row.getAttribute('data-expanded');

  await row.click();
  await expect(row, 'quick click toggles expand/collapse').not.toHaveAttribute('data-expanded', expandedBefore);
  await expect(row, 'quick click must not select the row').not.toHaveClass(/selected/);

  const expandedAfterClick = await row.getAttribute('data-expanded');
  await row.click({ delay: 650 });
  await expect(row, 'press-and-hold selects the row').toHaveClass(/selected/);
  await expect(row, 'press-and-hold must not toggle expand/collapse').toHaveAttribute('data-expanded', expandedAfterClick);
});

// The selection toolbar's display:none/flex flip grows #top-row and shifts the table below it down
// (3.0 §Selecting rungs). Revealing it the instant a hold fires, while the button is still down,
// pushes the just-selected row out from under a stationary cursor — the row above ends up under the
// cursor instead, reading as if the wrong row got selected even though it didn't. The reveal must
// stay deferred until mouseup.
test('rebalance: press-and-hold does not reveal the selection toolbar (and shift the table) before mouseup', async ({ page }) => {
  await loadSample(page);
  await expect(page.locator('.fy-dara-input[data-year]').first()).toBeVisible({ timeout: wait(4_000) });

  const row = page.locator('#simple-table tr.fy-group-header').first();
  const box = await row.boundingBox();
  await page.mouse.move(box.x + 10, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(700); // past the 600ms hold threshold, button still held down

  await expect(row, 'row selects while still held').toHaveClass(/selected/);
  await expect(page.locator('#selection-toolbar'), 'toolbar reveal stays deferred while the button is down').not.toBeVisible();

  await page.mouse.up();
  await expect(page.locator('#selection-toolbar'), 'toolbar appears once the gesture ends').toBeVisible();
});

// A completed cross-row drag never fires a native 'click' event at all (mousedown and mouseup land
// on different rows; browsers only fire click when both share a target), so `_dragSelecting` used to
// stay stuck `true` — a plain click's own mousedown reset it, but a Shift-click's mousedown returned
// early before reaching that reset, so the stale flag silently swallowed the Shift-click instead of
// extending the range (3.0 §Selecting rungs). Regression guard, also covers the anchor: the extension
// must run from the drag's START row, matching standard drag-then-Shift-click convention elsewhere.
test('rebalance: Shift-click after a click-and-drag extends the selection from the drag start', async ({ page }) => {
  await loadSample(page);
  await expect(page.locator('.fy-dara-input[data-year]').first()).toBeVisible({ timeout: wait(4_000) });

  const rows = page.locator('#simple-table tr.fy-group-header');
  const startBox = await rows.nth(0).boundingBox();
  await page.mouse.move(startBox.x + 10, startBox.y + startBox.height / 2);
  await page.mouse.down();
  for (let i = 1; i <= 2; i++) {
    const box = await rows.nth(i).boundingBox();
    await page.mouse.move(box.x + 10, box.y + box.height / 2);
  }
  await page.mouse.up();
  const dragYears = await page.locator('#simple-table tr.fy-group-header.selected').evaluateAll(els => els.map(e => e.dataset.fy));
  expect(dragYears.length, 'drag selects rows 0-2').toBe(3);

  const laterYear = await rows.nth(6).getAttribute('data-fy');
  await rows.nth(6).click({ modifiers: ['Shift'] });
  const afterYears = await page.locator('#simple-table tr.fy-group-header.selected').evaluateAll(els => els.map(e => e.dataset.fy));
  expect(afterYears.length, 'Shift-click after a drag must extend the range, not no-op').toBe(7);
  expect(afterYears[0], 'range still starts at the drag START row').toBe(dragYears[0]);
  expect(afterYears[afterYears.length - 1], 'range reaches the Shift-clicked row').toBe(laterYear);
});

// ── 18. DARA stays stable across multiple runs ────────────────────────────────
test('rebalance: Full method does not overwrite DARA when field is already filled', { tag: '@SampleHoldings' }, async ({ page }) => {
  await loadSample(page);
  await page.locator('#run-btn').click();
  await expect(page.locator('#simple-table tbody tr').first()).toBeVisible({ timeout: wait(4_000) });

  const daraAfterFirstRun = await daraDisplay(page);
  expect(daraAfterFirstRun).not.toBe('');

  // Re-run — DARA must not change (portfolio-derived DARA is stable, no re-inference)
  await page.locator('#run-btn').click();
  await expect(page.locator('#simple-table tbody tr').first()).toBeVisible({ timeout: wait(4_000) });

  const daraAfterReRun = await daraDisplay(page);
  expect(daraAfterReRun, 'DARA changed between runs').toBe(daraAfterFirstRun);
});

// ── 19. Clearing DARA uses panel default; net cash stays near zero ─────────────
// ── 20b. DARA stays stable when bracket mode changes ──────────────────────────
test('rebalance: auto-inferred DARA is re-inferred when bracket mode changes', { tag: '@SampleHoldings' }, async ({ page }) => {
  await loadSample(page);

  // First run — DARA from portfolio ARA
  await page.locator('#run-btn').click();
  await expect(page.locator('#simple-table tbody tr').first()).toBeVisible({ timeout: wait(4_000) });
  expect(await daraDisplay(page)).not.toBe('');

  // Change bracket mode — DARA comes from portfolio, not inference, so it stays stable
  const bracketMode = await page.locator('#bracket-mode').inputValue();
  await page.locator('#bracket-mode').selectOption(bracketMode === '3bracket' ? '2bracket' : '3bracket');

  await page.locator('#run-btn').click();
  await expect(page.locator('#simple-table tbody tr').first()).toBeVisible({ timeout: wait(4_000) });

  expect(await daraDisplay(page), 'DARA was unexpectedly cleared after bracket mode change').not.toBe('');
});

test('build variable DARA then rebalance: per-year panel round-trips exactly', async ({ page }) => {
  // Regression for variable-DARA ladders: build with first-year=20K, 2029=50K, export, load in
  // rebalance. Build's export embeds an explicit `#fundedYear,dara` block (added 2026-06-04,
  // index.html "Explicit per-year DARA round-trip"), and Rebalance honors that block directly on
  // import instead of inferring DARA from holdings (index.html ~1395: "no inference"). So this is
  // NOT the best-effort `inferScaledDARAFromPortfolio` proportional-scaling path (that only runs
  // for files with no DARA block — broker/legacy/tipsladder imports) — it's a literal read-back,
  // and the per-year values must reproduce exactly, not just preserve ordering.
  await page.locator('.tab-btn[data-mode="build"]').click();

  // Select last year 2029 and the default first year
  await page.locator('#last-year').selectOption(String(SY + 3));
  await page.locator('#dara').fill('40000');

  // Build once to materialize the table's inline per-year DARA inputs (Build mode has no
  // pre-build preview the way Rebalance does — nothing to value before a ladder exists). Scoped
  // to #build-table — the Rebalance side's auto-loaded sample holdings also has matching
  // .fy-dara-input elements earlier in DOM order, just hidden.
  await page.locator('#run-btn').click();
  await expect(page.locator('#build-table .fy-dara-input[data-year]').first()).toBeVisible({ timeout: wait(6_000) });

  // Set first available year to 20000 and last year (2029) to 50000 — Build-mode per-rung edits
  // auto-rebuild the already-built table on commit (blur), same live behavior as Rebalance.
  const firstInput = page.locator('#build-table .fy-dara-input[data-year]').first();
  const firstYear = await firstInput.getAttribute('data-year');
  await firstInput.fill('20000');
  await firstInput.blur();
  const lastYearInput = page.locator(`#build-table .fy-dara-input[data-year="${SY + 3}"]`);
  await lastYearInput.fill('50000');
  await lastYearInput.blur();
  await expect(page.locator('#build-table tbody tr').first()).toBeVisible({ timeout: wait(6_000) });

  // Export CUSIP/qty
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    chooseMenu(page, 'export-menu', 'cusip-qty'),
  ]);
  const exportPath = await download.path();
  expect(exportPath, 'export file should exist').toBeTruthy();

  // Switch to Rebalance and load the exported file. Tab-switch synchronously restores the
  // Rebalance panel's STASHED state from the page-load sample-preload (index.html ~709,
  // `_daraByYearStore = _daraByYearStoreRebal`) — so the inline per-year inputs already show stale
  // sample-derived values the instant the tab click happens, before the just-uploaded file's async
  // parse (single `await file.text()` in the #holdings-file 'change' handler) has resolved and
  // overwritten it. A one-shot inputValue() read here can race ahead of that overwrite and observe
  // the stale snapshot instead — use auto-retrying toHaveValue() assertions, which poll until the
  // real value lands (or the timeout expires), rather than a point-in-time read.
  await page.locator('.tab-btn[data-mode="rebalance"]').click();
  await page.locator('#holdings-file').setInputFiles(exportPath);
  await expect(page.locator('#simple-table .fy-dara-input[data-year]').first()).toBeVisible({ timeout: wait(4_000) });

  // Explicit-block honor path: values must reproduce the exact typed inputs, not just an ordering.
  // Scoped to #simple-table — #build-table still holds the just-built ladder from above, and a
  // year like 2029 exists (with a coincidentally matching value) in both tables at this point.
  await expect(page.locator(`#simple-table .fy-dara-input[data-year="${firstYear}"]`),
    'first-year DARA should round-trip to exactly 20000').toHaveValue('20000', { timeout: wait(3_000) });
  await expect(page.locator(`#simple-table .fy-dara-input[data-year="${SY + 3}"]`),
    `${SY + 3} DARA should round-trip to exactly 50000`).toHaveValue('50000', { timeout: wait(3_000) });

  // Run rebalance — reconstructing the same targets reproduces the same ladder, so net cash is
  // near zero (not a proportional-scaling self-financing search; see comment above).
  await page.locator('#run-btn').click();
  await expect(page.locator('#simple-table tbody tr').first()).toBeVisible({ timeout: wait(6_000) });
  const raw = await page.locator('#net-cash-val').textContent();
  const netCash = parseFloat(raw.replace(/[^0-9.-]/g, ''));
  expect(netCash, 'net cash must be non-negative').toBeGreaterThanOrEqual(0);
  expect(netCash, 'net cash must be small (within $2,000)').toBeLessThan(2000);
});

// ── Full UI round-trip: build → export → import → rebalance (Future-30Y cover excess) ──
// Regression for the bug where importing a built ladder reaching into the Future 30Y years defaulted
// the rebalance last-year to the longest issued maturity year, so the Cover Excess was sold to DARA.
// The last-year must be recovered from the Cover Excess so the round-trip is flat.
test('round-trip: build to the last Future 30Y year → export CUSIP/Qty → import → last-year recovered, ~0 net cash', async ({ page }) => {
  test.setTimeout(wait(20_000));

  // 1. Build to the ladder's last year at most (the last Last Year option, DD §5.1) @ DARA 40k
  await page.locator('.tab-btn[data-mode="build"]').click();
  const lastYearSel = page.locator('#last-year');
  const lastOption = lastYearSel.locator('option').last();
  const lastYear = await lastOption.getAttribute('value');
  await expect(lastOption, 'the last Last Year option is a Future 30Y year').toContainText('Future 30Y');
  await lastYearSel.selectOption({ value: lastYear });
  await page.locator('#dara').fill('40000');
  await page.locator('#run-btn').click();
  await expect(page.locator('#build-output')).toHaveCSS('display', 'block', { timeout: wait(4_000) });

  // 2. Export CUSIP/Qty (captures the Format-5 file the app produces)
  const downloadPromise = page.waitForEvent('download');
  await chooseMenu(page, 'export-menu', 'cusip-qty');
  const download = await downloadPromise;
  const csvPath = test.info().outputPath('roundtrip.csv');
  await download.saveAs(csvPath);

  // 3. Switch to rebalance and import that exact file
  await page.locator('.tab-btn[data-mode="rebalance"]').click();
  await page.locator('#holdings-file').setInputFiles(csvPath);

  // 4. The crux: last-year must default to the built last year (recovered from the Cover Excess),
  //    NOT the longest issued maturity year — else the covers are sold and the round-trip is full of trades.
  await expect(page.locator('#rebal-last-year')).toHaveValue(lastYear, { timeout: wait(4_000) });

  // 5. Rebalance at the same DARA → near-zero net cash (build↔rebalance are internally consistent).
  await page.locator('#dara').fill('40000');
  await page.locator('#run-btn').click();
  await expect(page.locator('#simple-table tbody tr').first()).toBeVisible({ timeout: wait(6_000) });
  const netCash = parseFloat((await page.locator('#net-cash-val').textContent()).replace(/[^0-9.-]/g, ''));
  expect(Math.abs(netCash), 'round-trip net cash must be ~0').toBeLessThan(2000);
});

// A Rebalance of a ladder with no retained lower bracket has one lower bracket year: its group header names it the
// Lower bracket year, not a Retained lower bracket year.
test('rebalance of a built ladder: the lower bracket year is not called a Retained lower bracket year', async ({ page }) => {
  test.setTimeout(wait(30_000));
  await page.locator('.tab-btn[data-mode="build"]').click();
  const lastYearSel = page.locator('#last-year');
  await lastYearSel.selectOption({ index: (await lastYearSel.locator('option').count()) - 1 });
  await page.locator('#dara').fill('40000');
  await page.locator('#run-btn').click();
  await expect(page.locator('#build-output')).toHaveCSS('display', 'block', { timeout: wait(4_000) });
  const downloadPromise = page.waitForEvent('download');
  await chooseMenu(page, 'export-menu', 'cusip-qty');
  const download = await downloadPromise;
  const csvPath = test.info().outputPath('lower-bracket-label.csv');
  await download.saveAs(csvPath);

  await page.locator('.tab-btn[data-mode="rebalance"]').click();
  await page.locator('#holdings-file').setInputFiles(csvPath);
  await page.locator('#dara').fill('40000');
  await page.locator('#run-btn').click();
  await expect(page.locator('#simple-table tbody tr').first()).toBeVisible({ timeout: wait(6_000) });

  const roles = await page.locator('#simple-table .bracket-tip-target').evaluateAll(els =>
    els.map(e => decodeURIComponent(e.getAttribute('data-tip-html')).replace(/<[^>]*>/g, ' ').trim().split(':')[0]));
  expect(roles, 'no Retained lower bracket year without a retained lower bracket').not.toContain('Retained lower bracket year');
  expect(roles).toContain('Lower bracket year');
  expect(roles).toContain('Upper bracket year');
});

// ── The gap year amounts in a funded year's Amount (2.0 §Gap Year Simulated Outstanding TIPS §Interest credited to a funded year) ──
// A funded year before the first gap year is credited with the interest of the Simulated Outstanding Future 10Y TIPS, the
// interest of the Excess TIPS and the Net Cash of the issue dates in its year, each its own line in the Amount popup; the lines
// the popup shows add up to the Amount it shows.
test('build: a funded year before the first gap year shows the gap year amounts in its Amount popup, and the lines add up to the Amount', async ({ page }) => {
  test.setTimeout(wait(30_000));
  await page.locator('.tab-btn[data-mode="build"]').click();
  const gap = await gapYears(page);
  await page.locator('#first-year').selectOption({ label: String(SY) });
  await page.locator('#last-year').selectOption({ value: String(gap[gap.length - 1] + 1) });
  await page.locator('#dara').fill('40000');
  await page.locator('#run-btn').click();
  await expect(page.locator('#build-output')).toHaveCSS('display', 'block', { timeout: wait(4_000) });
  const expandAllBtn = page.locator('#expand-collapse-all-btn');
  if ((await expandAllBtn.textContent())?.trim() === 'Expand All') await expandAllBtn.click();
  const signed = (s) => (s.trim().startsWith('−') ? -1 : 1) * Number(s.replace(/[^0-9.]/g, ''));
  const components = /^(Principal|Last coupon|Last 2 coupons|Later maturity interest|Remaining later maturity|Same-maturity excess|Pre-ladder credit|Simulated Outstanding Future 10Y TIPS interest|Excess TIPS interest|Simulated Outstanding Future 30Y TIPS interest|Net Cash|Available cash)/;
  for (const year of [SY + 1, SY + 2, gap[0] - 1]) {
    const cell = page.locator(`#build-table tr.fy-group-header[data-fy="${year}"] td.drillable[data-col="amount"]`);
    await expect(cell, `${year} carries a drillable Amount`).toBeVisible();
    await cell.click();
    await expect(page.locator('#drill-overlay')).toBeVisible({ timeout: wait(4_000) });
    const rows = await page.locator('#drill-content tr').evaluateAll(trs => trs.map(tr => { const td = tr.querySelectorAll('td'); return { label: td[0]?.innerText.trim() ?? '', value: td[td.length - 1]?.innerText.trim() ?? '' }; }));
    const labels = rows.map(r => r.label);
    expect(labels, `${year}: the interest of the Simulated Outstanding Future 10Y TIPS is credited`).toContain('Simulated Outstanding Future 10Y TIPS interest');
    // The last conversion falls in January of the last gap year less 10, after which the Excess TIPS is 0.
    const lastConversionYear = gap[gap.length - 1] - 10;
    if (year <= lastConversionYear) expect(labels, `${year}: the interest of the Excess TIPS is credited`).toContain('Excess TIPS interest');
    else expect(labels, `${year}: no Excess TIPS is left to pay interest`).not.toContain('Excess TIPS interest');
    expect(labels.some(l => /^Same-maturity excess/.test(l)), `${year}: the Excess TIPS pays no Same-Maturity Excess Interest`).toBe(false);
    const amount = signed(rows.find(r => r.label === 'Funded Year Amount').value);
    const sum = rows.filter(r => components.test(r.label)).reduce((s, r) => s + signed(r.value), 0);
    expect(Math.abs(sum - amount), `${year}: the lines add up to the Amount (${sum} vs ${amount})`).toBeLessThanOrEqual(3);
    expect(Math.abs(amount - 40000), `${year}: the Amount lands within a TIPS of the DARA`).toBeLessThan(1200);
    await page.locator('#drill-close').click();
  }
});

// ── Amount of a gap year and a Future 30Y year (2.0 §Amount of a Gap Year and a Future 30Y Year) ──
// The group header row of each gap year and Future 30Y year carries the Amount, drillable; the excess
// sub-rows carry none (4.5.1 §Sub-Row Logic).
test('build: gap year and Future 30Y year rows show a drillable Amount; excess rows show none', async ({ page }) => {
  test.setTimeout(wait(20_000));
  await page.locator('.tab-btn[data-mode="build"]').click();
  const gap = await gapYears(page);
  await page.locator('#first-year').selectOption({ label: String(gap[0] - 1) });
  const lastYearSel = page.locator('#last-year');
  const lastYear = await lastYearSel.locator('option').last().getAttribute('value');
  await lastYearSel.selectOption({ value: lastYear });
  await page.locator('#dara').fill('40000');
  await page.locator('#run-btn').click();
  await expect(page.locator('#build-output')).toHaveCSS('display', 'block', { timeout: wait(4_000) });
  const expandAllBtn = page.locator('#expand-collapse-all-btn');
  if ((await expandAllBtn.textContent())?.trim() === 'Expand All') await expandAllBtn.click();

  for (const y of [gap[0], Number(lastYear)]) {
    const cell = page.locator(`#build-table tr.fy-group-header[data-fy="${y}"] td.drillable[data-col="yearAmount"]`);
    await expect(cell, `${y} carries an Amount`).toBeVisible();
    const amount = parseFloat(((await cell.textContent()) ?? '').replace(/[^0-9.-]/g, ''));
    expect(Math.abs(amount - 40000), `${y} Amount (${amount}) lands near its DARA`).toBeLessThan(1100);
    await cell.click();
    await expect(page.locator('#drill-overlay')).toBeVisible({ timeout: wait(4_000) });
    await expect(page.locator('#drill-content')).toContainText(y === gap[0] ? 'Simulated Outstanding Future 10Y TIPS' : 'Simulated Outstanding Future 30Y TIPS');
    if (y === gap[0]) await expect(page.locator('#drill-content'), 'the Amount of a gap year reads its Simulated Outstanding Future 10Y TIPS, not a Synthetic TIPS').not.toContainText('Synthetic');
    await expect(page.locator('#drill-content')).toContainText('DARA');
    // The Quantity line points to the duration match popup and names no pass (4.5.2 §Popup Routing).
    const popupName = y === gap[0] ? 'duration' : 'future30yDuration';
    const popupTitle = y === gap[0] ? 'Gap Dur' : 'Future 30Y Dur';
    const qtyLine = page.locator('#drill-content tr', { hasText: 'Quantity' }).first();
    await expect(qtyLine).toContainText('From duration match calculations: see ' + popupTitle);
    await expect(qtyLine.locator(`a.info-link[data-popup="${popupName}"]`)).toHaveText(popupTitle);
    const drillText = (await page.locator('#drill-content').textContent()) ?? '';
    expect(drillText, `${y} Amount popup names no pass`).not.toMatch(/Pass [12]/);
    await qtyLine.locator('a.info-link').click();
    await expect(page.locator('#shared-popup'), `the ${popupTitle} link opens its popup`).toBeVisible();
    await page.keyboard.press('Escape');                                    // closes the popup and the drill overlay
    await expect(page.locator('#drill-overlay')).not.toBeVisible();
  }

  // Excess sub-rows: the Amount column is blank.
  const headers = await page.locator('#build-table thead th').evaluateAll(ths => ths.map(th => th.dataset.col));
  const amountIdx = headers.indexOf('amount');
  const subRows = page.locator('#build-table tr.excess-subrow');
  expect(await subRows.count(), 'the ladder has excess sub-rows').toBeGreaterThan(0);
  for (const r of await subRows.all()) {
    expect(((await r.locator('td').nth(amountIdx).textContent()) ?? '').trim()).toBe('');
  }
});

// ── Expand glyph only where there is something to expand (4.5.1 §Funded Year Group Header Row) ──
// A gap year and a Future 30Y year hold no TIPS rows, so their group header rows show no ▼/▶; a year
// with TIPS rows keeps it.
test('build: gap year and Future 30Y year rows show no expand glyph; years with TIPS rows keep it', async ({ page }) => {
  test.setTimeout(wait(20_000));
  await page.locator('.tab-btn[data-mode="build"]').click();
  const gap = await gapYears(page);
  await page.locator('#first-year').selectOption({ label: String(gap[0] - 1) });
  const lastYearSel = page.locator('#last-year');
  const lastYear = await lastYearSel.locator('option').last().getAttribute('value');
  await lastYearSel.selectOption({ value: lastYear });
  await page.locator('#dara').fill('40000');
  await page.locator('#run-btn').click();
  await expect(page.locator('#build-output')).toHaveCSS('display', 'block', { timeout: wait(4_000) });

  const glyph = (y) => page.locator(`#build-table tr.fy-group-header[data-fy="${y}"] td`).first()
    .evaluate(td => { const s = getComputedStyle(td, '::before'); return { content: s.content, visibility: s.visibility }; });
  for (const y of [gap[0], Number(lastYear)]) {
    const g = await glyph(y);
    expect(g.visibility, `${y} has no TIPS rows, so no expand glyph`).toBe('hidden');
  }
  const withRows = gap[0] - 1;
  expect(await page.locator(`#build-table tr.fy-child[data-fy="${withRows}"]`).count(), `${withRows} has TIPS rows`).toBeGreaterThan(0);
  const g = await glyph(withRows);
  expect(g.visibility, `${withRows} has TIPS rows, so it keeps the expand glyph`).toBe('visible');
  expect(g.content, `${withRows} shows ▼ while expanded`).toContain('▼');
});

// ── Net Cash in a funded year's Amount (2.0 §Interest credited to a funded year) ──
// A funded year before the first Future 30Y year whose calendar year holds an issue date is credited
// with that date's Net Cash, shown as its own line in the Amount popup.
test('build: a funded year with an issue date shows a Net Cash line in its Amount popup', async ({ page }) => {
  test.setTimeout(wait(20_000));
  await page.locator('.tab-btn[data-mode="build"]').click();
  await page.locator('#first-year').selectOption({ label: String(SY) });
  const lastYearSel = page.locator('#last-year');
  const lastYear = await lastYearSel.locator('option').last().getAttribute('value');
  await lastYearSel.selectOption({ value: lastYear });
  await page.locator('#dara').fill('100000');
  await page.locator('#run-btn').click();
  await expect(page.locator('#build-output')).toHaveCSS('display', 'block', { timeout: wait(4_000) });
  const expandAllBtn = page.locator('#expand-collapse-all-btn');
  if ((await expandAllBtn.textContent())?.trim() === 'Expand All') await expandAllBtn.click();

  // The issue dates fall in consecutive years from the first February after settlement (2.0 §Issue
  // dates), so with more than one Future 30Y year the year after the settlement year holds one.
  const year = SY + 1;
  const cell = page.locator(`#build-table tr.fy-group-header[data-fy="${year}"] td.drillable[data-col="amount"]`);
  await expect(cell, `${year} carries a drillable Amount`).toBeVisible();
  await cell.click();
  await expect(page.locator('#drill-overlay')).toBeVisible({ timeout: wait(4_000) });
  await expect(page.locator('#drill-content')).toContainText('Net Cash');
  // The year holds a January issue date (a gap year) and a February one (a Future 30Y year): one Net Cash line names both.
  await expect(page.locator('#drill-content')).toContainText('cash from selling Excess TIPS in this year, beyond the cost of the Simulated Outstanding Future 10Y TIPS and Simulated Outstanding Future 30Y TIPS bought');
  await page.locator('#drill-close').click();
});

// ── Per-rung DARA selection: select a range on the ladder table, then Set DARA / Infer DARA ──
// (3.0 §Per-Rung DARA Selection, replacing the old split-year/segment system.) Build a 2026–2055
// ladder, import it, then select ranges directly on the table and drive the selection toolbar.

// Build 2026–2055 @ 40k, export CUSIP/Qty, import into rebalance. Returns nothing; leaves the
// Rebalance table showing the imported ladder.
async function _selRebalSetup(page, name) {
  await page.locator('.tab-btn[data-mode="build"]').click();
  await page.locator('#last-year').selectOption({ value: '2055' });
  await page.locator('#dara').fill('40000');
  await page.locator('#run-btn').click();
  await expect(page.locator('#build-output')).toHaveCSS('display', 'block', { timeout: wait(4_000) });
  const dl = page.waitForEvent('download');
  await chooseMenu(page, 'export-menu', 'cusip-qty');
  const csvPath = test.info().outputPath(name);
  await (await dl).saveAs(csvPath);

  await page.locator('.tab-btn[data-mode="rebalance"]').click();
  await page.locator('#holdings-file').setInputFiles(csvPath);
  await expect(page.locator('.fy-dara-input[data-year]').first()).toBeVisible({ timeout: wait(4_000) });
}

// Press-and-hold the fromYear row (past the 600ms select threshold, 3.0 §Selecting rungs — a quick
// click only toggles expand/collapse now, it no longer selects) to anchor it, then Shift-click the
// toYear row to select the whole range between them.
async function _selectRange(page, tableSel, fromYear, toYear) {
  await page.locator(`${tableSel} tr.fy-group-header[data-fy="${fromYear}"]`).click({ delay: 650 });
  await page.locator(`${tableSel} tr.fy-group-header[data-fy="${toYear}"]`).click({ modifiers: ['Shift'] });
}

// Scoped to #simple-table — #build-table still holds the ladder _selRebalSetup built to produce the
// import file, and its leftover .fy-dara-input elements would otherwise pollute these lists.
const _lmpVals  = (page) => page.locator('#simple-table .fy-dara-input[data-year]').evaluateAll(els => els.filter(e => +e.dataset.year <= 2047).map(e => e.value));
const _specVals = (page) => page.locator('#simple-table .fy-dara-input[data-year]').evaluateAll(els => els.filter(e => +e.dataset.year >  2047).map(e => e.value));

test('Set/Infer DARA touch only the selected rungs, never any other rung', async ({ page }) => {
  test.setTimeout(wait(20_000));
  await _selRebalSetup(page, 'seltest.csv');

  const specBefore = await _specVals(page);

  // 1. Infer the bottom range alone (2026-2047) → it flattens to one value; the top range, which was
  //    never selected, is untouched.
  await _selectRange(page, '#simple-table', SY, 2047);
  await page.locator('#selection-infer-btn').click();
  const lmp1 = await _lmpVals(page);
  expect(new Set(lmp1).size, 'all rungs in the selection share one flat DARA').toBe(1);
  expect(await _specVals(page), 'inferring the bottom range leaves the top exactly as-is').toEqual(specBefore);

  // 2. Infer the top range (2048-2055) → it flattens to its own value; the bottom range, set in step
  //    1 and not reselected here, stays exactly as step 1 left it (no downstream restamping).
  await _selectRange(page, '#simple-table', 2048, 2055);
  await page.locator('#selection-infer-btn').click();
  const spec1 = await _specVals(page);
  expect(new Set(spec1).size, 'all top-range rungs share one flat DARA').toBe(1);
  expect(await _lmpVals(page), 'inferring the top range leaves the bottom exactly as step 1 left it').toEqual(lmp1);

  // 3. A typed Set DARA stamp behaves the same way — it only ever touches the rungs selected right
  //    now. (55000 is an arbitrary, not necessarily self-financing, number.)
  await _selectRange(page, '#simple-table', 2048, 2055);
  await page.locator('#selection-dara-input').fill('55000');
  await page.locator('#selection-set-btn').click();
  await expect(page.locator('#simple-table .fy-dara-input[data-year="2050"]')).toHaveValue('55000');
  expect(await _lmpVals(page), 'the bottom range is untouched by a Set DARA stamp on the top range').toEqual(lmp1);
  // Set DARA has nothing left to show once applied — the selection (and its toolbar) closes.
  await expect(page.locator('#selection-toolbar'), 'Set DARA clears the selection on Apply').not.toBeVisible();

  await page.locator('#run-btn').click();
  await expect(page.locator('#simple-table tbody tr').first()).toBeVisible({ timeout: wait(6_000) });
});

test('a hand-typed rung survives an Infer over a selection that includes it', async ({ page }) => {
  test.setTimeout(wait(20_000));
  await _selRebalSetup(page, 'selpin.csv');

  // Hand-type one specific bottom-range year — this is the user's stated intent for that rung.
  const pinnedRung = page.locator(`#simple-table .fy-dara-input[data-year="${SY + 4}"]`);
  await pinnedRung.fill('12345');
  await pinnedRung.blur();
  await expect(pinnedRung).toHaveValue('12345');

  const specBefore = await _specVals(page);

  // Infer the bottom range, which includes the pinned 2030 rung — it must survive untouched even
  // though the rest of the bottom range (its own selection) gets restamped around it. The top range,
  // never selected, is untouched.
  await _selectRange(page, '#simple-table', SY, 2047);
  await page.locator('#selection-infer-btn').click();
  await expect(pinnedRung, 'hand-typed rung is not overwritten by its own selection\'s Infer').toHaveValue('12345');
  const lmpAfter = await _lmpVals(page);
  expect(new Set(lmpAfter.filter(v => v !== '12345')).size, 'the rest of the bottom range still flattens to one value').toBe(1);
  expect(await _specVals(page), 'the top range, never selected, is untouched').toEqual(specBefore);
});

test('inferring every segment of the ladder drives whole-portfolio net cash toward zero', async ({ page }) => {
  test.setTimeout(wait(20_000));
  await _selRebalSetup(page, 'selorder.csv');

  // A single scoped Infer only guarantees ITS OWN segment nets to ~0 — inferring the top range alone
  // says nothing about the untouched bottom range. Only inferring every segment (their scopes union
  // to the whole ladder) drives whole-portfolio net cash toward zero.
  await _selectRange(page, '#simple-table', 2048, 2055);
  await page.locator('#selection-infer-btn').click();
  await _selectRange(page, '#simple-table', SY, 2047);
  await page.locator('#selection-infer-btn').click();
  await page.locator('#run-btn').click();
  await expect(page.locator('#simple-table tbody tr').first()).toBeVisible({ timeout: wait(6_000) });
  const nc = parseNetCash(await page.locator('#net-cash-val').textContent());
  expect(Math.abs(nc), `net cash ≈ 0 after inferring every segment (got ${nc})`).toBeLessThan(3000);
});

// ── Standalone DARA-plan file (portable export/import) ────────────────────────
// Export writes a #fundedYear,dara file with no CUSIP rows; re-importing it onto a freshly
// (re-)loaded holdings file overlays the saved per-year values exactly.
test('per-year DARA: standalone plan file exports and re-imports per-year values', async ({ page }) => {
  test.setTimeout(wait(20_000));
  await loadSample(page);
  await expect(page.locator('.fy-dara-input[data-year]').first()).toBeVisible({ timeout: wait(4_000) });

  const rungYear = await page.locator('.fy-dara-input[data-year]').first().getAttribute('data-year');
  const rung = page.locator(`.fy-dara-input[data-year="${rungYear}"]`);
  await rung.fill('33000');
  await rung.blur();
  await expect(rung, 'rung reflects the typed value before export').toHaveValue('33000');

  const downloadPromise = page.waitForEvent('download');
  await chooseMenu(page, 'export-menu', 'dara-plan');
  const download = await downloadPromise;
  const planPath = test.info().outputPath('dara-plan.csv');
  await download.saveAs(planPath);

  // Fresh re-upload wipes the edit back to the plain derived Per-Year DARA. (Clear the input's value first —
  // same-file re-selection otherwise doesn't reliably re-fire 'change', mirroring the production
  // Browse-button handler's own workaround for this browser quirk.)
  await page.evaluate(() => { document.getElementById('holdings-file').value = ''; });
  await loadSample(page);
  await expect(page.locator('.fy-dara-input[data-year]').first()).toBeVisible({ timeout: wait(4_000) });
  expect(await rung.inputValue(), 'fresh reload is the plain derived Per-Year DARA again').not.toBe('33000');

  await chooseMenu(page, 'import-menu', 'dara-plan');
  await page.locator('#dara-plan-import-file').setInputFiles(planPath);
  await expect(rung).toHaveValue('33000');
});

// A holdings file with no #fundedYear,dara block carries no DARA Plan, so its Per-Year DARA is
// calculated from the holdings. The status strip says so, and offers no Ref CPI date for it
// (3.0 §Per-Year DARA from Portfolio, §DARA Reference Date).
test('a holdings file with no DARA block says its Per-Year DARA is derived from its holdings', async ({ page }) => {
  test.setTimeout(wait(20_000));
  await page.locator('#holdings-file').setInputFiles(HOLDINGS_PATH);
  await expect(page.locator('#status')).toContainText(
    'This file contains no DARA Plan, so the Per-Year DARA is derived from its holdings at the settlement Ref CPI date.');
  await expect(page.locator('#dara-set-basis')).toHaveCount(0);
});

// A DARA plan that records no Ref CPI date of its own (every export written before the date was
// recorded, and any hand-written plan). The app cannot know the date and does not guess: the values
// are used as written, and the status strip offers to supply one. Supplying an earlier date scales
// the values from it to the settlement date (3.0 §DARA Reference Date).
// The sample holdings are a broker-style file with no Ref CPI date, and the app cannot tell how long
// such a ladder has been held, so it enters nothing: Available Cash starts at 0, and the holder counts
// the payments in the popup the field opens or states an amount.
//
// The window is chosen from the coupon payment dates this portfolio was actually paid on, exclusive
// of the date named. Cash arrives only on those dates, so a free calendar offered a year of days of
// which at most six differed, and could not say whether the date picked was itself counted.
// Choose every settlement-year payment in the Available Cash popup, which asks for the app's figure.
async function chooseEveryPayment(page) {
  await page.locator('#available-cash').click();
  await page.locator('#available-cash-popover input[value=""]').check();
  await page.locator('#available-cash-apply').click();
}

test("the received-cash window is chosen from this portfolio's own payment dates, exclusive of the one named", async ({ page }) => {
  test.setTimeout(wait(20_000));
  const cash = page.locator('#available-cash');
  const pop = page.locator('#available-cash-popover');
  await expect(page.locator('#simple-table tbody tr').first()).toBeVisible({ timeout: wait(4_000) });

  // Auto-loaded sample holdings: broker-style, no #params line, so no date of its own and no figure.
  await expect(cash).toHaveValue('');
  await expect(page.locator('#available-cash-auto')).toBeHidden();
  await expect(page.locator('#cash-set-since')).toHaveCount(0);

  // The choices live in a popup the Available Cash field itself opens, alongside a plain amount.
  await cash.click();
  await expect(pop).toBeVisible();
  await expect(pop).toContainText('may have generated');

  const opts = await pop.locator('input[name="available-cash-choice"]').evaluateAll(
    els => els.map(e => ({ value: e.value, label: e.closest('label').textContent }))
  );
  expect(opts.length, 'every settlement-year payment, each later starting point, and an amount').toBeGreaterThan(2);
  expect(opts[0].value, 'every settlement-year payment is the first choice').toBe('');
  expect(opts[0].label).toContain('Every settlement-year payment');
  expect(opts[opts.length - 1].value, 'a stated amount is the last').toBe('manual');
  const settleYear = new Date().getFullYear();
  for (const o of opts.slice(1, -1)) {
    expect(o.label, 'every other choice names a payment date').toContain('After');
    expect(o.value, 'and is a settlement-year date').toContain(String(settleYear) + '-');
  }

  // The stated 0 is what is chosen. Choosing every payment asks for the app's figure.
  await expect(pop.locator('input[value="manual"]')).toBeChecked();
  await pop.locator('input[value=""]').check();
  await page.locator('#available-cash-apply').click();
  const wholeYear = Number(await cash.inputValue());
  expect(wholeYear).toBeGreaterThan(0);
  await cash.click();

  // Counting after the first payment date drops that payment, so less is on hand.
  await pop.locator(`input[value="${opts[1].value}"]`).check();
  await page.locator('#available-cash-apply').click();
  const afterFirst = Number(await cash.inputValue() || 0);
  expect(afterFirst, 'excluding a payment leaves less').toBeLessThan(wholeYear);

  // Nothing is received after the last payment date already made.
  await cash.click();
  await expect(pop.locator(`input[value="${opts[1].value}"]`)).toBeChecked();
  await pop.locator(`input[value="${opts[opts.length - 2].value}"]`).check();
  await page.locator('#available-cash-apply').click();
  expect(Number(await cash.inputValue() || 0)).toBe(0);

  // Back to every payment, and the figure returns.
  await cash.click();
  await pop.locator('input[value=""]').check();
  await page.locator('#available-cash-apply').click();
  expect(Number(await cash.inputValue() || 0)).toBeCloseTo(wholeYear, 2);

  // The offer is still the app's, so it still follows the Coupons control.
  await expect(page.locator('#available-cash-auto')).toBeVisible();
});

// Changing a control on the top card is the reason to be looking at an expanded year: the point is to
// see what the change did to that year. Collapsing the table on the way to showing the effect hides
// the effect, so expansion state survives every re-render (4.5.1 §Expand/collapse behaviour).
test('the ladder table keeps its expansion state when a top-card control changes', async ({ page }) => {
  test.setTimeout(wait(20_000));
  await expect(page.locator('#simple-table tbody tr').first()).toBeVisible({ timeout: wait(4_000) });

  // Allocation policy is locked to maturity order under the default Last to mature preference
  // (2.0 §Within-Year Allocation Policy), so unlock it first. Its change handler is the one that
  // rebuilds the Before-state preview from scratch.
  await page.locator('#build-maturity').selectOption({ value: 'all' });
  await expect(page.locator('#rebal-alloc-policy')).toBeEnabled();

  await page.locator('#expand-collapse-all-btn').click();
  const headers = page.locator('#simple-table tr.fy-group-header');
  const before = await headers.evaluateAll(els => els.map(e => e.dataset.expanded));
  expect(before.length).toBeGreaterThan(1);
  expect(before.every(v => v === 'true'), 'Expand All expanded every group').toBe(true);

  await page.locator('#rebal-alloc-policy').selectOption({ value: 'saYield' });
  await expect(page.locator('#simple-table tbody tr').first()).toBeVisible();
  const after = await headers.evaluateAll(els => els.map(e => e.dataset.expanded));
  expect(after.length, 'the table was rebuilt, not left alone').toBe(before.length);
  expect(after.every(v => v === 'true'), 'still expanded after the change').toBe(true);

  // And a collapsed table stays collapsed: the state is carried, not forced open.
  await page.locator('#expand-collapse-all-btn').click();
  await page.locator('#rebal-alloc-policy').selectOption({ value: 'equal' });
  await expect(page.locator('#simple-table tbody tr').first()).toBeVisible();
  const collapsed = await headers.evaluateAll(els => els.map(e => e.dataset.expanded));
  expect(collapsed.every(v => v === 'false'), 'still collapsed after the change').toBe(true);
});

// The figure is either one the app counts from the payments already received or one the holder
// types, and both are chosen in the popup the field opens (2.0 §Available Cash). Clicking
// the field does not put a cursor in it: the chooser is where the figure is set.
test('Available Cash takes either a set of received payments or a typed amount', async ({ page }) => {
  test.setTimeout(wait(20_000));
  const cash = page.locator('#available-cash');
  const pop = page.locator('#available-cash-popover');
  await expect(page.locator('#simple-table tbody tr').first()).toBeVisible({ timeout: wait(4_000) });

  // The sample holdings record no date, so the box starts at 0 and the app's figure is asked for.
  await expect(cash).toHaveValue('');
  await expect(page.locator('#available-cash-auto')).toBeHidden();
  await chooseEveryPayment(page);
  const wholeYear = Number(await cash.inputValue());
  expect(wholeYear).toBeGreaterThan(0);
  await expect(page.locator('#available-cash-auto')).toBeVisible();

  // A typed amount stands, and the amber mark clears: the figure is no longer the app's. Typing it selects
  // Amount and clears the payment choices, with no click on the Amount button.
  await cash.click();
  await expect(pop).toBeVisible();
  await page.locator('#available-cash-manual').fill('1234');
  await expect(pop.locator('input[value="manual"]')).toBeChecked();
  await expect(pop.locator('input[value=""]')).not.toBeChecked();
  await page.locator('#available-cash-apply').click();
  await expect(pop).toBeHidden();
  await expect(cash).toHaveValue('1234');
  await expect(page.locator('#available-cash-auto')).toBeHidden();

  // Reopening shows the typed amount, and choosing payments again asks for the app's figure back.
  await cash.click();
  await expect(pop.locator('input[value="manual"]')).toBeChecked();
  await expect(page.locator('#available-cash-manual')).toHaveValue('1234');
  await pop.locator('input[value=""]').check();
  await page.locator('#available-cash-apply').click();
  expect(Number(await cash.inputValue() || 0)).toBeCloseTo(wholeYear, 2);
  await expect(page.locator('#available-cash-auto')).toBeVisible();

  // Cancel leaves the figure alone.
  await cash.click();
  await page.locator('#available-cash-manual').fill('99');
  await page.locator('#available-cash-cancel').click();
  await expect(pop).toBeHidden();
  expect(Number(await cash.inputValue() || 0)).toBeCloseTo(wholeYear, 2);
});

// Available Cash is the payments already received, and the chooser alone decides which of them count. The
// Coupon Counting choice covers the coupons still to arrive, so changing it leaves the figure alone, and a
// figure the holder states stands whatever the choice.
test('Available Cash does not follow the Coupon Counting choice', async ({ page }) => {
  test.setTimeout(wait(20_000));
  const cash = page.locator('#available-cash');
  const mark = page.locator('#available-cash-auto');
  await expect(page.locator('#simple-table tbody tr').first()).toBeVisible({ timeout: wait(4_000) });

  // Sample holdings: a broker-style file, so the app enters nothing; every payment, once chosen, is
  // coupons only (a broker never lists a matured bond).
  await expect(cash).toHaveValue('');
  await chooseEveryPayment(page);
  const withAll = Number(await cash.inputValue());
  expect(withAll, 'coupons received this year are counted once chosen').toBeGreaterThan(0);
  await expect(mark).toBeVisible();

  const firstYear = await page.locator('#simple-table .fy-dara-input[data-year]').first().getAttribute('data-year');
  test.skip(firstYear !== (await computeSettleDateStr()).slice(0, 4), NO_SETTLEMENT_YEAR_ROW);
  const link = page.locator(`#simple-table tr.fy-group-header[data-fy="${firstYear}"] .fy-rmd-link`);
  const pop = page.locator('#rmd-options-popover');

  // None and Only last leave the payments already received as they were.
  for (const mode of ['none', 'last', 'all']) {
    await link.click();
    await pop.locator(`input[name="rmd-coupon-mode"][value="${mode}"]`).check();
    await page.locator('#rmd-options-close').click();
    await expect(cash).toHaveValue(String(withAll));
    await expect(mark).toBeVisible();
  }

  // A figure the holder states stands: the Coupon Counting choice does not change it.
  await cash.click();
  await page.locator('#available-cash-popover input[value="manual"]').check();
  await page.locator('#available-cash-manual').fill('7500');
  await page.locator('#available-cash-apply').click();
  await expect(mark).toBeHidden();
  await link.click();
  await pop.locator('input[name="rmd-coupon-mode"][value="none"]').check();
  await page.locator('#rmd-options-close').click();
  await expect(cash).toHaveValue('7500');
});

// A rung that has matured paid out its principal along with its final coupon, and that money is the
// year's Amount arriving. The bond is no longer quoted, so it is absent from tipsMarketData and the rung
// would otherwise read as unfunded -- the app would buy principal to replace cash already spent.
// The fixture holds every 2026 maturity month, three of which have matured by late August.
test('Available Cash counts maturity proceeds from rungs that have already matured', async ({ page }) => {
  test.setTimeout(wait(20_000));
  // The rungs that have matured this settlement year are named in the TIPS reference data (a matured bond is no
  // longer quoted); the ladder file is a Build export with those bonds added.
  const settle = await computeSettleDateStr();
  // A rung has matured when its payment date, rolled past a weekend or holiday, is today or earlier: maturity
  // proceeds are in the account on the maturity date. The settlement date is the date a trade settles, not a
  // date a payment is made.
  const holidays = parseHolidaySet(parseCsvRows(await r2Text('misc/BondHolidaysSifma.csv'), false));
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const maturedBonds = [];
  for (const line of (await r2Text('TIPS/TipsRef.csv')).split(/\r?\n/)) {
    const f = line.split(',');
    if (/^[A-Z0-9]{9}$/.test(f[0]) && f[1] && f[1].slice(0, 4) === settle.slice(0, 4) && actualPaymentDate(localDate(f[1]), holidays) <= today) maturedBonds.push({ cusip: f[0], maturity: f[1] });
  }
  test.skip(maturedBonds.length === 0, 'no TIPS has matured yet this settlement year');
  const rungs = [...new Map(maturedBonds.map(m => [m.maturity, m])).values()]; // one bond per maturity date
  const cash = page.locator('#available-cash');
  await expect(page.locator('#simple-table tbody tr').first()).toBeVisible({ timeout: wait(4_000) });

  const base = await makeLadderFile(page, 'matured-base.csv', { lastYear: SY + 10 });
  const ladderFile = test.info().outputPath('matured-ladder.csv');
  writeFileSync(ladderFile, readFileSync(base, 'utf8') + rungs.map(m => m.cusip + ',10,0').join('\n') + '\n');
  await page.locator('#holdings-file').setInputFiles(ladderFile);
  // The file records no date, so nothing is entered. The first choice in the popup shows what every
  // payment comes to; wait until it holds the matured rungs, which says the file has loaded.
  await expect.poll(async () => {
    await cash.click();
    const label = await page.locator('#available-cash-choices label').first().innerText();
    await page.locator('#available-cash-cancel').click();
    return Number(label.replace(/[^0-9]/g, ''));
  }, { timeout: wait(6_000) }).toBeGreaterThan(8000 * rungs.length);
  await chooseEveryPayment(page);
  await expect(page.locator('#available-cash-auto')).toBeVisible({ timeout: wait(4_000) });
  const offered = Number(await cash.inputValue());

  // Maturity proceeds dwarf the coupons here: whole rungs of ten bonds each against part of a year of coupons.
  expect(offered, 'the matured rungs plus coupons are a large figure').toBeGreaterThan(8000 * rungs.length);
});

// The Available Cash help opens with what the figure is for and what to leave out, then says which
// payments are counted. It carries no table of payments: the choices and their amounts are in the popup
// the box opens.
test('the Available Cash help states what the figure is for and carries no payment table', async ({ page }) => {
  test.setTimeout(wait(20_000));
  await expect(page.locator('#simple-table tbody tr').first()).toBeVisible({ timeout: wait(4_000) });
  await page.locator('#available-cash-help').click();
  const help = page.locator('#shared-popup');
  await expect(help).toContainText('Cash available to apply toward the annual real amount of the earliest funded year or years.');
  await expect(help).toContainText('Cash intended for reinvestment in the ladder is not entered here.');
  await expect(help).not.toContainText('not counted');
});

// Coupons a held ladder has already collected this year are money in hand (2.0 §Available Cash),
// so the app offers that total in Available Cash, marked amber, when the file records the date the
// ladder was stated at. The window starts at that date: a plan stated as of today has collected nothing
// since, which is what keeps a same-day build → export → import round trip at zero trades. A file with
// no date is offered nothing.
test('Available Cash is offered from coupons already received, only for a ladder stated in the past, and not for a file with no date', async ({ page }) => {
  test.setTimeout(wait(20_000));
  const cash = page.locator('#available-cash');
  const mark = page.locator('#available-cash-auto');

  // The auto-loaded sample holdings state no date at all, so the app cannot say how long they have
  // been held and enters nothing.
  await expect(page.locator('.fy-dara-input[data-year]').first()).toBeVisible({ timeout: wait(4_000) });
  await expect(cash).toHaveValue('');
  await expect(mark).toBeHidden();
  await expect(cash).not.toHaveClass(/auto-filled/);

  // A plan stated as of today: nothing has been paid since, so nothing is offered.
  const years = await page.locator('.fy-dara-input[data-year]').evaluateAll(
    els => els.slice(0, 4).map(e => e.dataset.year)
  );
  // The trade date the app is actually running against, off the info strip, so the test is not
  // guessing at "today" from its own clock.
  const strip = (await page.locator('#info-source').textContent()) ?? '';
  const md = strip.match(/Trade:\s*(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  expect(md, 'info strip names the trade date').not.toBeNull();
  const todayIso = md[3] + '-' + md[1].padStart(2, '0') + '-' + md[2].padStart(2, '0');
  const planToday = test.info().outputPath('plan-stated-today.csv');
  writeFileSync(planToday, ['#params,refCpiDate=' + todayIso,
    '#fundedYear,dara', ...years.map(y => y + ',40000')].join('\n') + '\n');
  await chooseMenu(page, 'import-menu', 'dara-plan');
  await page.locator('#dara-plan-import-file').setInputFiles(planToday);
  await expect(cash).toHaveValue('');
  await expect(mark).toBeHidden();

  // The same plan stated a year ago: where the settlement year is a funded year, every payment since
  // counts and the offer returns. Before the first funded year the payments are assumed applied toward
  // the settlement year, so nothing is entered, and choosing the payments counts them toward the ladder.
  // availableCash=0 is written here on purpose: the CUSIP/Qty export always emits the key, so every
  // ladder that never had cash entered carries a zero. Reading that as "the file stated its cash"
  // would suppress the offer on precisely the aged exports it exists for.
  const planAged = test.info().outputPath('plan-stated-a-year-ago.csv');
  const lastYear = new Date(); lastYear.setFullYear(lastYear.getFullYear() - 1);
  writeFileSync(planAged, ['#params,availableCash=0,refCpiDate=' + lastYear.toISOString().slice(0, 10),
    '#fundedYear,dara', ...years.map(y => y + ',40000')].join('\n') + '\n');
  await chooseMenu(page, 'import-menu', 'dara-plan');
  await page.locator('#dara-plan-import-file').setInputFiles(planAged);
  const settleYear = Number((await computeSettleDateStr()).slice(0, 4));
  if (SY <= settleYear) {
    await expect(mark).toBeVisible();
    expect(Number(await cash.inputValue())).toBeGreaterThan(0);
  } else {
    await expect(cash).toHaveValue('');
    await expect(mark).toBeHidden();
    await chooseEveryPayment(page);
    expect(Number(await cash.inputValue())).toBeGreaterThan(0);
    await expect(mark).toBeVisible();
  }
});

test('DARA plan with no Ref CPI date: used as written, then scaled once a date is supplied', async ({ page }) => {
  test.setTimeout(wait(20_000));
  await loadSample(page);
  await expect(page.locator('.fy-dara-input[data-year]').first()).toBeVisible({ timeout: wait(4_000) });

  // Hand-written plan: a #fundedYear,dara block and nothing else. No #params line at all, so no
  // recorded Ref CPI date.
  const years = await page.locator('.fy-dara-input[data-year]').evaluateAll(
    els => els.slice(0, 4).map(e => e.dataset.year)
  );
  const planPath = test.info().outputPath('plan-no-refcpi-date.csv');
  writeFileSync(planPath, ['#fundedYear,dara', ...years.map(y => y + ',40000')].join('\n') + '\n');

  await chooseMenu(page, 'import-menu', 'dara-plan');
  await page.locator('#dara-plan-import-file').setInputFiles(planPath);

  // Used as written, and said so.
  for (const y of years) {
    await expect(page.locator(`.fy-dara-input[data-year="${y}"]`)).toHaveValue('40000');
  }
  await expect(page.locator('#status')).toContainText('records no Ref CPI date');
  await expect(page.locator('#dara-set-basis')).toBeVisible();

  // Supply an earlier date.
  await page.locator('#dara-set-basis').click();
  await expect(page.locator('#dara-basis-popover')).toBeVisible();
  await page.locator('#dara-reference-date').fill('2025-08-27');
  await page.locator('#dara-basis-apply').click();
  await expect(page.locator('#dara-basis-popover')).toBeHidden();

  // The status strip reports the date scaled from and the factor; the values move by that factor.
  const status = await page.locator('#status').textContent();
  expect(status, 'status names the supplied date').toContain('08/27/2025');
  const factor = parseFloat((status.match(/×([0-9.]+)/) || [])[1]);
  expect(factor, 'a factor was reported').toBeGreaterThan(1);

  for (const y of years) {
    const v = parseFloat(await page.locator(`.fy-dara-input[data-year="${y}"]`).inputValue());
    // The reported factor is rounded to 4 dp, so allow a few dollars on a 40,000 target.
    expect(Math.abs(v - 40000 * factor), 'every year scaled by the reported factor').toBeLessThanOrEqual(5);
  }

  // The offer stays available so a wrong date can be corrected, and reopens on the date supplied.
  await expect(page.locator('#dara-set-basis')).toBeVisible();
  await page.locator('#dara-set-basis').click();
  await expect(page.locator('#dara-reference-date')).toHaveValue('2025-08-27');
});

// Regression: runFundedRebalance only applies its self-financing scale (3.0 §Funding the rebalance)
// when the DARA plan is unedited -- index.html's _daraPlanUnedited() decides that from whether
// currentImportedDaraByYear is set, NOT from how the store was actually populated. The DARA Plan
// card's file-Import handler set _daraByYearStore AND _daraLoadedSnapshot to the imported values but
// never set currentImportedDaraByYear, so an imported plan on a ladder with a gap/Future-30Y block to
// fund (SampleHoldings has the structural 2037-39 gap) was silently discarded at Run and replaced
// with a freshly self-financing-scaled map derived from the portfolio's own natural ARA shape --
// Amt After tracked the derived Per-Year DARA not edited, not the imported target, with no error or indication.
test('per-year DARA: an imported plan is honored exactly at Run on a ladder with a gap block, not silently overwritten by the self-financing scale', { tag: '@SampleHoldings' }, async ({ page }) => {
  test.setTimeout(wait(20_000));
  await loadSample(page);
  await expect(page.locator('.fy-dara-input[data-year]').first()).toBeVisible({ timeout: wait(4_000) });

  // Re-export the as-loaded natural derived Per-Year DARA as a #fundedYear,dara plan file, with ONE year spiked to
  // a value clearly different from its natural ARA.
  const rungs = await page.locator('.fy-dara-input[data-year]').evaluateAll(
    els => els.map(el => [el.dataset.year, el.value])
  );
  const spikeYear = rungs[0][0];
  const naturalVal = parseFloat(rungs[0][1]);
  const spikedVal = Math.round(naturalVal * 4 + 20000);
  const lines = ['#fundedYear,dara', ...rungs.map(([y, v]) => (y === spikeYear ? `${y},${spikedVal}` : `${y},${v}`))];
  const planPath = test.info().outputPath('spiked-dara-plan.csv');
  writeFileSync(planPath, lines.join('\n'));

  await chooseMenu(page, 'import-menu', 'dara-plan');
  await page.locator('#dara-plan-import-file').setInputFiles(planPath);
  await expect(page.locator(`.fy-dara-input[data-year="${spikeYear}"]`)).toHaveValue(String(spikedVal));

  await page.locator('#run-btn').click();
  await expect(page.locator('#simple-table')).toBeVisible({ timeout: wait(4_000) });

  const amtAfterCell = page.locator(`#simple-table tr.fy-group-header[data-fy="${spikeYear}"] td[data-col="amtAfter"]`);
  await expect(amtAfterCell).toBeVisible();
  const amtAfter = parseFloat((await amtAfterCell.textContent() ?? '').replace(/[^0-9.-]/g, ''));
  expect(amtAfter, `Amt After (${amtAfter}) for the imported spike year must track the imported DARA (${spikedVal}), not fall back near the natural derived Per-Year DARA (${naturalVal})`)
    .toBeGreaterThan((naturalVal + spikedVal) / 2);
});

// Build once so the table's inline per-year DARA inputs exist.
async function _buildSetup(page, lastYear = '2055') {
  await page.locator('.tab-btn[data-mode="build"]').click();
  await page.locator('#last-year').selectOption({ value: lastYear });
  await page.locator('#run-btn').click();
  // Scoped to #build-table — the Rebalance side's auto-loaded sample holdings also has matching
  // .fy-dara-input elements earlier in DOM order, just hidden.
  await expect(page.locator('#build-table .fy-dara-input[data-year]').first()).toBeVisible({ timeout: wait(4_000) });
}

// Build has no holdings to self-finance against, so its selection toolbar shows Set DARA but never
// Infer DARA (Rebalance only — 3.0 §Per-Rung DARA Selection).
test('build: Set DARA over a selected range works; Infer DARA never renders in Build', async ({ page }) => {
  test.setTimeout(wait(20_000));
  await _buildSetup(page);

  const years = await page.locator('#build-table .fy-dara-input[data-year]').evaluateAll(
    els => els.slice(0, 3).map(e => e.dataset.year)
  );
  // Left-edge position: years[0] is the settlement year, whose row also carries the RMD Options
  // link (4.5.1 §RMD Options) — a default-centroid click can land on it instead of selecting the row.
  // delay: 650 holds past the 600ms select threshold (3.0 §Selecting rungs) — a quick click now
  // only toggles expand/collapse, it no longer selects.
  await page.locator(`#build-table tr.fy-group-header[data-fy="${years[0]}"]`).click({ position: { x: 10, y: 8 }, delay: 650 });
  await page.locator(`#build-table tr.fy-group-header[data-fy="${years[2]}"]`).click({ modifiers: ['Shift'] });
  await expect(page.locator('#selection-toolbar')).toBeVisible();
  await expect(page.locator('#selection-infer-btn'), 'Infer DARA never renders in Build').not.toBeVisible();

  await page.locator('#selection-dara-input').fill('25000');
  await page.locator('#selection-set-btn').click();
  for (const y of years) {
    await expect(page.locator(`#build-table .fy-dara-input[data-year="${y}"]`)).toHaveValue('25000');
  }
  await expect(page.locator('#selection-toolbar'), 'Set DARA clears the selection on Apply').not.toBeVisible();
});

// Regression guard for the selection state added alongside this feature: switching modes must not
// leave a stale selection (and its toolbar) showing against the newly-active table.
test('mode toggle: switching Build <-> Rebalance clears the active selection', async ({ page }) => {
  test.setTimeout(wait(20_000));
  await _buildSetup(page);
  const year = await page.locator('#build-table .fy-dara-input[data-year]').first().getAttribute('data-year');
  // Click near the row's left edge (the expand triangle/year label), not its default centroid —
  // the settlement year's row also carries the DARA input and (when it's the settlement year, as
  // it is here since `year` is the FIRST funded year) the "RMD Options" link (4.5.1 §RMD Options),
  // either of which would swallow a click landing on them via their own stopPropagation.
  // delay: 650 holds past the 600ms select threshold (3.0 §Selecting rungs) — a quick click now
  // only toggles expand/collapse, it no longer selects.
  await page.locator(`#build-table tr.fy-group-header[data-fy="${year}"]`).click({ position: { x: 10, y: 8 }, delay: 650 });
  await expect(page.locator('#selection-toolbar')).toBeVisible();

  await page.locator('.tab-btn[data-mode="rebalance"]').click();
  await expect(page.locator('#selection-toolbar')).not.toBeVisible();
});

test('per-year DARA: standalone plan file exports and re-imports per-year values in Build mode', async ({ page }) => {
  test.setTimeout(wait(20_000));
  await _buildSetup(page);

  const rungYear = await page.locator('#build-table .fy-dara-input[data-year]').first().getAttribute('data-year');
  const rung = page.locator(`#build-table .fy-dara-input[data-year="${rungYear}"]`);
  await rung.fill('33000');
  await rung.blur();
  await expect(rung, 'rung reflects the typed value before export').toHaveValue('33000');

  const downloadPromise = page.waitForEvent('download');
  await chooseMenu(page, 'export-menu', 'dara-plan');
  const download = await downloadPromise;
  const planPath = test.info().outputPath('build-dara-plan.csv');
  await download.saveAs(planPath);

  // Fresh reload wipes the edit back to the plain default.
  await page.reload();
  await expect(page.locator('#run-btn')).not.toBeDisabled({ timeout: wait(4_000) });
  await _buildSetup(page);
  expect(await rung.inputValue(), 'fresh reload is the plain default again').not.toBe('33000');

  await chooseMenu(page, 'import-menu', 'dara-plan');
  await page.locator('#dara-plan-import-file').setInputFiles(planPath);
  await expect(rung).toHaveValue('33000');
});

// Regression: clearing a rung's DARA field to blank must build that rung at 0, not silently fall
// back to the scalar default. Fixed 2026-08-23 — getDaraByYear() was dropping a blank (NaN) entry
// from the map it hands to runBuild instead of passing it through as 0, so a cleared field looked
// blank in the UI but the engine still funded that year at the scalar DARA underneath it.
test('build: a blanked per-year DARA field builds that rung at 0, not the scalar default', async ({ page }) => {
  test.setTimeout(wait(20_000));
  await _buildSetup(page);

  const rungYear = await page.locator('#build-table .fy-dara-input[data-year]').first().getAttribute('data-year');
  const rung = page.locator(`#build-table .fy-dara-input[data-year="${rungYear}"]`);
  await rung.fill('');
  await rung.blur();
  await expect(rung, 'field stays blank after the auto-rebuild it triggers').toHaveValue('');

  await expect.poll(() => page.evaluate((year) => {
    const table = document.querySelector('#build-table');
    const headers = [...table.querySelectorAll('thead th')];
    const colIdx = headers.findIndex(th => th.dataset.col === 'qty');
    const row = table.querySelector(`tbody tr[data-fy="${year}"]:not([data-sub]):not(.fy-group-header)`);
    return row?.children[colIdx]?.textContent.trim();
  }, rungYear), { timeout: wait(4_000) }).toBe('0');
});

// Coupon Counting (2.0 §Settlement-Year Coupon Treatment; 4.5.1 §Funded Year Group Header Row): the
// settlement year's group header row — and only that row — carries a "Coupons" link opening a small
// popover for the settlement-year coupon-count mode.
//
// Rebalance only. The choice divides the settlement year into coupons already received and coupons
// still to arrive, and a Build has no first half: every coupon from the build date forward is the
// ladder's own income, so Build sizes at 'all' with nothing to choose.
test('Coupon Counting: link appears only on the settlement year row, in Rebalance only, and round-trips values', async ({ page }) => {
  test.setTimeout(wait(20_000));
  await expect(page.locator('#simple-table tbody tr').first()).toBeVisible({ timeout: wait(4_000) });

  const firstYear = await page.locator('#simple-table .fy-dara-input[data-year]').first().getAttribute('data-year');
  test.skip(firstYear !== (await computeSettleDateStr()).slice(0, 4), NO_SETTLEMENT_YEAR_ROW);
  const otherYear = await page.locator('#simple-table .fy-dara-input[data-year]').nth(1).getAttribute('data-year');
  await expect(page.locator(`#simple-table tr.fy-group-header[data-fy="${firstYear}"] .fy-rmd-link`)).toBeVisible();
  await expect(page.locator(`#simple-table tr.fy-group-header[data-fy="${otherYear}"] .fy-rmd-link`)).toHaveCount(0);

  const link = page.locator(`#simple-table tr.fy-group-header[data-fy="${firstYear}"] .fy-rmd-link`);
  await expect(link).toHaveText('Coupons');
  await link.click();
  const pop = page.locator('#rmd-options-popover');
  await expect(pop).toBeVisible();
  await expect(pop.locator('input[name="rmd-coupon-mode"]:checked')).toHaveValue('all');
  // Available Cash is ladder-wide, so it lives in Row 1 rather than in this per-year popover.
  await expect(pop.locator('#rmd-cash-override')).toHaveCount(0);

  // The two controls are the two halves of one settlement year, and each says what the other does.
  await expect(page.locator('#rmd-linkage-note')).toContainText('Available Cash');
  await expect(page.locator('#rmd-linkage-note')).toContainText('payment');

  await pop.locator('input[name="rmd-coupon-mode"][value="last"]').check();
  await page.locator('#rmd-options-close').click();
  await expect(pop).toBeHidden();

  // Non-default choice shows on the link itself, and the popover reopens with the values held.
  await expect(link).toHaveText('Coupons*');
  await link.click();
  await expect(pop.locator('input[name="rmd-coupon-mode"]:checked')).toHaveValue('last');
  await page.locator('#rmd-options-close').click();

  // Build offers no such choice, and the Rebalance side's 'last' must not follow it there.
  await _buildSetup(page);
  await expect(page.locator('#build-table .fy-rmd-link')).toHaveCount(0);
  await expect(page.locator('#field-available-cash')).toBeHidden();
});

// The hover explainer reuses the funded-year bracket label's existing [data-tip-html]/
// #bracket-tooltip mechanism (5.0 §Funded Year Group Header Row §RMD Options link), applied
// directly to the link itself (no separate icon) — hovering shows the explainer, clicking still
// opens the popover, the same way any link can carry a tooltip without it competing with its click.
test('Coupon Counting: hovering the link shows an explainer without opening the popover', async ({ page }) => {
  test.setTimeout(wait(20_000));
  await expect(page.locator('#simple-table tbody tr').first()).toBeVisible({ timeout: wait(4_000) });

  const firstYear = await page.locator('#simple-table .fy-dara-input[data-year]').first().getAttribute('data-year');
  test.skip(firstYear !== (await computeSettleDateStr()).slice(0, 4), NO_SETTLEMENT_YEAR_ROW);
  const link = page.locator(`#simple-table tr.fy-group-header[data-fy="${firstYear}"] .fy-rmd-link`);
  const tooltip = page.locator('#bracket-tooltip');
  await expect(tooltip).toBeHidden();

  await link.hover();
  await expect(tooltip).toBeVisible();
  await expect(tooltip).toContainText('Count remaining coupons');
  await expect(page.locator('#rmd-options-popover')).toBeHidden();

  // Hovering off hides it again.
  await page.locator('#simple-table').hover({ position: { x: 5, y: 5 } });
  await expect(tooltip).toBeHidden();

  // Clicking the link (still hovered, since a click starts with the cursor already over it) opens
  // the popover AND dismisses the hover explainer -- it must not linger behind the open popover.
  await link.hover();
  await expect(tooltip).toBeVisible();
  await link.click();
  await expect(page.locator('#rmd-options-popover')).toBeVisible();
  await expect(tooltip).toBeHidden();
  await page.locator('#rmd-options-close').click();
});

// RMD Options persist through the same standalone DARA-plan file the DARA-by-year shape already
// uses (4.5.6 §Standalone DARA-plan file `#params` line) — no separate file/mechanism.
// Rebalance mode: Available Cash lives there alone, so a plan carrying it has to be written and
// read back there.
test('Available Cash and coupon mode round-trip through the DARA-plan file', async ({ page }) => {
  test.setTimeout(wait(20_000));
  await expect(page.locator('#simple-table tbody tr').first()).toBeVisible({ timeout: wait(4_000) });

  const firstYear = await page.locator('#simple-table .fy-dara-input[data-year]').first().getAttribute('data-year');
  test.skip(firstYear !== (await computeSettleDateStr()).slice(0, 4), NO_SETTLEMENT_YEAR_ROW);
  const link = page.locator(`#simple-table tr.fy-group-header[data-fy="${firstYear}"] .fy-rmd-link`);
  await expect(page.locator('#field-available-cash')).toBeVisible();
  await page.locator('#available-cash').click();
  await page.locator('#available-cash-popover input[value="manual"]').check();
  await page.locator('#available-cash-manual').fill('4200');
  await page.locator('#available-cash-apply').click();
  await link.click();
  const pop = page.locator('#rmd-options-popover');
  await pop.locator('input[name="rmd-coupon-mode"][value="none"]').check();
  await page.locator('#rmd-options-close').click();

  const downloadPromise = page.waitForEvent('download');
  await chooseMenu(page, 'export-menu', 'dara-plan');
  const download = await downloadPromise;
  const planPath = test.info().outputPath('rmd-options-dara-plan.csv');
  await download.saveAs(planPath);
  const planText = readFileSync(planPath, 'utf8');
  expect(planText).toContain('availableCash=4200');
  // A saved plan always records the Ref CPI basis its DARA values are stated at, so reloading it
  // later restates rather than silently re-denominating them (3.0 §DARA Reference Date).
  expect(planText).toMatch(/refCpiDate=\d{4}-\d{2}-\d{2}/);
  expect(planText).toContain('rmdCouponMode=none');

  await page.reload();
  await expect(page.locator('#simple-table tbody tr').first()).toBeVisible({ timeout: wait(4_000) });
  await expect(link).toHaveText('Coupons'); // fresh reload is the plain default again
  // Not empty on a fresh load: the sample holdings are a held position, so the app offers the
  // coupons already received. What matters is that 4,200 is gone.
  await expect(page.locator('#available-cash')).not.toHaveValue('4200');

  await chooseMenu(page, 'import-menu', 'dara-plan');
  await page.locator('#dara-plan-import-file').setInputFiles(planPath);
  await expect(link).toHaveText('Coupons*');
  await expect(page.locator('#available-cash')).toHaveValue('4200');
  await link.click();
  await expect(pop.locator('input[name="rmd-coupon-mode"]:checked')).toHaveValue('none');
});

// The DARA-plan file carries every Construction Parameter (4.5.6 §Standalone DARA-plan file), so the Maturity preference and the
// Coupon preference set before the export are set again by the import, without being chosen a second time.
test('Maturity preference and Coupon preference round-trip through the DARA-plan file', async ({ page }) => {
  test.setTimeout(wait(30_000));
  await expect(page.locator('#simple-table tbody tr').first()).toBeVisible({ timeout: wait(4_000) });
  await page.locator('#build-maturity').selectOption('all');
  await page.locator('#build-coupon').selectOption('lower');
  await page.locator('#rebal-alloc-policy').selectOption('saYield');

  const downloadPromise = page.waitForEvent('download');
  await chooseMenu(page, 'export-menu', 'dara-plan');
  const download = await downloadPromise;
  const planPath = test.info().outputPath('construction-params-dara-plan.csv');
  await download.saveAs(planPath);
  const planText = readFileSync(planPath, 'utf8');
  expect(planText).toContain('maturityPref=all');
  expect(planText).toContain('couponPref=lower');
  expect(planText).toContain('allocationPolicy=saYield');
  expect(planText).toMatch(/preLadderInterest=(true|false)/);

  await page.reload();
  await expect(page.locator('#simple-table tbody tr').first()).toBeVisible({ timeout: wait(4_000) });
  await expect(page.locator('#build-maturity')).not.toHaveValue('all');

  await chooseMenu(page, 'import-menu', 'dara-plan');
  await page.locator('#dara-plan-import-file').setInputFiles(planPath);
  await expect(page.locator('#build-maturity')).toHaveValue('all');
  await expect(page.locator('#build-coupon')).toHaveValue('lower');
  await expect(page.locator('#rebal-alloc-policy')).toHaveValue('saYield');
});

// A Build splits the need of a year evenly across its maturities, so the plan it saves names the Equal split (4.5.6 §`#params` row).
test('a Build with All maturity months saves the Equal split in the DARA-plan file', async ({ page }) => {
  test.setTimeout(wait(30_000));
  await page.locator('.tab-btn[data-mode="build"]').click();
  await page.locator('#build-maturity').selectOption('all');
  const lastYearSel = page.locator('#last-year');
  await lastYearSel.selectOption({ index: (await lastYearSel.locator('option').count()) - 1 });
  await page.locator('#run-btn').click();
  await expect(page.locator('#build-output')).toHaveCSS('display', 'block', { timeout: wait(4_000) });
  const downloadPromise = page.waitForEvent('download');
  await chooseMenu(page, 'export-menu', 'dara-plan');
  const download = await downloadPromise;
  const planPath = test.info().outputPath('build-all-dara-plan.csv');
  await download.saveAs(planPath);
  const planText = readFileSync(planPath, 'utf8');
  expect(planText).toContain('maturityPref=all');
  expect(planText).toContain('allocationPolicy=equal');
});

// The picks of Select maturities ride in the same row (4.5.6 §`#params` row), so a plan saved with picks restores them.
test('Select maturities picks round-trip through the DARA-plan file', async ({ page }) => {
  test.setTimeout(wait(30_000));
  await expect(page.locator('#simple-table tbody tr').first()).toBeVisible({ timeout: wait(4_000) });
  await page.locator('#build-maturity').selectOption('select');
  const boxes = page.locator('#maturity-picker-body input[type=checkbox]');
  await expect(boxes.first()).toBeAttached();
  const checkedBefore = await page.locator('#maturity-picker-body input[type=checkbox]:checked').evaluateAll(els => els.map(e => e.value).sort());
  expect(checkedBefore.length).toBeGreaterThan(0);
  await page.locator('#maturity-picker-apply').click();

  const downloadPromise = page.waitForEvent('download');
  await chooseMenu(page, 'export-menu', 'dara-plan');
  const download = await downloadPromise;
  const planPath = test.info().outputPath('maturity-picks-dara-plan.csv');
  await download.saveAs(planPath);
  const planText = readFileSync(planPath, 'utf8');
  expect(planText).toContain('maturityPref=select');
  expect(planText).toContain('maturityPicks=');

  await page.reload();
  await expect(page.locator('#simple-table tbody tr').first()).toBeVisible({ timeout: wait(4_000) });
  await expect(page.locator('#build-maturity')).not.toHaveValue('select');

  await chooseMenu(page, 'import-menu', 'dara-plan');
  await page.locator('#dara-plan-import-file').setInputFiles(planPath);
  await expect(page.locator('#build-maturity')).toHaveValue('select');
  await page.locator('#build-maturity').dispatchEvent('change');
  await expect(boxes.first()).toBeAttached();
  const checkedAfter = await page.locator('#maturity-picker-body input[type=checkbox]:checked').evaluateAll(els => els.map(e => e.value).sort());
  expect(checkedAfter).toEqual(checkedBefore);
});

// Cash Flow Calendar amounts are penny-precise (unlike the rest of the app's whole-dollar
// formatting) — the calendar exists specifically to compare against real brokerage transactions.
test('Cash Flow Calendar: amounts show to the penny, for exact comparison against broker values', async ({ page }) => {
  test.setTimeout(wait(20_000));
  await loadSample(page);
  await expect(page.locator('#cash-flow-btn')).toBeVisible({ timeout: wait(4_000) });
  await page.locator('#cash-flow-btn').click();
  await expect(page.locator('#cash-flow-overlay')).toBeVisible();

  const amountCells = page.locator('#cash-flow-content td:nth-child(n+2)');
  const count = await amountCells.count();
  expect(count).toBeGreaterThan(0);
  for (const t of await amountCells.allTextContents()) expect(t).toMatch(/^\$[\d,]+\.\d{2}$/);

  // Level-3 (date) drill popup matches the same penny precision. Only the settlement year opens expanded, and
  // it has no date once the year's last payment has been made, so expand the first year listed.
  const firstYear = page.locator('#cash-flow-content tr.cf-year-header').first();
  if ((await firstYear.getAttribute('data-expanded')) === 'false') await firstYear.click();
  await page.locator('#cash-flow-content td.cf-date-cell:visible').first().click();
  const popupAmounts = page.locator('#shared-popup td:last-child');
  const popupCount = await popupAmounts.count();
  if (popupCount > 0) {
    for (const t of await popupAmounts.allTextContents()) {
      if (t.trim().startsWith('$')) expect(t).toMatch(/^\$[\d,]+\.\d{2}$/);
    }
  }

  // CSV export also carries cents, not rounded whole dollars.
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#cash-flow-export').click();
  const download = await downloadPromise;
  const csvPath = test.info().outputPath('cash-flow-export.csv');
  await download.saveAs(csvPath);
  const csvText = readFileSync(csvPath, 'utf8');
  const dataLines = csvText.trim().split('\n').slice(1);
  expect(dataLines.length).toBeGreaterThan(0);
  for (const line of dataLines) expect(line.split(',')[3]).toMatch(/^-?\d+\.\d{2}$/);
});

// The Before/After toggle only makes sense once a rebalance plan exists to preview — before that,
// there is no target portfolio to show. The toggle must stay hidden until Run has produced one.
test('Cash Flow Calendar: Before/After toggle hidden before a rebalance is rendered', async ({ page }) => {
  test.setTimeout(wait(20_000));
  await loadSample(page);
  await expect(page.locator('#cash-flow-btn')).toBeVisible({ timeout: wait(4_000) });
  await page.locator('#cash-flow-btn').click();
  await expect(page.locator('#cash-flow-overlay')).toBeVisible();
  await expect(page.locator('#cash-flow-toggle')).toBeHidden();
});

// After a rebalance is rendered, the toggle appears, defaults to Before, and switching to After
// rebuilds the calendar from the trade ticket's target holdings (rebalDetails[].qtyAfter) rather
// than the currently-held portfolio — the two states are expected to differ for a real ladder.
test('Cash Flow Calendar: Before/After toggle appears after rebalance, switches data source', async ({ page }) => {
  test.setTimeout(wait(20_000));
  await loadSample(page);
  await page.locator('#run-btn').click();
  await expect(page.locator('#simple-table tbody tr').first()).toBeVisible({ timeout: wait(4_000) });

  await page.locator('#cash-flow-btn').click();
  await expect(page.locator('#cash-flow-overlay')).toBeVisible();
  const toggle = page.locator('#cash-flow-toggle');
  await expect(toggle).toBeVisible();
  const beforeBtn = page.locator('#cash-flow-before-btn');
  const afterBtn = page.locator('#cash-flow-after-btn');
  await expect(beforeBtn).toHaveText('Static Before');
  await expect(afterBtn).toHaveText('Static After');
  await expect(page.locator('#cash-flow-simulated-btn')).toHaveText('Simulated After');
  // Every tab has a hover that explains it, in terms a user knows: Static is explained and the passes of the ladder are not named.
  for (const id of ['before', 'after', 'simulated']) {
    const title = await page.locator('#cash-flow-' + id + '-btn').getAttribute('title');
    expect(title.length).toBeGreaterThan(40);
    expect(title).not.toMatch(/Pass [12]/);
  }
  await expect(beforeBtn).toHaveAttribute('title', /Static means no Excess TIPS is sold before it matures/);
  await expect(afterBtn).toHaveAttribute('title', /Static means no Excess TIPS is sold before it matures/);
  await expect(beforeBtn).toHaveClass(/active/);
  await expect(afterBtn).not.toHaveClass(/active/);

  // A rebalance that recommends no trades leaves quantities identical, so Before and After
  // legitimately show the same real cash flow — the toggle isn't asserting the two must differ,
  // only that switching re-renders cleanly and is fully reversible.
  const beforeTotal = await page.locator('#cash-flow-content tr.cf-year-header td:last-child').first().textContent();
  expect(beforeTotal).toMatch(/^\$[\d,]+\.\d{2}$/);
  await afterBtn.click();
  await expect(afterBtn).toHaveClass(/active/);
  await expect(beforeBtn).not.toHaveClass(/active/);
  const afterTotal = await page.locator('#cash-flow-content tr.cf-year-header td:last-child').first().textContent();
  expect(afterTotal).toMatch(/^\$[\d,]+\.\d{2}$/);

  // Switching back to Before restores the original figure.
  await beforeBtn.click();
  const backToBefore = await page.locator('#cash-flow-content tr.cf-year-header td:last-child').first().textContent();
  expect(backToBefore).toBe(beforeTotal);
});

// Regression: Build's Cash Flow Calendar was reading currentHoldingsArray (Rebalance's imported/
// auto-loaded sample holdings) instead of the ladder Build just produced — reported live as
// "cash flows do not come anywhere close to $40,000" (Build's default DARA) with the app in its
// default startup state (sample holdings auto-loaded, then switching to Build and running).
test('build: Cash Flow Calendar shows the built ladder, not leftover Rebalance holdings', async ({ page }) => {
  test.setTimeout(wait(20_000));
  // Default startup state: SampleHoldings.csv auto-loads into currentHoldingsArray for Rebalance
  // (see beforeEach comment) — do not clear it, that leftover state is exactly what leaked before.
  await page.locator('.tab-btn[data-mode="build"]').click();
  await expect(page.locator('#cash-flow-btn')).toBeHidden(); // no build run yet
  await page.locator('#run-btn').click(); // default DARA (40000), default First/Last Year
  await expect(page.locator('#build-output')).toHaveCSS('display', 'block', { timeout: wait(4_000) });

  await expect(page.locator('#cash-flow-btn')).toBeVisible();
  await page.locator('#cash-flow-btn').click();
  await expect(page.locator('#cash-flow-overlay')).toBeVisible();
  await expect(page.locator('#cash-flow-before-btn')).toBeHidden(); // Build has no Before/After
  await expect(page.locator('#cash-flow-after-btn')).toBeHidden();
  await expect(page.locator('#cash-flow-static-btn')).toHaveClass(/active/);

  // A full funded year's total cash flow should land near the $40,000 DARA the ladder was built
  // for — not near whatever SampleHoldings.csv happens to throw off.
  const yearRows = page.locator('#cash-flow-content tr.cf-year-header');
  const rowCount = await yearRows.count();
  expect(rowCount).toBeGreaterThan(0);
  const totals = [];
  for (let i = 0; i < rowCount; i++) {
    const text = await yearRows.nth(i).locator('td:last-child').textContent();
    totals.push(Number(text.replace(/[^0-9.-]/g, '')));
  }
  expect(Math.max(...totals)).toBeGreaterThan(30_000);
});

// Simulated tab (4.5.4 §Simulated tab): the Excess TIPS pay until each issue date, the Simulated Outstanding TIPS
// pay from their issue dates at Index Ratio 1.00000, and the Net Cash of each issue date is a payment of its own type.
async function simulatedCsvLines(page) {
  await page.locator('#cash-flow-simulated-btn').click();
  await expect(page.locator('#cash-flow-simulated-btn')).toHaveClass(/active/);
  const downloadPromise = page.waitForEvent('download');
  await page.locator('#cash-flow-export').click();
  const download = await downloadPromise;
  const csvPath = test.info().outputPath('cash-flow-simulated.csv');
  await download.saveAs(csvPath);
  return readFileSync(csvPath, 'utf8').trim().split('\n').slice(1).map(l => l.split(','));
}

// The timeline of the user's example: nothing of a Simulated Outstanding TIPS is paid before the first issue date, and its
// first coupon is the July 15 after it. The Net Cash is dated on the issue date.
function expectSimulatedTimeline(rows) {
  const netCash = rows.filter(r => r[2] === 'net cash');
  expect(netCash.length).toBeGreaterThan(0);
  for (const r of netCash) expect(r[0]).toMatch(/^\d{4}-0[12]-\d{2}$/);
  const firstIssue = netCash.map(r => r[0]).sort()[0];
  const simulated = rows.filter(r => r[1].startsWith('Simulated Outstanding') && r[2] !== 'net cash');
  expect(simulated.length).toBeGreaterThan(0);
  const earliest = simulated.map(r => r[0]).sort()[0];
  expect(earliest > firstIssue).toBe(true);
  expect(earliest.slice(0, 4)).toBe(firstIssue.slice(0, 4));
  expect(earliest.slice(5)).toMatch(/^0[78]-15$/);
  for (const r of simulated.filter(r => r[2] === 'principal')) expect(Number(r[3]) % 1000).toBe(0);
}

test('Cash Flow Calendar: Simulated tab sells the Excess TIPS down as the Simulated Outstanding TIPS are issued (Build)', async ({ page }) => {
  test.setTimeout(wait(20_000));
  await page.locator('.tab-btn[data-mode="build"]').click();
  await page.locator('#run-btn').click();
  await expect(page.locator('#build-output')).toHaveCSS('display', 'block', { timeout: wait(4_000) });
  await page.locator('#cash-flow-btn').click();
  await expect(page.locator('#cash-flow-toggle')).toBeVisible();
  await expect(page.locator('#cash-flow-static-btn')).toHaveText('Static');
  await expect(page.locator('#cash-flow-simulated-btn')).toHaveText('Simulated');
  await expect(page.locator('#cash-flow-simulated-btn')).toHaveAttribute('title', /Simulated Outstanding TIPS/);
  await expect(page.locator('#cash-flow-simulated-btn')).not.toHaveAttribute('title', /Pass [12]/);
  await expect(page.locator('#cash-flow-static-btn')).toHaveAttribute('title', /Static means no Excess TIPS is sold before it matures/);
  await expect(page.locator('#cash-flow-content th', { hasText: 'Net Cash' })).toHaveCount(0);

  const staticTotals = await page.locator('#cash-flow-content tr.cf-year-header td:last-child').allTextContents();
  expectSimulatedTimeline(await simulatedCsvLines(page));
  await expect(page.locator('#cash-flow-content th', { hasText: 'Net Cash' })).toHaveCount(1);
  // The large amounts of the bracket years drop out: no year pays much more than the DARA.
  const maxTotal = async () => Math.max(...(await page.locator('#cash-flow-content tr.cf-year-header td:last-child').allTextContents()).map(s => Number(s.replace(/[^0-9.-]/g, ''))));
  const simulatedMax = await maxTotal();
  await page.locator('#cash-flow-static-btn').click();
  expect(simulatedMax).toBeLessThan(await maxTotal() / 1.5);
  await page.locator('#cash-flow-simulated-btn').click();

  await page.locator('#cash-flow-static-btn').click();
  expect(await page.locator('#cash-flow-content tr.cf-year-header td:last-child').allTextContents()).toEqual(staticTotals);
});

// Opens the Level-4 popup of the event of a CSV row, from the calendar's year and date rows.
async function openCashFlowEvent(page, r, label) {
  const [y, m, d] = r[0].split('-').map(Number);
  const yearRow = page.locator(`#cash-flow-content tr.cf-year-header[data-cf-year="${y}"]`);
  if ((await yearRow.getAttribute('data-expanded')) === 'false') await yearRow.click();
  const longDate = new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  await page.locator(`#cash-flow-content tr.cf-date-row[data-cf-year="${y}"] td.cf-date-cell`, { hasText: longDate }).click();
  await page.locator('#shared-popup .cf-event-drill', { hasText: label }).first().click();
}

async function openSimulatedRebalance(page) {
  await loadSample(page);
  await page.locator('#run-btn').click();
  await expect(page.locator('#simple-table tbody tr').first()).toBeVisible({ timeout: wait(4_000) });
  await page.locator('#cash-flow-btn').click();
  await expect(page.locator('#cash-flow-simulated-btn')).toBeVisible();
  const rows = await simulatedCsvLines(page);
  expectSimulatedTimeline(rows);
  return rows;
}

test('Cash Flow Calendar: Simulated After after a rebalance, the event popup of a Simulated Outstanding TIPS omits the Ref CPI rows', async ({ page }) => {
  test.setTimeout(wait(20_000));
  const rows = await openSimulatedRebalance(page);
  const principal = rows.find(r => r[1].startsWith('Simulated Outstanding') && r[2] === 'principal');
  await openCashFlowEvent(page, principal, principal[1] + ' — Principal');
  await expect(page.locator('#shared-popup-l3')).toContainText('Index ratio');
  const popupText = await page.locator('#shared-popup-l3').textContent();
  expect(popupText).toContain('1.00000');
  expect(popupText).not.toContain('Dated date Ref CPI');
});

test('Cash Flow Calendar: Simulated After after a rebalance, the event popup of a Net Cash shows the Excess TIPS sold', async ({ page }) => {
  test.setTimeout(wait(20_000));
  const rows = await openSimulatedRebalance(page);
  const netCash = rows.find(r => r[2] === 'net cash');
  await openCashFlowEvent(page, netCash, ' — Net Cash');
  await expect(page.locator('#shared-popup-l3')).toContainText('Excess TIPS sold');
  await expect(page.locator('#shared-popup-l3')).toContainText('Net Cash');
});

// ── Modal frame: resizing a popup ────────────────────────────────────────────
// A resize drag that ends past the popup's own edge releases over the document body. The click
// that follows targets the common ancestor of press and release, so an outside-click close that
// looks at the release target closes the popup mid-resize. It has to look at the press instead.
test('popup resize: dragging the east edge widens the popup and does not close it', async ({ page }) => {
  await loadSample(page);
  await page.locator('#run-btn').click();
  await expect(page.locator('#simple-table tbody tr').first()).toBeVisible({ timeout: wait(4_000) });

  await page.locator('a.info-link-btn[data-popup="duration"]').click();
  const popup = page.locator('#shared-popup');
  await expect(popup).toBeVisible();

  const before = await popup.boundingBox();
  const handle = popup.locator('.resize-handle.e');
  await handle.hover();
  await page.mouse.down();
  // Well past the right edge, so the release lands on the body rather than on the popup.
  await page.mouse.move(before.x + before.width + 260, before.y + before.height / 2, { steps: 12 });
  await page.mouse.up();

  await expect(popup).toBeVisible();
  const after = await popup.boundingBox();
  expect(after.width).toBeGreaterThan(before.width + 100);
  // The west edge must not have moved: an east drag resizes, it does not slide the popup.
  expect(Math.abs(after.x - before.x)).toBeLessThan(2);
});

// Dragging the west edge inward past the minimum width must stop, not slide the popup across the
// screen: the east edge stays where it is once the width clamps.
test('popup resize: west edge stops at the minimum width instead of sliding', async ({ page }) => {
  await loadSample(page);
  await page.locator('#run-btn').click();
  await expect(page.locator('#simple-table tbody tr').first()).toBeVisible({ timeout: wait(4_000) });

  await page.locator('a.info-link-btn[data-popup="duration"]').click();
  const popup = page.locator('#shared-popup');
  await expect(popup).toBeVisible();

  const before = await popup.boundingBox();
  const rightEdge = before.x + before.width;
  const handle = popup.locator('.resize-handle.w');
  await handle.hover();
  await page.mouse.down();
  // Far past the minimum width (260px), so the clamp is definitely reached.
  await page.mouse.move(rightEdge - 40, before.y + before.height / 2, { steps: 12 });
  await page.mouse.up();

  await expect(popup).toBeVisible();
  const after = await popup.boundingBox();
  expect(Math.abs((after.x + after.width) - rightEdge)).toBeLessThan(3);
  expect(after.width).toBeGreaterThan(200);
});

// The Gap Dur popup names each bracket by the maturity holding its excess, not by the bracket year
// alone: a bracket year can hold both a January and a July maturity (DD §Bracket Maturity). It also
// uses the current vocabulary — active lower / retained lower, not the retired "new lower"/"orig
// lower" (DD §Active Lower Bracket, §Retained Lower Bracket).
test('Gap Dur popup: brackets are named by maturity, in current vocabulary', { tag: '@SampleHoldings' }, async ({ page }) => {
  await loadSample(page);
  await page.locator('#run-btn').click();
  await expect(page.locator('#simple-table tbody tr').first()).toBeVisible({ timeout: wait(4_000) });

  await page.locator('a.info-link-btn[data-popup="duration"]').click();
  const popup = page.locator('#shared-popup');
  await expect(popup).toBeVisible();

  const text = await popup.innerText();
  expect(text).toMatch(/active lower/i);
  // Every bracket named on screen carries a month and a year, e.g. "Jul 2036".
  expect(text).toMatch(/active lower:\s*[A-Z][a-z]{2}\s+\d{4}/i);
  expect(text).toMatch(/upper:\s*[A-Z][a-z]{2}\s+\d{4}/i);
  // Retired vocabulary must not come back.
  expect(text).not.toMatch(/new lower/i);
  expect(text).not.toMatch(/orig lower/i);
});

test('Gap Dur popup: a bracket weight opens a nested popup, not hover text', { tag: '@SampleHoldings' }, async ({ page }) => {
  await loadSample(page);
  await page.locator('#run-btn').click();
  await expect(page.locator('#simple-table tbody tr').first()).toBeVisible({ timeout: wait(4_000) });

  await page.locator('a.info-link-btn[data-popup="duration"]').click();
  const popup = page.locator('#shared-popup');
  await expect(popup).toBeVisible();

  // No formula is reachable only by hovering: hover text cannot be moved, resized, or copied.
  // (The duration balance graphic keeps a plain label tooltip; a formula is what must not hide.)
  const OPS = '[title*="÷"], [title*="×"]';
  expect(await popup.locator(OPS).count()).toBe(0);

  const link = popup.locator('.drill-l3[data-l3^="bracketwt-"]').first();
  await expect(link).toBeVisible();
  await link.click();

  const nested = page.locator('#shared-popup-l3');
  await expect(nested).toBeVisible();
  await expect(popup).toBeVisible();          // the popup drilled from stays open

  const text = await nested.innerText();
  expect(text).toMatch(/bracket weight/i);
  // Every term names what it is: a weight says weight, a duration says duration.
  expect(text).toMatch(/lower bracket weight/i);
  expect(text).not.toMatch(/\bavg dur\b/i);
  expect(text).not.toMatch(/\bretained dur\b/i);
});

test('Gap Dur popup: a bracket weight drill reports the same weight as the row it opens from', { tag: '@SampleHoldings' }, async ({ page }) => {
  await loadSample(page);
  await page.locator('#run-btn').click();
  await expect(page.locator('#simple-table tbody tr').first()).toBeVisible({ timeout: wait(4_000) });

  await page.locator('a.info-link-btn[data-popup="duration"]').click();
  const popup = page.locator('#shared-popup');
  await expect(popup).toBeVisible();

  for (const which of ['retained', 'active', 'upper']) {
    const link = popup.locator('.drill-l3[data-l3="bracketwt-' + which + '"]');
    if (await link.count() === 0) continue;

    // The row reads "<duration>  ·  <weight>"; the weight is the second figure. A weight that
    // solves to (near) exactly zero can format as "-0.0000" (float noise, sign arbitrary) -- the
    // optional minus keeps that a real match instead of silently falling through to the wrong one.
    const rowText = await link.locator('xpath=ancestor::tr[1]').innerText();
    const onRow = rowText.match(/(-?\d+\.\d{4})/);
    expect(onRow, which + ': row shows a weight').not.toBeNull();

    await link.click();
    const nested = page.locator('#shared-popup-l3');
    await expect(nested).toBeVisible();
    // The drill's own bottom line, which the mode string reaching it decides. Weights also
    // appear among the inputs above it, so the last one is the result.
    const drillText = await nested.innerText();
    const total = [...drillText.matchAll(/bracket weight\s+(-?\d+\.\d{4})/gi)].pop();
    expect(total, which + ': drill shows a weight').not.toBeNull();
    expect(total[1], which + ': drill weight matches the row').toBe(onRow[1]);

    // The nested popup opens over the one it came from; close it before the next row.
    await nested.locator('#sp-close').click();
    await expect(nested).toBeHidden();
  }
});

// Regression: a ladder built over the gap years alone (2037-2039) holds its lower bracket in 2036 and its
// upper bracket in 2040, both outside First Year to Last Year. Those groups were appended after the in-range
// ones, so the table read 2037, 2038, 2039, 2036*, 2040*. Funded years always display in ascending order.
test('build: gap-years-only ladder lists funded years in ascending order, bracket years included', async ({ page }) => {
  await page.locator('.tab-btn[data-mode="build"]').click();
  const gap = await gapYears(page);
  await page.locator('#first-year').selectOption({ value: String(gap[0]) });
  await page.locator('#last-year').selectOption({ value: String(gap[gap.length - 1]) });
  await page.locator('#run-btn').click();
  await expect(page.locator('#build-output')).toHaveCSS('display', 'block', { timeout: wait(4_000) });
  const years = await page.locator('#build-table tr.fy-group-header').evaluateAll(rows => rows.map(r => Number(r.dataset.fy)));
  expect(years.length, 'the gap years and both brackets are listed').toBeGreaterThanOrEqual(5);
  expect(years, 'ascending funded-year order').toEqual([...years].sort((a, b) => a - b));
  expect(years).toContain(gap[0] - 1);
  expect(years).toContain(gap[gap.length - 1] + 1);
});

// ── Year rows of the Gap Dur and Future 30Y Dur popups (4.5.2 §Duration Disclosure Standards) ──
// The list of years shows each year's Modified Duration in the row of the year and calculates its Quantity, Cost per TIPS and Cost in the list itself;
// there is no separate breakdown section. Every year is checked against a recomputation from the numbers the
// rows display, never against a literal, and its Quantity against the Amount popup of the same year.
const dollarAmounts = s => [...s.matchAll(/\$([\d,]+(?:\.\d+)?)/g)].map(m => Number(m[1].replace(/,/g, '')));
const moneyOf = s => Number(s.replace(/[^0-9.-]/g, ''));

// The pre-ladder credit takes a gap year's whole Amount at the first DARA (all quantities 0), so the second gap case builds without it, with costs to weight.
for (const { kind, dara, pli } of [{ kind: 'gap', dara: '80000', pli: true }, { kind: 'gap', dara: '40000', pli: false }, { kind: 'future30y', dara: '80000', pli: true }]) {
  test('Dur popup year rows (' + kind + ', DARA ' + dara + (pli ? ', with pre-ladder interest' : '') + '): Quantity, Cost per TIPS and Cost agree with their displayed inputs; links; hover pairs', async ({ page }) => {
    test.setTimeout(wait(90_000));
    await page.locator('.tab-btn[data-mode="build"]').click();
    const gap = await gapYears(page);
    await page.locator('#first-year').selectOption({ label: String(gap[0] - 1) });
    const lastYearSel = page.locator('#last-year');
    await lastYearSel.selectOption({ index: (await lastYearSel.locator('option').count()) - 1 });
    await page.locator('#dara').fill(dara);
    if (pli) await page.locator('#pre-ladder-interest').check(); else await page.locator('#pre-ladder-interest').uncheck();
    await page.locator('#run-btn').click();
    await expect(page.locator('#build-output')).toHaveCSS('display', 'block', { timeout: wait(4_000) });

    const isGap = kind === 'gap';
    const pre = isGap ? 'gap' : 'f30';
    await page.locator('a.info-link-btn[data-popup="' + (isGap ? 'duration' : 'future30yDuration') + '"]').click();
    const list = page.locator('#shared-popup');
    await expect(list).toBeVisible();
    const listText = await list.innerText();
    expect(listText, 'one section: no breakdown section of theoretical quantities').not.toMatch(/Breakdown \(theoretical qty\)/);
    expect(listText).not.toMatch(/price per 100/i);
    expect(listText).not.toMatch(/Pass [12]/);

    const years = await list.locator('.drill-l3[data-l3^="' + pre + 'dur-"]').evaluateAll(els => [...new Set(els.map(e => Number(e.dataset.l3.split('-')[1])))]);
    expect(years.length, 'the list has years').toBeGreaterThan(0);
    const rowOf = (id) => list.locator('tr:has(> td[data-row-id="' + id + '"])');
    const cells = async (id) => {
      const r = rowOf(id);
      const formula = r.locator('td').nth(1);
      const divs = formula.locator('div');
      return {
        names: (await divs.count()) > 0 ? await divs.nth(0).innerText() : '',
        numbers: (await divs.count()) > 1 ? await divs.nth(1).innerText() : '',
        note: (await divs.count()) > 2 ? await divs.nth(2).innerText() : '',
        value: await r.locator('td').nth(2).innerText(),
      };
    };

    const qtyByYear = new Map();
    const costs = [], durs = [];
    for (const year of years) {
      const why = (s) => kind + ' ' + year + ': ' + s;
      const q = await cells('yqty-' + year), c = await cells('ycpt-' + year), k = await cells('ycost-' + year), d = await cells('ydur-' + year);

      // Order: the year row (with the Modified Duration), Quantity, Cost per TIPS, Cost.
      const ys = [];
      for (const id of ['ydur-', 'yqty-', 'ycpt-', 'ycost-']) ys.push((await rowOf(id + year).boundingBox()).y);
      expect(ys, why('the year row, Quantity, Cost per TIPS, Cost run top to bottom')).toEqual([...ys].sort((x, y) => x - y));
      expect(await list.locator('td', { hasText: /^Modified Duration$/ }).count(), why('Modified Duration is not a row of its own')).toBe(years.length);

      // The Modified Duration is in the row of the year: year label, the words, the number.
      const yearTds = rowOf('ydur-' + year).locator('td');
      expect(await yearTds.count(), why('the year row has the three columns of the other rows')).toBe(3);
      expect((await yearTds.nth(0).innerText()).trim(), why('the year label')).toBe(year + (isGap ? ' (Jan 15)' : ' (Feb 15)'));
      expect((await yearTds.nth(1).innerText()).trim(), why('the words Modified Duration are in the middle column')).toBe('Modified Duration');
      expect(d.value.trim(), why('the Modified Duration is a number to 2 decimals in the value column')).toMatch(/^\d+\.\d{2}$/);
      expect(await yearTds.nth(2).evaluate(el => getComputedStyle(el).textAlign), why('the number is right-aligned')).toBe('right');

      // Variable names first, then the numbers.
      expect(q.names).toContain('DARA');
      expect(q.names).toContain('LMI');
      expect(q.names).toContain('P+I per TIPS');
      expect(q.names).not.toContain('$');
      expect(q.numbers).toContain('$');
      expect(c.names).toContain('(Price ÷ 100) × Index Ratio × 1,000');
      expect(k.names).toMatch(/Quantity\s*×\s*Cost per TIPS/);

      // Quantity: the quotient recomputed from the displayed DARA, LMI, pre-ladder credit and P+I per TIPS.
      const amounts = dollarAmounts(q.numbers);
      const hasPli = (await rowOf('yqty-' + year).locator('.drill-l3[data-l3^="plcpool:"]').count()) > 0;
      expect(amounts.length, why('DARA, LMI, P+I per TIPS, and the Pre-ladder credit where there is one')).toBe(hasPli ? 4 : 3);
      expect(q.names.includes('Pre-ladder credit'), why('the names carry the Pre-ladder credit exactly when the numbers do')).toBe(hasPli);
      if (!isGap) expect(hasPli, why('a Future 30Y year has no Pre-ladder credit')).toBe(false);
      if (!pli) expect(hasPli, why('no Pre-ladder credit without pre-ladder interest')).toBe(false);
      if (isGap && pli && year === gap[0]) expect(hasPli, why('the first gap year has a Pre-ladder credit, as its Amount popup shows')).toBe(true);
      const pi = amounts[amounts.length - 1];
      const quotient = (amounts[0] - amounts.slice(1, -1).reduce((x, y) => x + y, 0)) / pi;
      const shown = q.numbers.match(/=\s*(-?[\d.]+),\s*(?:rounded to (\d+)|minimum 0)/);
      expect(shown, why('the numbers end with the quotient and the Quantity: ' + q.numbers)).not.toBeNull();
      expect(Math.abs(quotient - Number(shown[1])), why('the quotient agrees with the displayed inputs')).toBeLessThan(0.01);
      const qtyVal = moneyOf(q.value);
      // The quotient is shown to 2 decimals, so 30.4958 reads 30.50 and rounds to 30: the Quantity is the integer the
      // numbers state, and that integer is within half a unit (plus the 0.01 display tolerance) of the quotient.
      const statedQty = shown[2] != null ? Number(shown[2]) : 0;
      expect(qtyVal, why('Quantity is the rounded quotient, not below 0')).toBe(statedQty);
      expect(Math.abs(Math.max(0, quotient) - statedQty), why('the stated Quantity is the quotient rounded to a whole TIPS')).toBeLessThanOrEqual(0.51);
      qtyByYear.set(year, qtyVal);

      // Cost per TIPS = (Price / 100) x Index Ratio x 1,000, from the displayed Price and Index Ratio.
      const pNums = c.numbers.match(/\(([\d.]+)\s*÷\s*100\)\s*×\s*([\d.]+)\s*×\s*1,000\s*=\s*\$([\d,.]+)/);
      expect(pNums, why('the Cost per TIPS numbers read (Price ÷ 100) × Index Ratio × 1,000 = Cost per TIPS: ' + c.numbers)).not.toBeNull();
      const cptVal = moneyOf(c.value);
      expect(pNums[2], why('the Index Ratio of a Synthetic TIPS reads 1.000000000')).toBe('1.000000000');
      expect(moneyOf(pNums[3])).toBe(cptVal);
      expect(Math.abs(Number(pNums[1]) / 100 * Number(pNums[2]) * 1000 - cptVal), why('Cost per TIPS agrees with the displayed Price and Index Ratio')).toBeLessThan(0.011);
      expect(c.note, why('the Price is explained from the Yield and Coupon Rate of the Synthetic TIPS')).toMatch(/Price computed from the Yield \([\d.]+%\) and the Coupon Rate \([\d.]+%\) of the Synthetic TIPS/);

      // Cost = Quantity x Cost per TIPS, from the displayed Quantity and Cost per TIPS.
      const cNums = k.numbers.match(/(\d+)\s*×\s*\$([\d,.]+)\s*=\s*\$([\d,]+)/);
      expect(cNums, why('the Cost numbers read Quantity × Cost per TIPS = Cost: ' + k.numbers)).not.toBeNull();
      const costVal = moneyOf(k.value);
      expect(Number(cNums[1]), why('the Cost uses the Quantity above')).toBe(qtyVal);
      expect(moneyOf(cNums[2]), why('the Cost uses the Cost per TIPS above')).toBe(cptVal);
      expect(moneyOf(cNums[3])).toBe(costVal);
      expect(Math.abs(costVal - qtyVal * cptVal), why('Cost is Quantity × Cost per TIPS')).toBeLessThanOrEqual(qtyVal * 0.005 + 0.5);
      costs.push(costVal);
      durs.push(moneyOf(d.value));

      // The number is the link to the duration derivation, the year label is not, and the row is clickable.
      const numberLink = rowOf('ydur-' + year).locator('span.drill-l3[data-l3="' + pre + 'dur-' + year + '"]');
      await expect(numberLink, why('one link in the year row, the Modified Duration')).toHaveCount(1);
      expect((await numberLink.innerText()).trim(), why('the link is the Modified Duration number')).toBe(d.value.trim());
      expect(await yearTds.nth(0).locator('.drill-l3').count(), why('the year label is not a link')).toBe(0);
      await expect(rowOf('ydur-' + year), why('the row is a clickable row')).toHaveCSS('cursor', 'pointer');
    }

    // The total cost and the average duration row, from the displayed costs and durations.
    const totalRow = await cells('ytotal');
    const totalVal = moneyOf(totalRow.value);
    expect(Math.abs(costs.reduce((x, y) => x + y, 0) - totalVal), 'the total cost is the sum of the displayed costs').toBeLessThanOrEqual(years.length * 0.5 + 0.5);
    if (!pli) expect(totalVal, 'costs to weight by in this case').toBeGreaterThan(0);
    const avgLabel = isGap ? 'Average duration of the gap years' : 'Average duration of the Future 30Y years';
    const weighted = list.locator('td').filter({ hasText: new RegExp('^' + avgLabel + '\\s*Σ') }).last().locator('xpath=..');
    expect(await weighted.count(), 'the average duration row is labelled ' + avgLabel).toBe(1);
    expect(await list.locator('td[data-row-id="ytotal"]').innerText(), 'the total cost carries its DD name').toBe(isGap ? 'Gap total cost' : 'Future 30Y total cost');
    const wText = await weighted.innerText();
    const wShown = Number((await weighted.locator('td').last().innerText()).trim());
    const expectedMean = totalVal > 0
      ? costs.reduce((x, c, i) => x + c * durs[i], 0) / totalVal
      : durs.reduce((x, d) => x + d, 0) / durs.length;
    expect(Math.abs(wShown - expectedMean), 'the average duration value agrees with the displayed costs and durations: ' + wText).toBeLessThan(0.011);
    expect(wText).toContain(totalVal > 0 ? 'Σ(Cost × Modified Duration)' : 'Σ Modified Duration');
    const totalName = isGap ? 'Gap total cost' : 'Future 30Y total cost';
    expect(wText, 'the formula names the total cost, or the fallback to the simple mean').toContain(totalVal > 0 ? 'Σ(Cost × Modified Duration) ÷ ' + totalName : 'Σ Modified Duration ÷ number of years (' + totalName + ' is $0, so the simple mean is used)');

    // Hover pairs, both ways: a year's Cost and Modified Duration with where the total cost and the average duration row use them.
    const cell = (key, side, scope = list) => scope.locator('[data-hl="' + key + '"][data-hl-side="' + side + '"]');
    for (const year of years) {
      for (const k of ['cost', 'dur']) {
        const own = cell(k + '-' + year, 'y');
        const used = cell(k + '-' + year, 'w');
        const usedCount = await used.count();
        expect(usedCount, kind + ' ' + year + ': ' + k + ' is used in the rows below').toBeGreaterThan(totalVal > 0 || k === 'dur' ? 0 : -1);
        if (usedCount === 0) continue;
        await page.mouse.move(0, 0);
        await own.scrollIntoViewIfNeeded();
        await own.hover();
        for (const el of await used.all()) await expect(el, 'hovering the ' + k + ' of ' + year + ' highlights where it is used').toHaveClass(/source-highlight/);
        await page.mouse.move(0, 0);
        await expect(used.first()).not.toHaveClass(/source-highlight/);
        await used.last().scrollIntoViewIfNeeded();
        await used.last().hover();
        await expect(own, 'hovering the ' + k + ' of ' + year + ' where it is used highlights where it is calculated').toHaveClass(/source-highlight/);
        await page.mouse.move(0, 0);
      }
    }
    if (totalVal > 0) {
      await cell('total', 'y').scrollIntoViewIfNeeded();
      await cell('total', 'y').hover();
      await expect(cell('total', 'w'), 'hovering the total cost highlights it in the average duration row').toHaveClass(/source-highlight/);
      await page.mouse.move(0, 0);
      await cell('total', 'w').hover();
      await expect(cell('total', 'y'), 'hovering the total cost in the average duration row highlights where it is calculated').toHaveClass(/source-highlight/);
      await page.mouse.move(0, 0);
    }
    // Within the rows of a year, the Quantity named in the Cost formula highlights its row.
    await rowOf('ycost-' + years[0]).locator('.formula-var[data-source="yqty-' + years[0] + '"]').hover();
    await expect(list.locator('[data-row-id="yqty-' + years[0] + '"]')).toHaveClass(/source-highlight/);
    await page.mouse.move(0, 0);

    // Links to the calculations: LMI, P+I per TIPS, the Pre-ladder credit, and the Modified Duration to the derivation of the yield, coupon and duration.
    const nested = page.locator('#shared-popup-l3');
    const year = isGap ? gap[0] : years[0];
    const qrow = rowOf('yqty-' + year);
    const amounts = dollarAmounts(await qrow.locator('td').nth(1).locator('div').nth(1).innerText());
    await qrow.locator('.drill-l3[data-l3="' + pre + 'lmi-' + year + '"]').click();
    await expect(nested).toBeVisible();
    await expect(nested).toContainText('Later Maturity Interest (LMI)');
    expect(moneyOf((await nested.innerText()).match(/Later Maturity Interest \(LMI\)\s+(\$[\d,]+)\s*$/m)[1]), 'the LMI drill reaches the LMI in the Quantity row').toBe(amounts[1]);
    await qrow.locator('.drill-l3[data-l3="' + pre + 'pi-' + year + '"]').click();
    await expect(nested).toContainText('P+I per synthetic TIPS');
    expect(moneyOf((await nested.innerText()).match(/P\+I per synthetic TIPS\s+(\$[\d,.]+)\s*$/m)[1]), 'the P+I drill reaches the P+I per TIPS in the Quantity row').toBe(amounts[amounts.length - 1]);
    if (isGap && pli) {
      await qrow.locator('.drill-l3[data-l3^="plcpool:"]').click();
      await expect(nested).toContainText('Total Pre-Ladder Interest');
      expect(moneyOf((await nested.innerText()).match(/Applied to this year[\s\S]*?(\$[\d,]+)\s*$/m)[1])).toBe(amounts[2]);
    }
    expect(await rowOf('ycpt-' + year).locator('.drill-l3').count(), 'the Price is plain text: the Cost per TIPS row has no link').toBe(0);
    await nested.locator('#sp-close').click();
    await expect(nested).toBeHidden();
    await rowOf('ydur-' + year).locator('span.drill-l3').click();
    await expect(nested, 'the Modified Duration opens the derivation of the yield, coupon and duration').toContainText(isGap ? 'Yield Interpolation' : 'Anchor Yield');
    await expect(nested).toContainText('Synthetic Coupon');
    const derivation = await nested.innerText();
    expect(derivation, 'the derivation shows the duration only, as before').not.toMatch(/Cost per TIPS|Quantity/);

    // The Modified Duration number and the rest of its row open that same derivation, each once. The derivation is closed first, so
    // that a click that did nothing could not pass for one that opened it.
    await page.evaluate(() => {
      window.__l3Opens = 0;
      new MutationObserver(recs => { window.__l3Opens += recs.length; })
        .observe(document.querySelector('#shared-popup-l3 .sp-title'), { childList: true });
    });
    const yrow = rowOf('ydur-' + year);
    const opens = () => page.evaluate(() => window.__l3Opens);
    for (const [what, target] of [
      ['the Modified Duration number', yrow.locator('span.drill-l3')],
      ['the year label', yrow.locator('td').nth(0)],
      ['the words Modified Duration', yrow.locator('td').nth(1)],
    ]) {
      await nested.locator('#sp-close').click();
      await expect(nested).toBeHidden();
      const before = await opens();
      await target.click();
      await expect(nested, what + ' opens the derivation').toContainText(isGap ? 'Yield Interpolation' : 'Anchor Yield');
      expect(await nested.innerText(), what + ' opens the same derivation as the Modified Duration number').toBe(derivation);
      await expect(list, 'the list stays open under the derivation').toBeVisible();
      await page.waitForTimeout(150);
      expect((await opens()) - before, what + ' opens the derivation once').toBe(1);
    }
    await nested.locator('#sp-close').click();
    await expect(nested).toBeHidden();
    await page.mouse.move(0, 0);
    await yrow.locator('td').nth(0).hover();
    await expect(yrow, 'hovering the row gives the hover feedback of the other clickable rows').toHaveCSS('background-color', 'rgb(232, 245, 245)');

    // The Amount popup of each year shows the same Quantity.
    await page.keyboard.press('Escape');
    for (const [y, qtyVal] of qtyByYear) {
      await page.locator('#build-table tr.fy-group-header[data-fy="' + y + '"] td.drillable[data-col="yearAmount"]').click();
      await expect(page.locator('#drill-overlay')).toBeVisible({ timeout: wait(4_000) });
      const amountQty = moneyOf(await page.locator('#drill-content tr', { hasText: 'Quantity' }).first().locator('td').last().innerText());
      expect(amountQty, kind + ' ' + y + ': the Amount popup and the list show the same Quantity').toBe(qtyVal);
      await page.locator('#drill-close').click();
    }
  });
}

// ── Holdings import: a CUSIP absent from TIPS Market Data is skipped and named in #status (4.2.1) ──
test('plain file with one unknown CUSIP shows the skipped CUSIP message in #status', async ({ page }) => {
  const known = readFileSync(HOLDINGS_PATH, 'utf8').split(/\r?\n/)[1].split(',')[0];
  const csv = `cusip,qty\n${known},5\nZZZZZZZZ9,7\n`;
  await page.locator('#holdings-file').setInputFiles({ name: 'unknown-cusip.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  // The DARA / Available Cash notices a plain file also raises stay; the skipped message is its own last row.
  await expect(page.locator('#status > div').last()).toHaveText('1 CUSIP(s) not in TIPS Market Data skipped: ZZZZZZZZ9', { timeout: wait(4_000) });
  await expect(page.locator('#status')).not.toHaveClass(/error/);
});

// ── Index Ratio decimals in drills (4.5.2 §Index Ratio decimals in drills) ──────
// Nine decimals where the Index Ratio feeds Cost per TIPS or sale proceeds (unrounded);
// five where it feeds Inflation-Adjusted Principal per TIPS, a coupon, a principal payment or Accrued Interest (Treasury's rule). Each row must
// reproduce its result from the numbers shown.
async function labelValueRows(scope) {
  return scope.locator('tr').evaluateAll(trs => trs.map(tr => {
    const tds = [...tr.querySelectorAll('td')];
    return { label: (tds[0]?.childNodes[0]?.textContent ?? '').trim(), value: (tds[tds.length - 1]?.textContent ?? '').trim() };
  }));
}
const valueOf = (rows, label) => rows.find(r => r.label.toLowerCase() === label.toLowerCase())?.value;
const money = s => Number(String(s).replace(/[$,]/g, ''));

test('Index Ratio decimals: a Cost per TIPS drill shows nine decimals and price/100 x ratio x 1,000 reproduces the Cost per TIPS to the cent', async ({ page }) => {
  await loadSample(page);
  await page.locator('#run-btn').click();
  await expect(page.locator('#simple-table tbody tr').first()).toBeVisible({ timeout: wait(4_000) });
  await page.locator('#simple-table tbody tr.fy-group-header').first().click();
  await page.locator('#simple-table tbody td[data-col="costBefore"]').first().click();
  await expect(page.locator('#drill-overlay')).toBeVisible();
  const rows = await labelValueRows(page.locator('#drill-content'));
  const ratio = valueOf(rows, 'Index ratio');
  expect(ratio, 'Index ratio shows nine decimals where it feeds Cost per TIPS').toMatch(/^\d+\.\d{9}$/);
  const price = Number(valueOf(rows, 'Price (unadjusted)'));
  const cost = money(valueOf(rows, 'Cost per TIPS'));
  expect(Math.abs(Math.round(price / 100 * Number(ratio) * 1000 * 100) / 100 - cost), 'price/100 x ratio shown x 1,000 equals the Cost per TIPS shown').toBeLessThan(0.0051);

  // The Index Ratio drill reached from a Cost per TIPS row shows the same nine decimals.
  await page.locator('.drill-l3[data-l3="indexRatio"]').click();
  await expect(page.locator('#shared-popup'), 'the Index Ratio drill shows the ratio of the row it was opened from').toContainText(ratio);
});

test('Index Ratio decimals: a Inflation-Adjusted Principal per TIPS drill shows the payment ratio to five decimals and 1,000 x ratio equals the Inflation-Adjusted Principal per TIPS', async ({ page }) => {
  await loadSample(page);
  await page.locator('#run-btn').click();
  await expect(page.locator('#simple-table tbody tr').first()).toBeVisible({ timeout: wait(4_000) });
  await page.locator('#simple-table tbody tr.fy-group-header').first().click();
  await page.locator('#simple-table tbody td[data-col="qtyAfter"]').first().click();
  await expect(page.locator('#drill-overlay')).toBeVisible();
  const rows = await labelValueRows(page.locator('#drill-content'));
  const ratio = valueOf(rows, 'Index ratio');
  expect(ratio, 'Index ratio shows five decimals where it feeds Inflation-Adjusted Principal per TIPS').toMatch(/^\d+\.\d{5}$/);
  expect((1000 * Number(ratio)).toFixed(2), '1,000 x ratio shown equals the Inflation-Adjusted Principal per TIPS shown').toBe(valueOf(rows, 'Inflation-Adjusted Principal per TIPS'));
  await page.locator('.drill-l3[data-l3="paymentIndexRatio"]').click();
  await expect(page.locator('#shared-popup'), 'the Index Ratio drill shows the ratio of the row it was opened from').toContainText(ratio);
});

test('Index Ratio decimals: a Cash Flow Calendar principal or coupon drill shows the payment ratio to five decimals', async ({ page }) => {
  test.setTimeout(wait(20_000));
  await loadSample(page);
  await expect(page.locator('#cash-flow-btn')).toBeVisible({ timeout: wait(4_000) });
  await page.locator('#cash-flow-btn').click();
  const firstYear = page.locator('#cash-flow-content tr.cf-year-header').first();
  if ((await firstYear.getAttribute('data-expanded')) === 'false') await firstYear.click();
  await page.locator('#cash-flow-content td.cf-date-cell:visible').first().click();
  await page.locator('#shared-popup .cf-event-drill').first().click();
  await expect(page.locator('#shared-popup-l3')).toBeVisible();
  const rows = await labelValueRows(page.locator('#shared-popup-l3'));
  const ratio = valueOf(rows, 'Index ratio');
  expect(ratio).toMatch(/^\d+\.\d{5}$/);
  expect(money(valueOf(rows, 'Inflation-Adjusted Principal per TIPS')), '1,000 x ratio shown equals the Inflation-Adjusted Principal per TIPS shown').toBeCloseTo(1000 * Number(ratio), 2);
});

test('Index Ratio decimals: a Trade Ticket Cost drill shows nine decimals and reproduces the Cost per TIPS', async ({ page }) => {
  await loadSample(page);
  await page.locator('#run-btn').click();
  await expect(page.locator('#simple-table tbody tr').first()).toBeVisible({ timeout: wait(4_000) });
  await page.locator('#trade-ticket-btn').click();
  const cell = page.locator('#trade-ticket-content td.tt-drill[data-tt-key="cost"]').first();
  test.skip(await cell.count() === 0, 'the rebalance recommends no trades');
  await cell.click();
  const rows = await labelValueRows(page.locator('#shared-popup'));
  const ratio = valueOf(rows, 'Index Ratio');
  expect(ratio).toMatch(/^\d+\.\d{9}$/);
  expect(Math.abs(Number(valueOf(rows, 'Price')) / 100 * Number(ratio) * 1000 - money(valueOf(rows, 'Cost per TIPS'))), 'price/100 x ratio shown x 1,000 reproduces the Cost per TIPS to the cent (price shown to three decimals)').toBeLessThan(0.02);
});

// 4.5.2: the popup is the table of TIPS Reference (6.3), in one view with no Ref and Mkt tabs.
test('TIPS Reference popup: shows the shared table, Index Ratio to five decimals, Price x Index Ratio reproduces Adj Price, and another Settlement Date drops the price columns', async ({ page }) => {
  await page.locator('.tips-ref-link').click();
  await expect(page.locator('#tipsref-title')).toHaveText('TIPS Reference');
  await expect(page.locator('#tipsref-overlay button:text-is("Ref"), #tipsref-overlay button:text-is("Mkt")')).toHaveCount(0);
  await expect(page.locator('#tipsref-host .trt-table tbody tr').first()).toBeVisible();
  await expect(page.locator('#tipsref-host .trt-count-text')).toHaveText(/^[0-9]+ of [0-9]+ TIPS$/);
  const headers = await page.locator('#tipsref-host .trt-head th').allTextContents();
  const col = name => headers.findIndex(h => h.trim() === name);
  for (const name of ['CUSIP', 'Maturity', 'Coupon', 'Dated Date', 'Dated Date Ref CPI', 'Price', 'Index Ratio', 'Adj Price', 'Yield', 'SA Yield', 'Term', 'Mac Duration', 'Mod Duration', 'Adj Accrued']) {
    expect(col(name), name + ' column').toBeGreaterThanOrEqual(0);
  }
  const labels = await page.locator('#tipsref-meta .trt-meta-label').allTextContents();
  expect(labels).toEqual(['Price Date', 'Settlement', 'Settlement Ref CPI']);

  const readRows = () => page.locator('#tipsref-host tbody tr').evaluateAll(trs => trs.map(tr => [...tr.cells].map(c => c.textContent.trim())));
  const rows = await readRows();
  let checked = 0;
  for (const cells of rows) {
    const price = cells[col('Price')], ratio = cells[col('Index Ratio')], adj = cells[col('Adj Price')];
    if (price === '—' || adj === '—') continue;
    expect(ratio, cells[0] + ' Index Ratio is shown to five decimals').toMatch(/^[0-9]+[.][0-9]{5}$/);
    // Adj Price uses the Index Ratio not rounded: the ratio shown differs from it by up to 0.000005, and Adj Price is shown to three decimals.
    expect(Math.abs(Number(price) * Number(ratio) - Number(adj)), cells[0] + ' Price x Index Ratio shown reproduces the Adj Price shown').toBeLessThanOrEqual(Number(price) * 0.000005 + 0.001);
    checked++;
  }
  expect(checked, 'some TIPS has a Price').toBeGreaterThan(0);

  // Qty defaults to 1 and scales Adj Accrued and Cost: Cost = Qty x 1,000 x Adj Price / 100 + Adj Accrued.
  const priced = rows.findIndex(c => c[col('Adj Price')] !== '—' && c[col('Adj Accrued')] !== '—');
  expect(priced, 'a TIPS with a price and accrued interest').toBeGreaterThanOrEqual(0);
  const qtyInput = page.locator('#tipsref-host tbody tr').nth(priced).locator('input.trt-qty');
  await expect(qtyInput).toHaveValue('1');
  const accrued1 = Number(rows[priced][col('Adj Accrued')].replace(/,/g, ''));
  await qtyInput.fill('10');
  const after = (await readRows())[priced];
  expect(Math.abs(Number(after[col('Adj Accrued')].replace(/,/g, '')) - 10 * accrued1)).toBeLessThanOrEqual(0.06);
  const expectedCost = 10 * 1000 * Number(after[col('Adj Price')].replace(/,/g, '')) / 100 + Number(after[col('Adj Accrued')].replace(/,/g, ''));
  expect(Math.abs(Number(after[col('Cost')].replace(/,/g, '')) - expectedCost)).toBeLessThanOrEqual(0.12);
  await qtyInput.fill('1');

  // The export states the header figures above the column headers, each value in the Maturity column (6.4).
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator('#tipsref-export').click()]);
  const csv = (readFileSync(await download.path(), 'utf8')).split('\n');
  const meta = page.locator('#tipsref-meta');
  expect(csv.slice(0, 3)).toEqual([
    'Price Date,' + await meta.locator('.trt-price-date .trt-meta-val').textContent(),
    'Settlement Date,' + await meta.locator('.trt-picker').inputValue(),
    'Settlement Ref CPI,' + await meta.locator('.trt-settlement-ref-cpi').textContent(),
  ]);
  expect(csv[3].split(',').slice(0, 2)).toEqual(['CUSIP', 'Maturity']);

  // Another Settlement Date recalculates the figures that need no price and drops the ones that do.

  const picker = page.locator('#tipsref-meta .trt-picker');
  const settlement = await picker.inputValue();
  const earlier = new Date(settlement + 'T12:00:00Z'); earlier.setUTCDate(earlier.getUTCDate() - 20);
  const refCpi = page.locator('#tipsref-meta .trt-settlement-ref-cpi');
  const refCpiBefore = await refCpi.textContent();
  await picker.fill(earlier.toISOString().slice(0, 10));
  await expect(refCpi).not.toHaveText(refCpiBefore);
  const afterHeaders = (await page.locator('#tipsref-host .trt-head th').allTextContents()).map(h => h.trim());
  for (const name of ['Price', 'Adj Price', 'Yield', 'SA Yield', 'Mac Duration', 'Mod Duration']) expect(afterHeaders, name + ' column').not.toContain(name);
  for (const name of ['Index Ratio', 'Term', 'Adj Accrued']) expect(afterHeaders, name + ' column').toContain(name);
  await expect(page.locator('#tipsref-meta .trt-price-date')).toBeHidden();
  await picker.fill(settlement);
  await expect(page.locator('#tipsref-host .trt-head th:text-is("Price")')).toHaveCount(1);
  expect(await readRows()).toEqual(rows);
});

// A funded year's Amount is for the whole year, so its popup is titled by the year and the column name, with no maturity month.
test('Amount popups: a funded year\'s Amount Before and Amount After popups are titled by the year, not by a maturity month', async ({ page }) => {
  await page.locator('#run-btn').click();
  await expect(page.locator('#simple-table')).toBeVisible({ timeout: wait(4_000) });
  const row = page.locator('#simple-table tr.fy-group-header').first();
  const year = await row.getAttribute('data-fy');
  for (const [key, label] of [['amtBefore', 'Amount Before'], ['amtAfter', 'Amount After']]) {
    await row.locator(`td[data-col="${key}"]`).click();
    await expect(page.locator('#drill-title')).toHaveText(`${year} \u2014 ${label}`);
    await page.locator('#drill-close').click();
  }
});

test('Rebalance waits for the DARA of holdings with no DARA Plan to be confirmed', async ({ page }) => {
  await page.locator('#holdings-file').setInputFiles(HOLDINGS_PATH);
  await expect(page.locator('#confirm-dara-btn')).toBeVisible();
  await page.locator('#run-btn').click();
  await expect(page.locator('#status')).toContainText('Confirm the DARA first');
  await page.locator('#confirm-dara-btn').click();
  await expect(page.locator('#confirm-dara-btn')).toBeHidden();
  await page.locator('#run-btn').click();
  await expect(page.locator('#net-cash-inline')).toBeVisible({ timeout: wait(4_000) });
});

test('Explore: the preview of the next January TIPS rebalances the holdings on its issue date and gives a Simulated Trade Ticket', { tag: '@SampleHoldings' }, async ({ page }) => {
  await loadSample(page);
  const today = await page.locator('#info-source').innerText();
  const year = (await gapYears(page))[0];
  // Auction results as before the announcement, then with the announced auction of the new TIPS.
  let auctions = 'cusip,maturity_date,inflation_protected\n';
  await page.route('**/Treasuries/Auctions.csv', r => r.fulfill({ body: auctions, contentType: 'text/csv' }));
  await page.locator('.tab-btn[data-mode="explore"]').click();
  // Explore opens on the preview, its first choice.
  const chip = page.locator('.explore-chip').first();
  await expect(chip).toContainText(`Jan ${year} issued`);
  await expect(chip).toHaveClass(/selected/);
  await page.locator('.explore-chip[data-key="today"]').click();
  await expect(page.locator('#info-source')).toHaveText(today);
  await chip.click();
  await expect(page.locator('#info-source')).toContainText(`/${year - 10}`);
  await expect(page.locator('#output')).toContainText('NOT ISSUED');
  await page.locator('#trade-ticket-btn').click();
  await expect(page.locator('#trade-ticket-title')).toHaveText('Simulated Trade Ticket');
  await expect(page.locator('#trade-ticket-content')).toContainText('NOT ISSUED');
  await expect(page.locator('#trade-ticket-copy')).toBeHidden();
  await page.locator('#trade-ticket-close').click();
  await page.locator('.tab-btn[data-mode="rebalance"]').click();
  await expect(page.locator('#info-source')).toHaveText(today);
  await expect(page.locator('#output')).not.toContainText('NOT ISSUED');

  // Once the auction is announced, the preview shows its CUSIP (read once per page load).
  auctions += `91282CZZ9,${year}-01-15,Yes\n`;
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-startup-loaded', 'true', { timeout: wait(4_000) });
  await loadSample(page);
  await page.locator('.tab-btn[data-mode="explore"]').click();
  await expect(page.locator('#output')).toContainText('91282CZZ9');
  await expect(page.locator('#output')).not.toContainText('NOT ISSUED');
});

test('Explore preview under Select maturities keeps the DARA of the year of the new TIPS', { tag: '@SampleHoldings' }, async ({ page }) => {
  await page.route('**/Treasuries/Auctions.csv', r => r.fulfill({ body: 'cusip,maturity_date,inflation_protected\n', contentType: 'text/csv' }));
  await loadSample(page);
  const year = (await gapYears(page))[0];
  // A plan with picks on both sides of the year, and none in it: it has no maturity to pick today.
  const plan = `#fundedYear,dara\n${year - 1},40000\n${year},40000\n${year + 3},40000\n#params,maturityPref=select,maturityPicks=${year - 1}:91282CPU9;${year + 3}:912810QF8\n`;
  await page.locator('#dara-plan-import-file').setInputFiles({ name: 'plan.csv', mimeType: 'text/csv', buffer: Buffer.from(plan) });
  await expect(page.locator('#build-maturity')).toHaveValue('select');
  await page.locator('.tab-btn[data-mode="explore"]').click();
  const row = page.locator('#output tr').filter({ hasText: new RegExp(`^\\W*${year}`) }).first();
  await expect.poll(async () => Number(await row.locator('input').inputValue())).toBeGreaterThan(30000);
  await expect(page.locator('#output')).toContainText('NOT ISSUED');
});
