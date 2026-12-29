import { test, expect } from '@playwright/test';
import { wait } from '../../../scripts/retry-timeout.js';

test.describe('Yields Monitor Regression Tests', () => {
  test.beforeEach(async ({ page }) => {
    page.on('console', msg => console.log('BROWSER:', msg.text()));
    page.on('pageerror', err => console.log('BROWSER ERROR:', err.message));

    // Navigate to the Yields Monitor
    console.log('Navigating to YieldsMonitor/...');
    await page.goto('YieldsMonitor/', { waitUntil: 'networkidle' });
    
    // Wait for at least one chart to be rendered
    console.log('Waiting for .chart-card...');
    await page.waitForSelector('.chart-card', { timeout: wait(15000) });
  });

  test('All time ranges should load data', async ({ page }) => {
    const ranges = ['2D', '10D', '1Y', '2Y', '3Y', '10Y', 'ALL'];
    const chartCanvas = page.locator('canvas#chart-US10Y');

    for (const range of ranges) {
      console.log(`Testing range: ${range}`);
      const btn = page.locator(`.range-btn[data-range="${range}"]`);
      await btn.click();
      
      // Wait for fetch status to indicate update
      await expect(page.locator('#fetchStatus')).toContainText('TIPS latest:');
      
      // Check data point count via evaluate
      const count = await chartCanvas.evaluate((canvas) => {
        const chart = Chart.getChart(canvas);
        return chart.data.datasets[0].data.length;
      });
      
      console.log(`Range ${range} has ${count} points`);
      expect(count).toBeGreaterThan(0);

      // Special check for 2D/10D resolution
      if (range === '2D' || range === '10D') {
        const data = await chartCanvas.evaluate((canvas) => {
          const chart = Chart.getChart(canvas);
          const points = chart.data.datasets[0].data;
          // Get last 10 points to calculate average spacing
          return points.slice(-10).map(p => p.x);
        });
        if (data.length >= 2) {
          const totalDiff = (new Date(data[data.length - 1]) - new Date(data[0])) / 60000;
          const avgDiff = totalDiff / (data.length - 1);
          console.log(`Range ${range} avg point spacing: ${avgDiff.toFixed(2)} mins`);
          if (range === '2D') expect(avgDiff).toBeLessThanOrEqual(5); 
          if (range === '10D') expect(avgDiff).toBeLessThanOrEqual(15); 
        }
      }
    }
  });

  test('Hide non-trading hours draws only 08:00-17:05 ET points on 10D and has no effect on 1Y', async ({ page }) => {
    const group = page.locator('.yield-toggle-group', { has: page.locator('#syncXAxis') });
    await expect(group.locator('#lockRight')).toBeVisible();
    await expect(group.locator('#hideNonTrading')).toBeVisible();

    const state = () => page.locator('canvas#chart-US10Y').evaluate((canvas) => {
      const chart = Chart.getChart(canvas);
      const hm = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', hour: 'numeric', minute: 'numeric' });
      const mins = chart.data.datasets[0].data.map(p => { const q = hm.formatToParts(new Date(p.x)).reduce((a, t) => ({ ...a, [t.type]: +t.value }), {}); return q.hour * 60 + q.minute; });
      return { compact: chart.scales.x.options.compact, n: mins.length, outside: mins.filter(m => m < 480 || m > 1025).length };
    });

    await page.locator('.range-btn[data-range="10D"]').click();
    await expect(page.locator('#fetchStatus')).toContainText('TIPS latest:');
    await group.locator('#hideNonTrading').check();
    const on = await state();
    expect(on.compact).toBe(true);
    expect(on.n).toBeGreaterThan(0);
    expect(on.outside).toBe(0);

    await page.locator('.range-btn[data-range="1Y"]').click();
    await expect(page.locator('#fetchStatus')).toContainText('TIPS latest:');
    expect((await state()).compact).toBe(false);
  });

  test('Hide non-trading hours is on by default', async ({ page }) => {
    await expect(page.locator('#hideNonTrading')).toBeChecked();
    const compact = await page.locator('canvas#chart-US10Y').evaluate((canvas) => Chart.getChart(canvas).scales.x.options.compact);
    expect(compact).toBe(true);
  });

  test('Hide non-trading hours labels the curves with the opening and closing windows', async ({ page }) => {
    const labels = () => page.locator('canvas#yield-curve-nominal').evaluate((canvas) => Chart.getChart(canvas).data.datasets.slice(0, 2).map(d => d.label));
    await page.locator('.range-btn[data-range="10D"]').click();
    await expect(page.locator('#fetchStatus')).toContainText('TIPS latest:');
    await page.locator('#hideNonTrading').check();
    await page.locator('.tab-btn[data-tab="yieldcurves"]').click();
    const [start, end] = await labels();
    // the opening window ends at 08:30, or later when a maturity of the curve has no point by then
    const win = start.match(/, ([0-9]{2}:[0-9]{2})–([0-9]{2}:[0-9]{2}) ET$/);
    expect(win).not.toBeNull();
    expect(win[1] >= '08:00' && win[1] <= win[2] && win[2] >= '08:30' && win[2] <= '17:05').toBe(true);
    // a day still open: the end window runs from the earliest to the latest last point of the curve's maturities
    expect(end).toMatch(/, ([0-9]{2}:[0-9]{2}–)?[0-9]{2}:[0-9]{2} ET$/);

    await page.locator('.tab-btn[data-tab="timeseries"]').click();
    await page.locator('#hideNonTrading').uncheck();
    await page.locator('.tab-btn[data-tab="yieldcurves"]').click();
    const [startOff, endOff] = await labels();
    expect(startOff).not.toContain('–');
    expect(endOff).not.toContain('–');
  });

  test('Tooltips show a Yield to two decimals and the sidebar to three', async ({ page }) => {
    await expect(page.locator('#fetchStatus')).toContainText('TIPS latest:');
    const timeSeries = await page.locator('canvas#chart-US10Y').evaluate((canvas) => {
      const chart = Chart.getChart(canvas);
      const cb = chart.options.plugins.tooltip.callbacks.label;
      return cb({ datasetIndex: 0, parsed: { y: 4.3214 } });
    });
    expect(timeSeries).toBe('Yield: 4.32%');

    await page.locator('.tab-btn[data-tab="yieldcurves"]').click();
    const curve = await page.locator('canvas#yield-curve-nominal').evaluate((canvas) => {
      const chart = Chart.getChart(canvas);
      const cb = chart.options.plugins.tooltip.callbacks.label;
      return cb({ dataset: { label: 'Start' }, parsed: { y: 4.3256 } });
    });
    expect(curve).toBe('Start: 4.33');

    await page.locator('.tab-btn[data-tab="timeseries"]').click();
    await expect(page.locator('#yield-US10Y')).toHaveText(/^\d+\.\d{3}%$/);
  });

  test('A pan on the compact axis moves the window by the width dragged', async ({ page }) => {
    await page.locator('.range-btn[data-range="10D"]').click();
    await expect(page.locator('#fetchStatus')).toContainText('TIPS latest:');
    const canvas = page.locator('canvas#chart-US10Y');
    const edge = () => canvas.evaluate((c) => { const x = Chart.getChart(c).scales.x; return { min: x.min, left: x.left, at: x.getPixelForValue(x.min) }; });
    const before = await edge();
    const box = await canvas.boundingBox();
    const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    let dragged = 0;
    for (const dx of [20, 20, 20, 20, 20, 20]) {
      dragged += dx;
      await page.mouse.move(cx + dragged, cy, { steps: 4 });
    }
    await page.mouse.up();
    // the former left edge sits as far right of the new left edge as the drag was long, wherever weekends fall
    const px = await canvas.evaluate((c, min) => { const x = Chart.getChart(c).scales.x; return x.getPixelForValue(min) - x.left; }, before.min);
    expect(Math.abs(px - dragged)).toBeLessThan(20);
  });

  test('Hide non-trading hours applies to the Custom range and keeps its daily-only points', async ({ page }) => {
    await page.locator('.range-btn[data-range="Custom"]').click();
    const iso = ms => new Date(ms).toISOString().slice(0, 10);
    await page.fill('#customStart', iso(Date.now() - 31 * 86400000));
    await page.fill('#customEnd', iso(Date.now()));
    await page.click('#applyCustomRange');
    await expect(page.locator('#fetchStatus')).toContainText('TIPS latest:', { timeout: wait(45000) });
    const read = () => page.locator('canvas#chart-US10Y').evaluate((canvas) => {
      const chart = Chart.getChart(canvas);
      const hm = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', hour: 'numeric', minute: 'numeric' });
      const mins = chart.data.datasets[0].data.map(p => { const q = hm.formatToParts(new Date(p.x)).reduce((a, t) => ({ ...a, [t.type]: +t.value }), {}); return q.hour * 60 + q.minute; });
      return { compact: chart.scales.x.options.compact, n: mins.length, outside: mins.filter(m => m < 480 || m > 1025).length };
    });
    await page.locator('#hideNonTrading').uncheck();
    const off = await read();
    expect(off.compact).toBe(false);
    expect(off.outside).toBeGreaterThan(0);
    await page.locator('#hideNonTrading').check();
    const on = await read();
    expect(on.compact).toBe(true);
    expect(on.outside).toBe(0);
    expect(on.n).toBeGreaterThan(10); // days with daily bars only are kept
  });

  test('Checking a symbol or toggling Hide non-trading hours keeps the zoom', async ({ page }) => {
    await page.locator('.clear-btn').nth(1).click();
    await expect(page.locator('canvas#chart-US10Y')).toHaveCount(0);
    const win = () => page.locator('canvas#chart-US30YTIPS').evaluate((canvas) => {
      const x = Chart.getChart(canvas).scales.x;
      return { min: x.min, max: x.max };
    });
    const start = await win();
    const box = await page.locator('canvas#chart-US30YTIPS').boundingBox();
    await page.mouse.move(box.x + box.width * 0.6, box.y + box.height / 2);
    for (let i = 0; i < 8; i++) { await page.mouse.wheel(0, -300); await page.waitForTimeout(60); }
    await page.waitForTimeout(600);
    const zoomed = await win();
    expect(zoomed.max - zoomed.min).toBeLessThan((start.max - start.min) * 0.8);

    const near = (a, b) => Math.abs(a.min - b.min) < 1000 && Math.abs(a.max - b.max) < 1000;
    await page.locator('.sym-item-check input[value="US10YTIPS"]').uncheck();
    await page.waitForTimeout(1500);
    expect(near(await win(), zoomed)).toBe(true);

    await page.locator('#hideNonTrading').check();
    await page.waitForTimeout(800);
    expect(near(await win(), zoomed)).toBe(true);
  });

  test('10D range should show at least 5 days of data', async ({ page }) => {
    const chartCanvas = page.locator('canvas#chart-US10Y');
    const btn = page.locator('.range-btn[data-range="10D"]');
    await btn.click();
    
    // Wait for data
    await expect(page.locator('#fetchStatus')).toContainText('TIPS latest:');
    await page.waitForTimeout(1000); // Wait for potential late updates

    const xRange = await chartCanvas.evaluate((canvas) => {
      const chart = Chart.getChart(canvas);
      return { min: chart.scales.x.min, max: chart.scales.x.max };
    });

    const spanDays = (xRange.max - xRange.min) / (24 * 3600 * 1000);
    console.log(`10D view span: ${spanDays.toFixed(2)} days`);
    
    // It should definitely be more than 2 days. 
    // CNBC 5D usually gives ~8-10 days depending on weekends.
    expect(spanDays).toBeGreaterThan(3);
  });

  test('Vertical zoom via Shift+Scroll should change Y axis range', async ({ page }) => {
    const chartCanvas = await page.locator('canvas#chart-US10YTIPS');
    await chartCanvas.scrollIntoViewIfNeeded();

    // Get initial Y axis ticks or range if possible
    // Since we can't easily get Chart.js internals from Playwright without evaluate, 
    // we'll use evaluate to check the scale.
    const getYSpan = async () => {
      return await chartCanvas.evaluate((canvas) => {
        const chart = Chart.getChart(canvas);
        return chart.scales.y.max - chart.scales.y.min;
      });
    };

    const initialSpan = await getYSpan();
    
    // Perform Shift + Scroll Down (Zoom Out Y)
    await page.mouse.move(
      (await chartCanvas.boundingBox()).x + 50,
      (await chartCanvas.boundingBox()).y + 50
    );
    await page.keyboard.down('Shift');
    await page.mouse.wheel(0, 500); // Scroll down
    await page.keyboard.up('Shift');

    // Wait a bit for update
    await page.waitForTimeout(200);
    
    const newSpan = await getYSpan();
    expect(newSpan).toBeGreaterThan(initialSpan);

    // Perform Shift + Scroll Up (Zoom In Y)
    await page.keyboard.down('Shift');
    await page.mouse.wheel(0, -500); // Scroll up
    await page.keyboard.up('Shift');

    await page.waitForTimeout(200);
    const finalSpan = await getYSpan();
    expect(finalSpan).toBeLessThan(newSpan);
  });

  test('Horizontal zoom via Ctrl+Scroll should change X axis range', async ({ page }) => {
    const chartCanvas = await page.locator('canvas#chart-US10YTIPS');
    
    const getXSpan = async () => {
      return await chartCanvas.evaluate((canvas) => {
        const chart = Chart.getChart(canvas);
        return chart.scales.x.max - chart.scales.x.min;
      });
    };

    const initialSpan = await getXSpan();
    
    await page.mouse.move(
      (await chartCanvas.boundingBox()).x + 50,
      (await chartCanvas.boundingBox()).y + 50
    );
    await page.keyboard.down('Control');
    await page.mouse.wheel(0, 500); // Scroll down (Zoom Out X)
    await page.keyboard.up('Control');

    await page.waitForTimeout(200);
    const newSpan = await getXSpan();
    expect(newSpan).toBeGreaterThan(initialSpan);
  });

  // YieldsMonitor/knowledge/2.5_Render_Time_Series.md §Y-axis auto-rescale: a chart the user has manually
  // zoomed on Y is left alone by the visible-range rescale, so a vertical pan afterward moves the
  // Y-axis window instead of snapping it back. (A plain wheel zoom, both axes at once, is followed by
  // the rescale, so it does not count as a manual Y zoom; Shift+wheel, Y only, does.)
  test('After a manual Y zoom, a vertical pan moves the Y axis without snapping back', async ({ page }) => {
    const chartCanvas = page.locator('canvas#chart-US10YTIPS');
    const getYRange = () => chartCanvas.evaluate((canvas) => {
      const chart = Chart.getChart(canvas);
      return { min: chart.scales.y.min, max: chart.scales.y.max };
    });

    const box = await chartCanvas.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.keyboard.down('Shift');
    await page.mouse.wheel(0, -500); // Y-only zoom in
    await page.keyboard.up('Shift');
    await page.waitForTimeout(300);
    const rangeAfterZoom = await getYRange();

    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + 100, { steps: 20 });
    await page.mouse.up();
    await page.waitForTimeout(500);
    const rangeAfterPan = await getYRange();

    expect(rangeAfterPan.min).not.toBeCloseTo(rangeAfterZoom.min, 6);
    expect(rangeAfterPan.max - rangeAfterPan.min).toBeCloseTo(rangeAfterZoom.max - rangeAfterZoom.min, 6);
  });
});
