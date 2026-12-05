import { test, expect } from '@playwright/test';

// Every fetch the page makes is mocked.
const AUCTIONS_CSV = [
  'cusip,security_type,security_term,comp_auction_close_date,issue_date,maturity_date,inflation_protected,high_yield',
  ...Array.from({ length: 80 }, (_, i) =>
    `TIPS${String(i).padStart(4, '0')},Note,${i % 2 ? '5-Year' : '10-Year'},2026-07-16,2026-07-31,2036-07-15,Yes,1.900`),
  'BILL0001,Bill,4-Week,2026-10-08,2026-10-13,2026-11-10,No,',
  'BILL0002,Bill,8-Week,2026-10-08,2026-10-13,2026-12-08,No,',
].join('\n') + '\n';

test.beforeEach(async ({ page }) => {
  await page.route('**/Auctions.csv', r => r.fulfill({ status: 200, contentType: 'text/csv', body: AUCTIONS_CSV }));
  await page.route('**/upcoming_auctions**', r => r.fulfill({ status: 200, contentType: 'text/csv', body: 'cusip\n' }));
  await page.route('**/Tentative-Auction-Schedule.xml', r => r.fulfill({ status: 200, contentType: 'application/xml', body: '<AuctionCalendar/>' }));
  await page.goto('/TreasuryAuctions/');
  await expect(page.locator('#status')).toContainText('Updated:');
});

const view = (page, v) => page.locator(`.view-btn[data-view="${v}"]`).click();
const header = (page, f) => page.locator(`#mainThead th[data-field="${f}"]`);
const filter = (page, f) => page.locator(`#mainThead .filter-input[data-field="${f}"]`);
const rows = page => page.locator('#mainTbody tr');

test('each view keeps its filters, sort, date ranges, widths and column search', async ({ page }) => {
  await view(page, 'tips');
  await filter(page, 'security_term').fill('10-Year');
  await expect(rows(page)).toHaveCount(40);
  await header(page, 'cusip').click();
  await header(page, 'cusip').click();
  await page.locator('#mainThead .range-toggle[data-field="issue_date"]').click();
  await page.locator('#rangeFrom').fill('2026-07-01');
  await page.locator('#rangeDoneBtn').click();
  await header(page, 'cusip').locator('.resizer').hover();
  await page.mouse.down();
  await page.mouse.move(400, 100);
  await page.mouse.up();
  const width = await header(page, 'cusip').evaluate(e => e.style.width);
  expect(width).not.toBe('');
  await page.locator('#colSearch').fill('yield');

  await view(page, 'bills');
  await expect(rows(page)).toHaveCount(2);
  await expect(filter(page, 'security_term')).toHaveValue('');
  await expect(header(page, 'cusip')).not.toHaveClass(/sort-/);
  await expect(page.locator('#mainThead .range-toggle.active')).toHaveCount(0);
  await expect(page.locator('#colSearch')).toHaveValue('');
  expect(await header(page, 'cusip').evaluate(e => e.style.width)).toBe('');

  await view(page, 'tips');
  await expect(rows(page)).toHaveCount(40);
  await expect(filter(page, 'security_term')).toHaveValue('10-Year');
  await expect(header(page, 'cusip')).toHaveClass(/sort-desc/);
  await expect(page.locator('#mainThead .range-toggle[data-field="issue_date"]')).toHaveClass(/active/);
  await expect(page.locator('#colSearch')).toHaveValue('yield');
  expect(await header(page, 'cusip').evaluate(e => e.style.width)).toBe(width);
});

test('Clear Filters empties the selected view only', async ({ page }) => {
  await view(page, 'tips');
  await filter(page, 'security_term').fill('10-Year');
  await view(page, 'bills');
  await filter(page, 'security_term').fill('8-Week');
  await expect(rows(page)).toHaveCount(1);
  await page.locator('#clearFiltersBtn').click();
  await expect(rows(page)).toHaveCount(2);
  await view(page, 'tips');
  await expect(rows(page)).toHaveCount(40);
});

test('each view keeps its scroll position, also across tabs', async ({ page }) => {
  const wrap = page.locator('#tableWrap');
  const top = () => wrap.evaluate(e => e.scrollTop);
  await view(page, 'tips');
  await wrap.evaluate(e => { e.scrollTop = 300; });
  await view(page, 'bills');
  expect(await top()).toBe(0);
  await view(page, 'tips');
  expect(await top()).toBe(300);
  await page.locator('.tab-btn[data-tab="upcoming"]').click();
  await page.locator('.tab-btn[data-tab="historical"]').click();
  expect(await top()).toBe(300);
});
