// Treasury Yields Monitor - app.js
import { handleChartKeydown, setupAxisWheelZoom, snapYBounds, snapYAfterZoom, applyLockRight } from '../../shared/src/chart-keys.js';
import { applyXTimeUnit } from '../../shared/src/chart-time-axis.js';
import { priceFromYield } from '../../shared/src/bond-math.js';
import { saYieldsFromTipsYields } from '../../shared/src/sa-yields.js';
import { parseCsv } from '../../shared/src/csv.js';
import { localDate, toIsoDate, nextBusinessDay, parseHolidaySet } from '../../shared/src/settlement.js';
import { resolveTipsBond } from './cnbc-rollover-log.js';
import { layerCustomSeries, archiveDatesToRead, customBounds, showMarkers, countVisible, DATE_ONLY_RANGES } from './custom-series.js';
import { parseRatesCsv, ratesAsNumbers } from '../../shared/src/cmt-rates.js';
import { createTradingTimeScale, tradingGapPlugin, inTradingSession, toTradingTime, fromTradingTime, toCalendarScaledTime, setHolidays } from './trading-time.js';

Chart.register(createTradingTimeScale(Chart));

const AVAILABLE_SYMBOLS = {
  // TIPS
  'US1YTIPS': '1-Year TIPS',
  'US2YTIPS': '2-Year TIPS',
  'US5YTIPS': '5-Year TIPS',
  'US10YTIPS': '10-Year TIPS',
  'US30YTIPS': '30-Year TIPS',
  // Nominal Treasuries
  'US1M': '1-Month',
  'US2M': '2-Month',
  'US3M': '3-Month', 'US6M': '6-Month', 'US1Y': '1-Year', 'US2Y': '2-Year', 'US5Y': '5-Year', 'US10Y': '10-Year', 'US30Y': '30-Year'
};

const MATURITY_ORDER = {
  'US1M': 1, 'US2M': 2, 'US3M': 3, 'US6M': 4, 'US1Y': 5, 'US2Y': 6, 'US5Y': 7, 'US10Y': 8, 'US30Y': 9,
  'US1YTIPS': 5, 'US2YTIPS': 6, 'US5YTIPS': 7, 'US10YTIPS': 8, 'US30YTIPS': 9
};

const COLORS = [
  '#1a56db', '#dc2626', '#16a34a', '#d97706', '#9333ea', '#0891b2', '#be123c',
  '#4f46e5', '#db2777', '#059669', '#ea580c', '#7c3aed', '#0284c7', '#e11d48'
];

const SA_COLOR = '#f59e0b'; // fixed accent for the SA overlay line, distinct from every raw-line color
const CMT_COLOR = '#0d9488'; // fixed accent for the CMT line, distinct from the SA color and every raw-line color
// The column of CMT rates (S24) of each nominal symbol and of R-CMT rates (S25) of each TIPS symbol
// (knowledge/2.1_Assemble_Range_Data.md, 2.1.5). US1YTIPS and US2YTIPS have none.
const CMT_COLUMN = { US1M: '1 Mo', US2M: '2 Mo', US3M: '3 Mo', US6M: '6 Mo', US1Y: '1 Yr', US2Y: '2 Yr', US5Y: '5 Yr', US10Y: '10 Yr', US30Y: '30 Yr' };
const RCMT_COLUMN = { US5YTIPS: '5 Yr', US10YTIPS: '10 Yr', US30YTIPS: '30 Yr' };
const columnOf = sym => (sym.endsWith('TIPS') ? RCMT_COLUMN : CMT_COLUMN)[sym];
const CMT_URL = 'https://pub-ba11062b177640459f72e0a88d0261ae.r2.dev/Treasuries/CmtRates.csv';
const RCMT_URL = 'https://pub-ba11062b177640459f72e0a88d0261ae.r2.dev/TIPS/RCmtRates.csv';
let showMarket = true;
let showCmt = false;
let cmtByDate = null;   // CMT rates (S24): 'YYYY-MM-DD' -> { date, rates }, once read
let rcmtByDate = null;  // R-CMT rates (S25)
let cmtPromise = null;

// Yield Curves / BEI charts plot by maturity (a categorical axis, not time), so a missing
// maturity (e.g. 5Y unresolved on a historical date) reads better as a lighter connector
// between its neighbors than as a hard break — that's a real reader aid for the past-date
// case this is meant for, not a claim that the missing maturity's own value is known. Segment
// styling only lightens the segment(s) touching a skipped (null) point; spanGaps: true is
// required alongside it or Chart.js won't draw a segment across a null point at all.
function hexToRgba(hex, alpha) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}
function gapSegmentStyle(hex) {
  const lightened = hexToRgba(hex, 0.35);
  return { borderColor: ctx => (ctx.p0.skip || ctx.p1.skip) ? lightened : undefined };
}

const TIME_RANGE_MAP = {
  '2D': '1D',
  '10D': '5D',
  '1Y': '1M',
  '2Y': '3M',
  '3Y': '6M',
  '10Y': '5Y',
  'ALL': 'ALL'
};

const TIME_RANGES = Object.keys(TIME_RANGE_MAP);

const charts = {};
const liveCache = {};
const historyCache = {};
const rangeData = {};
// The Time Series charts' own series where it differs from rangeData: only a Custom range's
// checked symbols, at the finest resolution available (see fetchCustomChartSeries). The Yield
// Curves and Breakeven Inflation tabs always read rangeData, which holds one value per day.
const chartData = {};
function chartSeries(sym) { return chartData[sym] ?? rangeData[sym]; }
// Tracked separately, not as one combined value: TIPS and Nominal Treasuries can genuinely
// diverge in freshness (e.g. a CNBC outage affecting only TIPS symbols, observed 2026-08-22),
// and a single combined "Latest data" reading would either overclaim freshness for the group
// that's actually current or (if pinned to the stalest group) needlessly undersell the one
// that isn't. See knowledge/2.2_Read_Live_Quotes.md.
let latestDataTimeTips = null;
let latestDataTimeNominal = null;
// sym -> { yield, time, prevClose } from the live CNBC quote service (quote.cnbc.com),
// refreshed on every fetchAllData() run. Sidebar "latest yield" always reads from here
// rather than from the chart-bar feed, since that feed can be frozen/stale (a real CNBC
// outage, e.g. 2026-08-22 and 2026-08-24) while the quote service stays live — same
// reasoning as the "TIPS latest"/"Treasuries latest" status labels already use.
let latestQuotes = {};
const yieldCurveCharts = {}; 
let activeSymbols = new Set(['US10YTIPS', 'US30YTIPS', 'US10Y', 'US30Y']);
let activeRange = '2D';
let activeTab = 'timeseries';
let syncXAxis = true;
let lockRight = false;
let hideNonTrading = true;
// The intraday visual standards and Hide non-trading hours apply to the 2D, 10D and Custom ranges.
function intradayRange() { return activeRange === '2D' || activeRange === '10D' || activeRange === 'Custom'; }
function compactOn() { return hideNonTrading && intradayRange(); }
// Lock Right keeps a window's width in the drawn (trading-hours) width when the axis is compact.
// The span measure for tick units and labels: drawn width on a compact axis, in calendar-day terms.
function unitSpanPos() { return compactOn() ? toCalendarScaledTime : null; }
function lockRightAxis() { return compactOn() ? { toPos: toTradingTime, fromPos: fromTradingTime } : null; }
function plotSeries(series) { return compactOn() && series ? series.filter(p => inTradingSession(+p.x)) : series; }
let customStartDate = null; // Date (ET midnight of start day) | null — inclusive lower bound for Custom range
let customEndDate = null;   // Date (ET midnight of day after end day) | null — exclusive upper bound for Custom range
const xMaxAnchors = {}; // sym -> pinned xMax timestamp (set when data loads)
let isSyncing = false;
let isUpdatingData = false;
const yOverrideSyms = new Set();
const panStartY = {}; // sym -> {min, max} at pan gesture start; cleared on pan end

// Seasonal Adjustment (SA) — see knowledge/1.3.2_Adjust_For_Seasonality.md.
// CNBC's TIPS symbols (e.g. US2YTIPS) are the bid yield of one specific, real TIPS —
// CNBC's own quote page shows which one (e.g. US2YTIPS = the Jan 2028 0.50% TIPS).
// So this is the exact same transform YieldCurves applies to actual TIPS: derive the
// price from the quoted yield via standard bond math using the bond's actual
// coupon and maturity date, apply the Price -> SA Price -> SA Yield ratio, and derive
// the SA yield back from the adjusted price.
// The seasonal effect amortizes with maturity (see YieldCurves/knowledge/
// SAO_Residual_Analysis.md) — by 10Y/30Y it's at or below noise level, so the SA
// line there will sit almost on top of the raw line. It's still offered at all five
// TIPS maturities for curve completeness (the Yield Curves/BEI tabs otherwise show a
// visibly incomplete curve past 5Y).
const SA_SYMBOLS = new Set(['US1YTIPS', 'US2YTIPS', 'US5YTIPS', 'US10YTIPS', 'US30YTIPS']);
const REF_CPI_SA_URL = 'https://pub-ba11062b177640459f72e0a88d0261ae.r2.dev/TIPS/RefCPI.csv';
const HOLIDAYS_CSV_URL = 'https://pub-ba11062b177640459f72e0a88d0261ae.r2.dev/misc/BondHolidaysSifma.csv';
const TIPS_REF_URL = 'https://pub-ba11062b177640459f72e0a88d0261ae.r2.dev/TIPS/TipsRef.csv';
const CNBC_QUOTE_URL = 'https://quote.cnbc.com/quote-html-webservice/restQuote/symbolType/symbol';
// Quoted/SA are independent per view group: Time Series has its own pair, Yield Curves and
// Breakeven Inflation share a second pair (they're already driven by the same updateYieldCurves()
// call). Time Series defaults to Quoted only; Yield Curves/BEI default to SA only.
let showQuotedYieldTS = true;
let showSaYieldTS = false;
let showQuotedYieldCurve = false;
let showSaYieldCurve = true;
function isCurveScope() { return activeTab === 'yieldcurves' || activeTab === 'breakeven'; }
let refCpiSaRows = null;
let refCpiSaPromise = null;
let tipsBondMeta = null; // { [symbol]: { maturity: Date, coupon: number(decimal) } } — TODAY's bond, from CNBC live
let tipsBondMetaPromise = null;
let tipsRefRows = null; // TipsRef.csv rows — used to resolve HISTORICAL bond identity
let tipsRefPromise = null;
let saHolidaySet = new Set();
let saHolidaySetPromise = null;

const ET_YMD_FMT = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
const ET_FULL_FMT = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
const ET_HM_FMT = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: 'numeric', minute: 'numeric' });
const ET_WDAY_FMT = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short' });
const ET_TICK_DAY_FMT = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric' });
const ET_TICK_MON_FMT = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', month: 'short', year: 'numeric' });

let lastDayCache = { start: 0, end: 0, str: "" };

const SYMBOL_LABELS = {
  'US1M': '1-Mth', 'US2M': '2-Mth', 'US3M': '3-Mth', 'US6M': '6-Mth', 'US1Y': '1-Year', 'US2Y': '2-Year', 'US5Y': '5-Year', 'US10Y': '10-Year', 'US30Y': '30-Year',
  'US1YTIPS': '1-Year', 'US2YTIPS': '2-Year', 'US5YTIPS': '5-Year', 'US10YTIPS': '10-Year', 'US30YTIPS': '30-Year'
};

async function init() {
  setupUI();
  setupTabs();
  setupSidebarResize();
  syncChartContainers();
  const saReady = (showSaYieldTS || showSaYieldCurve) ? ensureSaDataLoaded() : Promise.resolve();
  await updateAllData();
  await saReady;
  refreshSaOverlays(true);
  if (activeTab === 'yieldcurves' || activeTab === 'breakeven') updateYieldCurves();
  window.addEventListener('resize', () => Object.values(charts).forEach(c => c.resize()));
  window.addEventListener('keydown', (e) => {
    Object.entries(charts).forEach(([sym, chart]) => handleChartKeydown(e, chart, {
      lockRight,
      xMaxAnchor: lockRight ? xMaxAnchors[sym] : null,
      axis: lockRightAxis(),
      onAction: ({chart}) => {
        if (syncXAxis) syncAllChartsX(chart);
        else rescaleYToVisible(chart, sym);
      }
    }));
  });
}

function setupTabs() {
  document.querySelectorAll('.tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.tab;
      if (tab === activeTab) return;
      activeTab = tab;
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
      document.querySelectorAll('.tab-panel').forEach(p => p.classList.toggle('active', p.id === `tab-${tab}`));
      // The Quoted/SA checkboxes are shared DOM elements whose meaning switches with the
      // active tab (see isCurveScope) — sync their displayed state and label to match.
      const curve = isCurveScope();
      document.getElementById('yieldToggleTitle').textContent = `TIPS yields (${curve ? 'Yield Curves / BEI' : 'Time Series'}):`;
      document.getElementById('showQuotedYield').checked = curve ? showQuotedYieldCurve : showQuotedYieldTS;
      document.getElementById('showSaYield').checked = curve ? showSaYieldCurve : showSaYieldTS;
      if (tab === 'yieldcurves' || tab === 'breakeven') {
        updateYieldCurves();
        setTimeout(() => Object.values(yieldCurveCharts).forEach(c => c && c.resize()), 50);
      }
    });
  });
}

const SIDEBAR_WIDTH_KEY = 'ymSidebarWidthPx';

function setupSidebarResize() {
  const resizer = document.getElementById('sidebarResizer');
  const sidebar = document.getElementById('sidebar');
  if (!resizer || !sidebar) return;
  const saved = parseInt(localStorage.getItem(SIDEBAR_WIDTH_KEY), 10);
  if (saved) sidebar.style.width = `${saved}px`;
  let dragging = false;
  resizer.addEventListener('mousedown', (e) => {
    dragging = true;
    resizer.classList.add('dragging');
    document.body.style.userSelect = 'none';
    e.preventDefault();
  });
  window.addEventListener('mousemove', (e) => {
    if (!dragging) return;
    const containerLeft = sidebar.parentElement.getBoundingClientRect().left;
    const width = Math.min(Math.max(e.clientX - containerLeft, 220), 560);
    sidebar.style.width = `${width}px`;
  });
  window.addEventListener('mouseup', () => {
    if (!dragging) return;
    dragging = false;
    resizer.classList.remove('dragging');
    document.body.style.userSelect = '';
    localStorage.setItem(SIDEBAR_WIDTH_KEY, parseInt(sidebar.style.width, 10));
    Object.values(charts).forEach(c => c.resize());
    Object.values(yieldCurveCharts).forEach(c => c && c.resize());
  });
}

function syncAllChartsX(sourceChart) {
  if (!syncXAxis || isSyncing || isUpdatingData) return;
  isSyncing = true;
  const xMin = sourceChart.options.scales.x.min ?? sourceChart.scales.x.min;
  const xMax = sourceChart.options.scales.x.max ?? sourceChart.scales.x.max;
  Object.entries(charts).forEach(([sym, chart]) => {
    if (chart === sourceChart) return;
    chart.options.scales.x.min = xMin;
    chart.options.scales.x.max = xMax;
    applyXTimeUnit(chart, unitSpanPos());
    if (!yOverrideSyms.has(sym)) rescaleYToVisible(chart, sym);
    else chart.update('none');
  });
  isSyncing = false;
}

function syncAllCharts(sourceChart) {
  if (!syncXAxis || isSyncing || isUpdatingData) return;
  isSyncing = true;
  const xMin = sourceChart.options.scales.x.min ?? sourceChart.scales.x.min;
  const xMax = sourceChart.options.scales.x.max ?? sourceChart.scales.x.max;
  const srcSym = Object.keys(charts).find(k => charts[k] === sourceChart);
  const srcStart = srcSym ? panStartY[srcSym] : null;
  const srcYCurrent = sourceChart.options.scales.y.min ?? sourceChart.scales.y.min;
  const yDelta = (srcStart != null && srcYCurrent != null) ? srcYCurrent - srcStart.min : 0;
  if (Math.abs(yDelta) > 1e-9 && srcSym) yOverrideSyms.add(srcSym);
  Object.entries(charts).forEach(([sym, chart]) => {
    if (chart === sourceChart) return;
    chart.options.scales.x.min = xMin;
    chart.options.scales.x.max = xMax;
    if (Math.abs(yDelta) > 1e-9 && panStartY[sym]) {
      yOverrideSyms.add(sym);
      chart.options.scales.y.min = panStartY[sym].min + yDelta;
      chart.options.scales.y.max = panStartY[sym].max + yDelta;
      chart.update('none');
    } else {
      chart.update('none');
    }
  });
  isSyncing = false;
}

function syncAllChartsYZoom(sourceChart, factor) {
  if (!syncXAxis || isSyncing || isUpdatingData) return;
  isSyncing = true;
  Object.entries(charts).forEach(([sym, chart]) => {
    if (chart === sourceChart) return;
    yOverrideSyms.add(sym);
    chart.zoom({ y: factor });
    snapYAfterZoom(chart, factor);
  });
  isSyncing = false;
}

function setupUI() {
  const root = document.getElementById('controls-root');
  const rangeHtml = TIME_RANGES.map(r => `<button class="range-btn ${r === activeRange ? 'active' : ''}" data-range="${r}">${r}</button>`).join('') + `<button class="range-btn ${activeRange === 'Custom' ? 'active' : ''}" data-range="Custom">Custom</button>`;
  const tips = Object.keys(AVAILABLE_SYMBOLS).filter(s => s.endsWith('TIPS')).sort((a,b) => MATURITY_ORDER[a] - MATURITY_ORDER[b]);
  const nominals = Object.keys(AVAILABLE_SYMBOLS).filter(s => !s.endsWith('TIPS')).sort((a,b) => MATURITY_ORDER[a] - MATURITY_ORDER[b]);
  const symColumnHeaders = '<div class="sym-col-head"><span class="hdr-spacer"></span><span class="sym-code">Term</span><span class="sym-yield">Yield</span><span class="sym-change">Change</span><span class="sym-updated">Updated</span></div>';
  const createGrid = (syms) => syms.map(sym => {
    const idx = Object.keys(AVAILABLE_SYMBOLS).indexOf(sym);
    const color = COLORS[idx % COLORS.length];
    return `<label class="sym-item-check" id="label-${sym}"><input type="checkbox" value="${sym}" ${activeSymbols.has(sym) ? 'checked' : ''}><span class="color-dot" style="background:${color}"></span><span class="sym-code">${SYMBOL_LABELS[sym] || sym}</span><span class="sym-yield" id="yield-${sym}">---</span><span class="sym-change" id="change-${sym}"></span><span class="sym-updated" id="updated-${sym}" title="Time of the latest point plotted"></span></label>`;
  }).join('');

  root.innerHTML = `<style>.range-picker { display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 20px; } .range-btn { flex: 1; min-width: 45px; padding: 6px 0; border: none; background: var(--tab-inactive-bg); border-radius: 4px; cursor: pointer; font-weight: 700; font-size: 13px; color: var(--tab-inactive-text); text-transform: uppercase; letter-spacing: 0.04em; transition: background 0.1s; } .range-btn:hover:not(.active) { background: var(--btn-hover-bg); } .range-btn.active { background: var(--tab-active-bg); color: var(--tab-inactive-text); border-top: 3px solid var(--tab-active-accent); } .sym-group h4 { display: flex; justify-content: space-between; align-items: center; margin: 12px 0 6px; font-size: 13px; text-transform: uppercase; color: #000; font-weight: 800; letter-spacing: 0.05em; border-bottom: 1px solid #cbd5e1; padding-bottom: 2px; } .clear-btn { font-size: 11px; color: #64748b; cursor: pointer; text-transform: none; font-weight: 600; } .sym-item-check { display: flex; align-items: center; gap: 4px; padding: 4px 0; font-size: 15px; cursor: pointer; color: #000; } .color-dot { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; } .sym-code { font-weight: 600; color: #000; width: 62px; flex-shrink: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } .sym-yield { font-family: monospace; font-weight: 700; font-size: 15px; color: #000; width: 54px; flex-shrink: 0; text-align: right; } .sym-change { font-family: monospace; font-weight: 700; font-size: 13px; width: 50px; flex-shrink: 0; text-align: right; } .sym-change.up { color: #16a34a; } .sym-change.down { color: #dc2626; } .sym-col-head { display: flex; align-items: center; gap: 4px; padding: 2px 0; } .sym-col-head > span { font-family: inherit; font-size: 11px; font-weight: 700; color: #64748b; text-transform: uppercase; letter-spacing: 0.04em; } .sym-col-head .hdr-spacer { width: 32px; flex-shrink: 0; } .sym-updated { font-family: monospace; font-weight: 700; font-size: 12px; color: #64748b; width: 72px; flex-shrink: 0; text-align: right; white-space: nowrap; } .yield-toggle-group { margin-top: 15px; font-size: 14px; font-weight: 700; color: #334155; background: #f8fafc; padding: 8px; border: 1px solid #cbd5e1; border-radius: 6px; } .yield-toggle-title { margin-bottom: 4px; } .yield-toggle-option { display: flex; align-items: center; gap: 6px; padding: 2px 0; cursor: pointer; font-weight: 600; } .yield-toggle-option.disabled { opacity: 0.45; cursor: default; } #fetchStatus { font-size: 13px; color: #000; margin-top: 20px; font-weight: 700; display: grid; grid-template-columns: auto auto; column-gap: 4px; row-gap: 2px; } #fetchStatus .fs-label { text-align: right; } #fetchStatus .fs-val { text-align: left; } .no-data-overlay { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; font-size: 14px; font-weight: 700; color: #000; background: rgba(255,255,255,0.9); pointer-events: none; z-index: 10; } .sync-zoom-label { display: flex; align-items: center; gap: 6px; margin-top: 15px; font-size: 14px; font-weight: 700; color: #334155; cursor: pointer; background: #f8fafc; padding: 8px; border: 1px solid #cbd5e1; border-radius: 6px; } .custom-date-range { display: none; flex-direction: column; gap: 6px; padding: 10px; background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 6px; margin-bottom: 4px; } .custom-date-label { font-size: 12px; font-weight: 800; color: #334155; margin-bottom: 2px; text-transform: uppercase; letter-spacing: 0.04em; } .custom-date-inputs { display: flex; flex-direction: column; gap: 6px; } .custom-date-inputs label { font-size: 12px; font-weight: 700; color: #334155; display: flex; flex-direction: column; gap: 2px; } .custom-date-inputs .date-picker { width: 100%; font-size: 13px; } .custom-date-apply { margin-top: 4px; padding: 6px; background: var(--tab-active-bg); color: var(--tab-inactive-text); border: none; border-top: 3px solid var(--tab-active-accent); border-radius: 4px; font-size: 13px; font-weight: 700; cursor: pointer; width: 100%; } .custom-date-apply:hover { opacity: 0.85; }</style><div class="range-picker">${rangeHtml}</div><div class="custom-date-range" id="custom-date-range"><div class="custom-date-label">Custom Date Range</div><div class="custom-date-inputs"><label>Start Date<input type="date" id="customStart" class="date-picker"></label><label>End Date<input type="date" id="customEnd" class="date-picker"></label></div><button class="custom-date-apply" id="applyCustomRange">Apply</button></div><div class="sym-group"><h4>TIPS <span class="clear-btn" data-type="TIPS">Clear All</span></h4>${symColumnHeaders}${createGrid(tips)}<h4>Treasuries <span class="clear-btn" data-type="Nominal">Clear All</span></h4>${symColumnHeaders}${createGrid(nominals)}</div><div class="yield-toggle-group"><label class="yield-toggle-option"><input type="checkbox" id="syncXAxis" ${syncXAxis ? 'checked' : ''}> Sync Zoom & Pan</label><label class="yield-toggle-option"><input type="checkbox" id="lockRight"> Lock Right</label><label class="yield-toggle-option"><input type="checkbox" id="hideNonTrading"${hideNonTrading ? 'checked' : ''}> Hide non-trading hours (2D, 10D)</label></div><div class="yield-toggle-group"><div class="yield-toggle-title">Display</div><label class="yield-toggle-option"><input type="checkbox" id="showMarket" ${showMarket ? 'checked' : ''}> Market Yields</label><label class="yield-toggle-option"><input type="checkbox" id="showCmt" ${showCmt ? 'checked' : ''}> CMTs</label><div class="yield-toggle-title" id="yieldToggleTitle" style="margin-top:6px">TIPS yields (${isCurveScope() ? 'Yield Curves / BEI' : 'Time Series'}):</div><label class="yield-toggle-option"><input type="checkbox" id="showQuotedYield" ${(isCurveScope() ? showQuotedYieldCurve : showQuotedYieldTS) ? 'checked' : ''}> Quoted</label><label class="yield-toggle-option"><input type="checkbox" id="showSaYield" ${(isCurveScope() ? showSaYieldCurve : showSaYieldTS) ? 'checked' : ''}> Seasonally Adjusted (SA)</label></div><div id="fetchStatus">Ready</div>`;

  document.getElementById('syncXAxis').addEventListener('change', (e) => {
    syncXAxis = e.target.checked;
    if (syncXAxis) {
      const first = Object.values(charts)[0];
      if (first) syncAllChartsX(first);
    }
  });
  document.getElementById('lockRight').addEventListener('change', (e) => { lockRight = e.target.checked; });
  document.getElementById('hideNonTrading').addEventListener('change', (e) => { hideNonTrading = e.target.checked; const views = captureChartViews(); updateCharts(); restoreChartViews(views); keepSyncedWindow(views); });
  // One of Market Yields and the CMTs stays checked: unchecking the one checked while the other is unchecked checks the other.
  const applyDisplay = async () => {
    if (showCmt) await ensureCmtLoaded();
    syncDisplayControls();
    refreshMarketLines(true);
    refreshCmtLines(true);
    if (isCurveScope()) updateYieldCurves();
  };
  document.getElementById('showMarket').addEventListener('change', async (e) => {
    showMarket = e.target.checked;
    if (!showMarket && !showCmt) { showCmt = true; document.getElementById('showCmt').checked = true; }
    await applyDisplay();
  });
  document.getElementById('showCmt').addEventListener('change', async (e) => {
    showCmt = e.target.checked;
    if (!showCmt && !showMarket) { showMarket = true; document.getElementById('showMarket').checked = true; }
    await applyDisplay();
  });
  syncDisplayControls();
  document.getElementById('showQuotedYield').addEventListener('change', async (e) => {
    if (isCurveScope()) {
      if (!e.target.checked && !showSaYieldCurve) {
        // Deselecting the only remaining option: switch to the other one instead of no-op.
        showSaYieldCurve = true;
        document.getElementById('showSaYield').checked = true;
        await ensureSaDataLoaded();
      }
      showQuotedYieldCurve = e.target.checked;
      updateYieldCurves();
    } else {
      if (!e.target.checked && !showSaYieldTS) {
        showSaYieldTS = true;
        document.getElementById('showSaYield').checked = true;
        await ensureSaDataLoaded();
        refreshSaOverlays(true);
      }
      showQuotedYieldTS = e.target.checked;
      refreshQuotedOverlays(true);
    }
  });
  document.getElementById('showSaYield').addEventListener('change', async (e) => {
    if (isCurveScope()) {
      if (!e.target.checked && !showQuotedYieldCurve) {
        showQuotedYieldCurve = true;
        document.getElementById('showQuotedYield').checked = true;
      }
      showSaYieldCurve = e.target.checked;
      if (showSaYieldCurve) await ensureSaDataLoaded();
      updateYieldCurves();
    } else {
      if (!e.target.checked && !showQuotedYieldTS) {
        showQuotedYieldTS = true;
        document.getElementById('showQuotedYield').checked = true;
        refreshQuotedOverlays(true);
      }
      showSaYieldTS = e.target.checked;
      if (showSaYieldTS) await ensureSaDataLoaded();
      refreshSaOverlays(true);
    }
  });

  document.querySelectorAll('.clear-btn').forEach(btn => btn.addEventListener('click', (e) => {
    const isTips = e.target.dataset.type === 'TIPS';
    Object.keys(AVAILABLE_SYMBOLS).forEach(sym => { if (isTips && sym.endsWith('TIPS')) activeSymbols.delete(sym); else if (!isTips && !sym.endsWith('TIPS')) activeSymbols.delete(sym); });
    document.querySelectorAll('.sym-item-check input').forEach(cb => cb.checked = activeSymbols.has(cb.value));
    keepZoomDuring(() => { syncChartContainers(); return updateAllData(); });
  }));
  document.querySelectorAll('.range-btn').forEach(btn => btn.addEventListener('click', (e) => {
    document.querySelectorAll('.range-btn').forEach(b => b.classList.remove('active'));
    e.target.classList.add('active');
    activeRange = e.target.dataset.range;
    const cdr = document.getElementById('custom-date-range');
    if (activeRange === 'Custom') {
      cdr.style.display = 'flex';
      if (!customStartDate || !customEndDate) {
        const today = new Date().toISOString().slice(0, 10);
        const y1 = new Date(); y1.setFullYear(y1.getFullYear() - 1);
        const y1str = y1.toISOString().slice(0, 10);
        document.getElementById('customStart').value = y1str;
        document.getElementById('customEnd').value = today;
        customStartDate = dateInputToEtStart(y1str);
        customEndDate = dateInputToEtEnd(today);
      }
    } else {
      cdr.style.display = 'none';
    }
    updateAllData();
  }));
  document.getElementById('applyCustomRange').addEventListener('click', () => {
    const startVal = document.getElementById('customStart').value;
    const endVal = document.getElementById('customEnd').value;
    if (!startVal || !endVal) return;
    customStartDate = dateInputToEtStart(startVal);
    customEndDate = dateInputToEtEnd(endVal);
    if (activeRange === 'Custom') updateAllData();
  });
  document.querySelectorAll('.sym-item-check input').forEach(cb => cb.addEventListener('change', (e) => {
    if (e.target.checked) activeSymbols.add(e.target.value); else activeSymbols.delete(e.target.value);
    keepZoomDuring(() => { syncChartContainers(); return updateAllData(); });
  }));
  document.getElementById('refreshAll').addEventListener('click', async () => {
    const views = captureChartViews();
    await updateAllData(true);
    restoreChartViews(views);
    if (showSaYieldTS || showSaYieldCurve) { tipsBondMeta = await fetchTipsBondMeta(true); refreshSaOverlays(); updateYieldCurves(); }
  });
  document.getElementById('resetAllZoom').addEventListener('click', () => { yOverrideSyms.clear(); isUpdatingData = true; Object.entries(charts).forEach(([sym, chart]) => applyDefaultBounds(sym, chart, chartSeries(sym))); isUpdatingData = false; });
}

function syncChartContainers() {
  const tipsRow = document.getElementById('tips-row'), nominalsRow = document.getElementById('nominals-row');
  Object.keys(charts).forEach(sym => { if (!activeSymbols.has(sym)) { charts[sym].destroy(); delete charts[sym]; const card = document.getElementById(`card-${sym}`); if (card) card.remove(); } });
  activeSymbols.forEach(sym => {
    if (!charts[sym]) {
      const card = document.createElement('div'); card.className = 'chart-card'; card.id = `card-${sym}`;
      const groupLabel = sym.endsWith('TIPS') ? 'TIPS' : 'Treasury';
      card.innerHTML = `<div class="chart-header"><span class="chart-title">${SYMBOL_LABELS[sym] || sym} ${groupLabel} Yield</span></div><div class="chart-container"><canvas id="chart-${sym}"></canvas></div>`;
      (sym.endsWith('TIPS') ? tipsRow : nominalsRow).appendChild(card); createChartInstance(sym);
    }
  });
  const sortRow = (row, isTips) => {
    const syms = Array.from(activeSymbols).filter(s => isTips ? s.endsWith('TIPS') : !s.endsWith('TIPS')).sort((a,b) => MATURITY_ORDER[a] - MATURITY_ORDER[b]);
    syms.forEach(sym => { const card = document.getElementById(`card-${sym}`); if (card) row.appendChild(card); });
    row.parentElement.style.display = syms.length > 0 ? 'flex' : 'none';
  };
  sortRow(tipsRow, true); sortRow(nominalsRow, false);
  setTimeout(() => Object.values(charts).forEach(c => c.resize()), 0);
}

// Draws a series' points as markers only while adjacent visible points are far enough apart to be
// told apart (see knowledge/2.5_Render_Time_Series.md §Data point markers). Runs on every update, so a zoom or pan re-decides.
const POINT_MARKER_RADIUS = 2.5;
const MARKER_CLIP_PX = 8;
// A series may draw this far past the plot area's right edge, so the latest point's marker is not half-clipped.
const MARKER_CLIP = { left: 0, top: 0, right: MARKER_CLIP_PX, bottom: 0 };
const pointMarkerPlugin = {
  id: 'pointMarkers',
  beforeDatasetsUpdate(chart) {
    const x = chart.scales.x, width = chart.chartArea && chart.chartArea.width;
    if (!x || !width) return;
    chart.$markerRadius = chart.data.datasets.map(ds => showMarkers(countVisible(ds.data, x.min, x.max), width) ? POINT_MARKER_RADIUS : 0);
  }
};
const markerRadius = ctx => (ctx.chart.$markerRadius && ctx.chart.$markerRadius[ctx.datasetIndex]) || 0;
// The CMT line: markers as the other lines have, and a lone visible point is drawn, since it has no line.
const cmtMarkerRadius = ctx => markerRadius(ctx) || (countVisible(ctx.dataset.data, ctx.chart.scales.x.min, ctx.chart.scales.x.max) === 1 ? POINT_MARKER_RADIUS : 0);

// A tooltip lists the Yield and SA Yield points at the cursor's index, and the CMT point within 12 px of the cursor:
// the CMT points are not at the index of the other lines.
Chart.Interaction.modes.indexWithCmt = function (chart, e, options, useFinalPosition) {
  const items = Chart.Interaction.modes.index(chart, e, options, useFinalPosition).filter(it => chart.data.datasets[it.datasetIndex].tag !== 'cmt');
  const di = chart.data.datasets.findIndex(d => d.tag === 'cmt');
  if (di >= 0 && chart.isDatasetVisible(di)) {
    const els = chart.getDatasetMeta(di).data, cx = Chart.helpers.getRelativePosition(e, chart).x;
    let best = -1, bestDist = 12;
    els.forEach((el, i) => { const d = Math.abs(el.x - cx); if (d <= bestDist) { bestDist = d; best = i; } });
    if (best >= 0) items.push({ element: els[best], datasetIndex: di, index: best });
  }
  return items;
};

function createChartInstance(sym) {
  const ctx = document.getElementById(`chart-${sym}`).getContext('2d');
  const color = COLORS[Object.keys(AVAILABLE_SYMBOLS).indexOf(sym) % COLORS.length];
  const saDataset = SA_SYMBOLS.has(sym) ? [{ label: `${sym} SA`, tag: 'sa', data: [], borderColor: SA_COLOR, backgroundColor: 'transparent', pointBackgroundColor: SA_COLOR, borderWidth: 1.5, pointRadius: markerRadius, clip: MARKER_CLIP, pointHoverRadius: 4, fill: false, tension: 0.1 }] : [];
  const cmtDataset = columnOf(sym) ? [{ label: `${sym} CMT`, tag: 'cmt', data: [], borderColor: CMT_COLOR, backgroundColor: 'transparent', pointBackgroundColor: CMT_COLOR, borderWidth: 1.5, pointRadius: cmtMarkerRadius, clip: { ...MARKER_CLIP, left: MARKER_CLIP_PX }, pointHoverRadius: 4, fill: false, tension: 0 }] : [];
  charts[sym] = new Chart(ctx, {
    type: 'line',
    plugins: [pointMarkerPlugin, tradingGapPlugin],
    data: { datasets: [{ label: sym, data: [], borderColor: color, backgroundColor: color + '1A', pointBackgroundColor: color, borderWidth: 1.5, pointRadius: markerRadius, clip: MARKER_CLIP, pointHoverRadius: 4, fill: false, tension: 0.1, segment: { borderColor: ctx => { if (!intradayRange()) return color; if (inTradingSession(ctx.p0.parsed.x) && inTradingSession(ctx.p1.parsed.x)) return color; const mid = (ctx.p0.parsed.x + ctx.p1.parsed.x) / 2; return (isAfterHoursEt(mid) || isWeekendEt(new Date(mid))) ? color + '55' : color; } } }, ...saDataset, ...cmtDataset] },
    options: {
      animation: false, responsive: true, maintainAspectRatio: false, interaction: { mode: 'indexWithCmt', intersect: false }, layout: { padding: { right: MARKER_CLIP_PX } },
      scales: {
        x: { type: 'tradingTime', compact: false, time: { tooltipFormat: 'MM/dd/yy HH:mm:ss', displayFormats: { hour: 'MM/dd HH:mm', day: 'MMM dd', month: 'MMM yyyy', year: 'yyyy' } }, grid: { color: '#f1f5f9' }, ticks: { autoSkip: true, font: { size: 9, weight: 'bold' }, color: '#000', callback(value, index, ticks) { const d = new Date(value); const span = this.options.compact ? toCalendarScaledTime(this.max) - toCalendarScaledTime(this.min) : this.max - this.min; if (span < 3 * 86400000) { const p = ET_HM_FMT.formatToParts(d).reduce((a, pt) => ({...a, [pt.type]: pt.value}), {}); return `${p.month}/${p.day} ${p.hour}:${p.minute}`; } if (span < 90 * 86400000) { const label = ET_TICK_DAY_FMT.format(d); if (index > 0 && ET_TICK_DAY_FMT.format(new Date(ticks[index - 1].value)) === label) return ''; return label; } const label = ET_TICK_MON_FMT.format(d); if (index > 0 && ET_TICK_MON_FMT.format(new Date(ticks[index - 1].value)) === label) return ''; return label; } } },
        y: { grid: { color: '#f1f5f9' }, ticks: { font: { size: 9, family: 'monospace', weight: 'bold' }, color: '#000', callback: v => v.toFixed(3) + '%' } }
      },
      plugins: { legend: { display: false }, zoom: { zoom: { wheel: { enabled: true }, pinch: { enabled: true }, mode: 'xy', onZoom: ({chart}) => { if (lockRight) applyLockRight(chart, xMaxAnchors[sym], lockRightAxis()); if (syncXAxis) syncAllChartsX(chart); }, onZoomComplete: ({chart}) => { if (lockRight) applyLockRight(chart, xMaxAnchors[sym], lockRightAxis()); applyXTimeUnit(chart, unitSpanPos()); rescaleYToVisible(chart, sym); if (syncXAxis) syncAllChartsX(chart); } }, pan: { enabled: true, mode: 'xy', onPanStart: ({chart}) => { Object.entries(charts).forEach(([s, c]) => { panStartY[s] = { min: c.scales.y.min, max: c.scales.y.max }; }); }, onPan: ({chart}) => { const w = chart.scales.x.takePanWindow?.(); if (w) { chart.options.scales.x.min = w.min; chart.options.scales.x.max = w.max; chart.update('none'); } if (syncXAxis) syncAllCharts(chart); }, onPanComplete: ({chart}) => { applyXTimeUnit(chart, unitSpanPos()); if (!yOverrideSyms.has(sym)) rescaleYToVisible(chart, sym); else chart.update('none'); if (syncXAxis) syncAllCharts(chart); Object.keys(panStartY).forEach(k => delete panStartY[k]); } } }, annotation: { annotations: {} }, tooltip: { backgroundColor: 'rgba(255, 255, 255, 0.95)', titleColor: '#64748b', titleFont: { size: 11, weight: 'bold' }, bodyColor: '#000', borderColor: '#cbd5e1', borderWidth: 1, padding: 8, bodyFont: { size: 12, weight: 'bold' }, cornerRadius: 6, displayColors: false, callbacks: { title: (items) => { if (!items.length) return ''; const date = new Date(items[0].parsed.x); if (DATE_ONLY_RANGES.has(activeRange)) return date.toLocaleDateString('en-US', { timeZone: 'America/New_York', month: '2-digit', day: '2-digit', year: '2-digit' }); return date.toLocaleString('en-US', { timeZone: 'America/New_York', hourCycle: 'h23', month: '2-digit', day: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }) + ' ET'; }, label: ctx => `${ctx.dataset?.tag === 'sa' ? 'SA Yield' : ctx.dataset?.tag === 'cmt' ? (sym.endsWith('TIPS') ? 'R-CMT' : 'CMT') : 'Yield'}: ${ctx.parsed.y.toFixed(2)}%` } } }
    }
  });
  setupAxisWheelZoom(ctx.canvas, ({chart}) => {
    if (lockRight) applyLockRight(chart, xMaxAnchors[sym], lockRightAxis());
    applyXTimeUnit(chart, unitSpanPos());
    rescaleYToVisible(chart, sym);
    if (syncXAxis) syncAllChartsX(chart);
  }, ({chart, factor}) => { snapYAfterZoom(chart, factor); yOverrideSyms.add(sym); if (syncXAxis) syncAllChartsYZoom(chart, factor); });
  new ResizeObserver(() => { if (charts[sym]) charts[sym].resize(); }).observe(document.getElementById(`card-${sym}`));
}

function buildUrl(symbol, range) {
  const providerRange = TIME_RANGE_MAP[range] || range || '1D';
  const vars = { symbol, timeRange: providerRange };
  if (providerRange === '5D') vars.interval = "10";
  const params = { operationName: "getQuoteChartData", variables: JSON.stringify(vars), extensions: JSON.stringify({ persistedQuery: { version: 1, sha256Hash: "9e1670c29a10707c417a1efd327d4b2b1d456b77f1426e7e84fb7d399416bb6b" } }), _cb: Date.now() };
  return "https://webql-redesign.cnbcfm.com/graphql?" + Object.entries(params).map(([k, v]) => k + "=" + encodeURIComponent(v)).join("&");
}

function parseSourceTime(tt) {
  if (!tt) return null; const s = String(tt); if (s.length < 8) return null;
  const year = parseInt(s.substring(0, 4), 10), month = parseInt(s.substring(4, 6), 10) - 1, day = parseInt(s.substring(6, 8), 10);
  let hour = 0, minute = 0, second = 0; if (s.length >= 10) hour = parseInt(s.substring(8, 10), 10); if (s.length >= 12) minute = parseInt(s.substring(10, 12), 10); if (s.length >= 14) second = parseInt(s.substring(12, 14), 10);
  let d = new Date(Date.UTC(year, month, day, hour, minute, second));
  for (let i = 0; i < 2; i++) { const p = ET_FULL_FMT.formatToParts(d).reduce((acc, part) => ({ ...acc, [part.type]: part.value }), {}); const diff = Date.UTC(year, month, day, hour, minute, second) - Date.UTC(parseInt(p.year, 10), parseInt(p.month, 10) - 1, parseInt(p.day, 10), parseInt(p.hour, 10), parseInt(p.minute, 10), parseInt(p.second, 10)); if (diff === 0) break; d = new Date(d.getTime() + diff); }
  return d;
}

function getEtDateStr(date) {
  const ts = date instanceof Date ? date.getTime() : +date; if (ts >= lastDayCache.start && ts < lastDayCache.end) return lastDayCache.str;
  const parts = ET_YMD_FMT.formatToParts(date).reduce((a, pt) => ({ ...a, [pt.type]: pt.value }), {});
  const str = `${parts.month}/${parts.day}/${parts.year}`, y = +parts.year, m = +parts.month - 1, d = +parts.day;
  lastDayCache = { start: makeEtMoment(y, m, d, 0).getTime(), end: makeEtMoment(y, m, d + 1, 0).getTime(), str };
  return str;
}

// getEtDateStr's 'M/D/YYYY' reformatted to the 'YYYY-MM-DD' keys parseHolidaySet (settlement.js)
// builds saHolidaySet with — a bond-market holiday closure check for an ET-timestamped point.
function isHolidayEt(date) {
  const [m, d, y] = getEtDateStr(date).split('/');
  return saHolidaySet.has(`${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`);
}

function makeEtMoment(year, month0, day, hour) {
  let d = new Date(Date.UTC(year, month0, day, hour, 0, 0));
  for (let i = 0; i < 2; i++) { const p = ET_FULL_FMT.formatToParts(d).reduce((a, pt) => ({ ...a, [pt.type]: pt.value }), {}); const diff = Date.UTC(year, month0, day, hour, 0, 0) - Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second); if (diff === 0) break; d = new Date(d.getTime() + diff); }
  return d;
}

function dateInputToEtStart(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return makeEtMoment(y, m - 1, d, 0);
}

function dateInputToEtEnd(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return makeEtMoment(y, m - 1, d + 1, 0); // exclusive: midnight of next day
}

function isAfterHoursEt(tsMs) { const parts = ET_FULL_FMT.formatToParts(new Date(tsMs)).reduce((a, p) => ({ ...a, [p.type]: +p.value }), {}); const mins = parts.hour * 60 + parts.minute; return mins < 8 * 60 || mins >= 17 * 60; }
function isWeekendEt(date) { return ET_WDAY_FMT.format(date).match(/Sat|Sun/); }

// The single chokepoint for every network request in this app (every caller routes through
// here) — retrying here covers a transient network/timeout failure (e.g. a cold CDN connection
// on initial page load) for every fetcher at once. Only retries a thrown failure, never a
// resolved non-ok response: several callers (e.g. the intraday-archive day walk) treat a 404
// as a normal "nothing here" result, not an error, and must not have it retried.
async function fetchWithTimeout(url, options = {}, timeout = 8000, retries = 2) {
  for (let attempt = 0; ; attempt++) {
    const controller = new AbortController(), id = setTimeout(() => controller.abort(), timeout);
    try {
      const response = await fetch(url, { ...options, signal: controller.signal, cache: 'no-cache' });
      clearTimeout(id);
      return response;
    } catch (e) {
      clearTimeout(id);
      if (attempt >= retries) throw e;
      await new Promise(r => setTimeout(r, 300 * 3 ** attempt));
    }
  }
}

// Single consolidated, symbol-nested history file: { "US10Y": [{x,y}, ...], ... }
const R2_HISTORY_URL = 'https://pub-ba11062b177640459f72e0a88d0261ae.r2.dev/Treasuries/yields-history/history.json';

// Daily raw-feed snapshots (see knowledge/DATA_DICTIONARY.md#s18), written
// weekdays at 17:05 ET by archiveIntraday.js — the last-resort fallback for 2D/10D when
// CNBC's live feed itself returns nothing.
const INTRADAY_ARCHIVE_BASE = 'https://pub-ba11062b177640459f72e0a88d0261ae.r2.dev/Treasuries/yields-history/intraday-raw';

async function fetchIntradayArchiveDay(symbol, dateStr) {
  try {
    const response = await fetchWithTimeout(`${INTRADAY_ARCHIVE_BASE}/${symbol}/${dateStr}.json`);
    if (!response.ok) return null;
    return await response.json();
  } catch { return null; }
}

// 2D/10D are the only ranges with no other fallback (1Y/2Y/3Y/10Y/ALL/Custom all already fall
// back to the R2 daily baseline) — when CNBC's live 1D/5D feed returns genuinely nothing (a
// real outage, not just an off-hours quiet period — there's no way to tell those apart from
// an empty response alone), walk backward through the archive looking for the most recent day
// that has the requested feed, rather than showing nothing. Uses whatever that day's actual
// last bar is, even if it's mid-day rather than a full close — a day the archive job only
// caught a partial print for is still the most recent real data we have and is shown as-is;
// skipping it in favor of an older-but-more-complete-looking day would make the display MORE
// stale, not more trustworthy, in exchange for a cosmetically nicer timestamp. Returns only
// the single most recent day with any data, not multiple days stitched together — the point
// is "here is the last real snapshot we have," not a reconstructed multi-day window.
// Returns that day's points, or null when no date has bars.
async function fetchArchiveFallback(symbol, providerRange) {
  for (let back = 0; back <= 15; back++) {
    const d = etCutoff(t => t.setDate(t.getDate() - back));
    const [m, day, y] = getEtDateStr(d).split('/');
    const archive = await fetchIntradayArchiveDay(symbol, `${y}${m}${day}`);
    const bars = archive?.feeds?.[providerRange]?.bars;
    if (!bars || bars.length === 0) continue;
    const points = bars
      .map(b => ({ x: parseSourceTime(b.raw), y: parseFloat(String(b.close).replace('%', '')) }))
      .filter(p => p.x && !isNaN(p.x) && !isNaN(p.y));
    if (points.length === 0) continue;
    return points;
  }
  return null;
}

let allHistoryPromise = null;
async function fetchAllHistory() {
  if (!allHistoryPromise) {
    allHistoryPromise = (async () => {
      const response = await fetchWithTimeout(R2_HISTORY_URL);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return await response.json();
    })();
  }
  return allHistoryPromise;
}

async function fetchHistory(symbol) {
  if (!historyCache[symbol]) {
    historyCache[symbol] = (async () => {
      try {
        const all = await fetchAllHistory();
        return (all[symbol] || []).map(p => ({ x: parseSourceTime(p.x), y: p.y }));
      } catch (err) {
        console.error(`R2 history fetch failed for ${symbol}:`, err);
        delete historyCache[symbol];
        allHistoryPromise = null; // allow retry on next call
        return null;
      }
    })();
  }
  return await historyCache[symbol];
}

async function fetchRefCpiSaRows() {
  if (!refCpiSaPromise) {
    refCpiSaPromise = (async () => {
      try {
        const response = await fetchWithTimeout(REF_CPI_SA_URL);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return parseCsv(await response.text());
      } catch (err) {
        console.error('RefCPI fetch failed:', err);
        refCpiSaPromise = null; // allow retry
        return null;
      }
    })();
  }
  return refCpiSaPromise;
}

async function fetchSaHolidaySet() {
  if (!saHolidaySetPromise) {
    saHolidaySetPromise = (async () => {
      try {
        const response = await fetchWithTimeout(HOLIDAYS_CSV_URL);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return parseHolidaySet(parseCsv(await response.text(), false));
      } catch (err) {
        console.error('Bond holidays fetch failed:', err);
        saHolidaySetPromise = null; // allow retry
        return new Set();
      }
    })();
  }
  return saHolidaySetPromise;
}

// CNBC's own quote page for each SA-eligible symbol identifies the real, specific TIPS
// it quotes (e.g. US2YTIPS = the Jan 2028 0.50% TIPS) via this REST endpoint, which
// returns maturity_date + coupon alongside the price/yield fields already used elsewhere.
async function fetchTipsBondMeta(force = false) {
  if (!tipsBondMetaPromise || force) {
    tipsBondMetaPromise = (async () => {
      try {
        const syms = Array.from(SA_SYMBOLS);
        const url = `${CNBC_QUOTE_URL}?symbols=${syms.join('%7C')}&requestMethod=itv&noform=1&partnerId=2&fund=1&exthrs=1&output=json&events=1`;
        const response = await fetchWithTimeout(url);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const json = await response.json();
        const quotes = json?.FormattedQuoteResult?.FormattedQuote || [];
        const meta = {};
        quotes.forEach(q => {
          if (!q.symbol || !q.maturity_date || !q.coupon) return;
          meta[q.symbol] = { maturity: localDate(q.maturity_date), coupon: parseFloat(q.coupon) / 100 };
        });
        return meta;
      } catch (err) {
        console.error('CNBC TIPS bond metadata fetch failed:', err);
        tipsBondMetaPromise = null; // allow retry
        return null;
      }
    })();
  }
  return tipsBondMetaPromise;
}

// TipsRef.csv: { cusip, maturity, datedDate, coupon, datedDateRefCpi, term } for every TIPS ever
// auctioned — used to reconstruct which bond was actually behind a symbol on a past date.
async function fetchTipsRefRows() {
  if (!tipsRefPromise) {
    tipsRefPromise = (async () => {
      try {
        const response = await fetchWithTimeout(TIPS_REF_URL);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return parseCsv(await response.text());
      } catch (err) {
        console.error('TipsRef fetch failed:', err);
        tipsRefPromise = null; // allow retry
        return null;
      }
    })();
  }
  return tipsRefPromise;
}

// Lazily fetches every prerequisite the SA overlay needs, skipping anything already cached.
// Shared by the "Show SA" checkbox handler and initial page load (SA is on by default).
async function ensureSaDataLoaded() {
  if (!refCpiSaRows) refCpiSaRows = await fetchRefCpiSaRows();
  if (!tipsBondMeta) tipsBondMeta = await fetchTipsBondMeta();
  if (!tipsRefRows) tipsRefRows = await fetchTipsRefRows();
  await ensureHolidaysLoaded();
}

// The bond-market holidays are non-trading days for Hide non-trading hours as well as for SA, so
// they are read before the charts are drawn, whether or not SA is on.
// Reads CMT rates (S24) and R-CMT rates (S25) once, and again when force. A read that fails leaves
// its store empty, so its symbols draw no CMT line (knowledge/2.1_Assemble_Range_Data.md, 2.1.5).
async function ensureCmtLoaded(force = false) {
  if (force) cmtPromise = null;
  if (!cmtPromise) {
    const read = async url => {
      try {
        const res = await fetchWithTimeout(url);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return new Map(ratesAsNumbers(parseRatesCsv(await res.text())).map(r => [r.date, r]));
      } catch (err) { console.error('CMT read failed:', url, err); return new Map(); }
    };
    cmtPromise = Promise.all([read(CMT_URL), read(RCMT_URL)]).then(([c, r]) => { cmtByDate = c; rcmtByDate = r; });
  }
  await cmtPromise;
}

const etIsoOf = ms => { const [m, d, y] = getEtDateStr(new Date(ms)).split('/'); return `${y}-${m}-${d}`; };
const pctOf = v => parseFloat((v * 100).toFixed(4));

// The CMT Yield Series of a symbol for the active range: one point for each Date of the window that has a
// rate in the column, at 15:30 ET (midnight ET on the daily ranges), the Yield in percent.
function cmtSeries(sym) {
  const col = columnOf(sym), byDate = sym.endsWith('TIPS') ? rcmtByDate : cmtByDate;
  if (!col || !byDate) return [];
  let startMs, endMs = Infinity;
  if (activeRange === 'Custom') { if (!customStartDate || !customEndDate) return []; startMs = +customStartDate; endMs = +customEndDate; }
  else startMs = +rangeCutoff(activeRange);
  const dateOnly = DATE_ONLY_RANGES.has(activeRange);
  const lo = etIsoOf(startMs - 86400000), hi = endMs === Infinity ? '9999-12-31' : etIsoOf(endMs + 86400000);
  const out = [];
  for (const [date, r] of byDate) {
    const v = r.rates[col];
    if (v == null || date < lo || date > hi) continue;
    const [y, m, d] = date.split('-').map(Number);
    const x = makeEtMoment(y, m - 1, d, dateOnly ? 0 : 15).getTime() + (dateOnly ? 0 : 30 * 60000);
    if (x >= startMs && x < endMs) out.push({ x: new Date(x), y: pctOf(v) });
  }
  return out.sort((a, b) => a.x - b.x);
}

// The CMT of a symbol on an ET date ('MM/DD/YYYY'), in percent, or null: CMTs off, no column, or no rate that Date.
function cmtOnDate(sym, dateStr) {
  const col = columnOf(sym), byDate = sym.endsWith('TIPS') ? rcmtByDate : cmtByDate;
  if (!showCmt || !col || !byDate || !dateStr) return null;
  const [m, d, y] = dateStr.split('/');
  const v = byDate.get(`${y}-${m}-${d}`)?.rates[col];
  return v == null ? null : pctOf(v);
}

// The latest ET date ('MM/DD/YYYY') on or before dateStr that has a CMT for every symbol of the chart that has a column, or dateStr when none: the end date is today before its rates are published.
function cmtEndDate(syms, dateStr) {
  if (!showCmt || !dateStr) return dateStr;
  const [m, d, y] = dateStr.split('/'), iso = `${y}-${m}-${d}`;
  let best = null;
  for (const s of syms) {
    const col = columnOf(s), byDate = s.endsWith('TIPS') ? rcmtByDate : cmtByDate;
    if (!col || !byDate) continue;
    let latest = null;
    for (const [k, r] of byDate) if (k <= iso && r.rates[col] != null && (latest == null || k > latest)) latest = k;
    if (latest && (best == null || latest < best)) best = latest;
  }
  if (!best) return dateStr;
  const [by, bm, bd] = best.split('-');
  return `${bm}/${bd}/${by}`;
}

// The Quoted and SA checkboxes apply to Market Yields only: grayed out while it is unchecked.
function syncDisplayControls() {
  ['showQuotedYield', 'showSaYield'].forEach(id => {
    const el = document.getElementById(id);
    el.disabled = !showMarket;
    el.parentElement.classList.toggle('disabled', !showMarket);
  });
}

// Sets the Yield line of every chart from the Market Yields and the Quoted checkbox, then the SA line.
function refreshMarketLines(forceRescale = false) {
  Object.entries(charts).forEach(([sym, chart]) => {
    chart.data.datasets[0].data = (showMarket && (!SA_SYMBOLS.has(sym) || showQuotedYieldTS)) ? (plotSeries(chartSeries(sym)) || []) : [];
  });
  refreshSaOverlays(forceRescale);
  Object.entries(charts).forEach(([sym, chart]) => { if (!SA_SYMBOLS.has(sym)) { if (forceRescale || !yOverrideSyms.has(sym)) rescaleYToVisible(chart, sym); else chart.update('none'); } });
}

// Sets the CMT line of every chart that has one from the CMT rates read, and refits its Y-axis.
function refreshCmtLines(forceRescale = false) {
  Object.entries(charts).forEach(([sym, chart]) => {
    const ds = chart.data.datasets.find(d => d.tag === 'cmt');
    if (!ds) return;
    ds.data = showCmt ? (plotSeries(cmtSeries(sym)) || []) : [];
    // A chart at its default view takes the default bounds again, since the CMT points change its left bound.
    const dv = defaultViews[sym], x = chart.options.scales.x;
    if (dv && x.min === dv.min && x.max === dv.max) applyDefaultBounds(sym, chart, chartSeries(sym));
    else if (forceRescale || !yOverrideSyms.has(sym)) rescaleYToVisible(chart, sym);
    else chart.update('none');
  });
}

async function ensureHolidaysLoaded() {
  if (saHolidaySet.size === 0) saHolidaySet = await fetchSaHolidaySet();
  setHolidays(saHolidaySet);
}

// Seasonally-adjusted yield for a single quote, using the real bond's coupon/maturity
// (bondMeta, from fetchTipsBondMeta). tradeDateStr is "MM/DD/YYYY" (getEtDateStr format);
// settlement is T+1 bond trading day from the trade date (see knowledge/DATA_DICTIONARY.md
// #settlement-date). The SA Price Factor and the SA Yield are calculated by
// shared/src/sa-yields.js#saYieldsFromTipsYields, the one implementation (1.3.2); this function
// supplies the Settlement Date and the price that the quoted Yield implies. Returns null if any
// required input isn't available yet.
function saYieldForQuote(yieldPct, tradeDateStr, bondMeta, holidaySet, saRows) {
  if (!saRows || !bondMeta) return null;
  const [mm, dd, yyyy] = tradeDateStr.split('/').map(Number);
  const tradeDate = new Date(yyyy, mm - 1, dd);
  const settle = nextBusinessDay(tradeDate, holidaySet);
  const mature = bondMeta.maturity;
  if (!mature || settle >= mature) return null;
  const price = priceFromYield(yieldPct / 100, bondMeta.coupon, settle, mature);
  if (price == null) return null;
  const [sa] = saYieldsFromTipsYields([{
    price, coupon: bondMeta.coupon, maturity: toIsoDate(mature), maturityDate: mature, settlementDate: toIsoDate(settle),
  }], saRows);
  return isNaN(sa.saYield) ? null : sa.saYield * 100;
}

// Bond identity per point: today's point uses CNBC's live-fetched bond (empirically
// confirmed); every other point resolves the bond that was actually in effect on that
// trade date via TipsRef.csv + resolveTipsBond() (cnbc-rollover-log.js). Cached
// per unique trade date since many intraday points share the same date.
function computeSaSeries(sym, data) {
  const liveMeta = tipsBondMeta && tipsBondMeta[sym];
  if (!SA_SYMBOLS.has(sym) || !data || !refCpiSaRows || (!liveMeta && !tipsRefRows)) return [];
  const todayStr = getEtDateStr(new Date());
  const metaByDate = new Map();
  return data.map(p => {
    const tradeDateStr = getEtDateStr(p.x);
    let bondMeta = metaByDate.get(tradeDateStr);
    if (bondMeta === undefined) {
      if (tradeDateStr === todayStr && liveMeta) {
        bondMeta = liveMeta;
      } else {
        const [mm, dd, yyyy] = tradeDateStr.split('/').map(Number);
        bondMeta = resolveTipsBond(new Date(yyyy, mm - 1, dd), sym, tipsRefRows);
      }
      metaByDate.set(tradeDateStr, bondMeta);
    }
    const saY = saYieldForQuote(p.y, tradeDateStr, bondMeta, saHolidaySet, refCpiSaRows);
    return { x: p.x, y: saY };
  });
}

// Refreshes the SA overlay line + sidebar reading on every SA-eligible chart from the
// currently loaded rangeData. Called after data updates and on toggle change. forceRescale
// bypasses yOverrideSyms (a prior manual Y-zoom) — used when the toggle itself changes what's
// displayed, per the "checkbox that changes displayed data always auto-fits Y" convention.
function refreshSaOverlays(forceRescale = false) {
  SA_SYMBOLS.forEach(sym => {
    const chart = charts[sym];
    if (chart && chart.data.datasets[1]) {
      chart.data.datasets[1].data = (showMarket && showSaYieldTS) ? computeSaSeries(sym, plotSeries(chartSeries(sym))) : [];
      if (forceRescale || !yOverrideSyms.has(sym)) rescaleYToVisible(chart, sym);
      else chart.update('none');
    }
  });
}

// Refreshes the raw (quoted) line on every SA-eligible (TIPS) chart per the "Show TIPS
// yields: Quoted" toggle. Nominal Treasury charts have no SA counterpart and are never
// gated by this — their raw line is always shown, set directly in updateCharts.
function refreshQuotedOverlays(forceRescale = false) {
  SA_SYMBOLS.forEach(sym => {
    const chart = charts[sym];
    if (!chart || !chart.data.datasets[0]) return;
    chart.data.datasets[0].data = (showMarket && showQuotedYieldTS) ? (plotSeries(chartSeries(sym)) || []) : [];
    if (forceRescale || !yOverrideSyms.has(sym)) rescaleYToVisible(chart, sym);
    else chart.update('none');
  });
}

// ET midnight, `adjust`ed from today's ET calendar date (e.g. N years/days back) — DST-aware
// via makeEtMoment. A plain `new Date(); setHours(0,0,0,0)` anchors to the BROWSER's local
// midnight instead, which is wrong here: feed timestamps are ET wall-clock (some stamped
// 00:00 ET, some 15:00 ET), and a browser west of Eastern (Mountain, Pacific) has its own
// local midnight fall AFTER ET midnight of the same calendar day — excluding that ET day's
// 00:00-stamped point and landing the cutoff one day late.
function etCutoff(adjust) {
  const [m, d, y] = getEtDateStr(new Date()).split('/').map(Number);
  const t = new Date(y, m - 1, d);
  adjust(t);
  return makeEtMoment(t.getFullYear(), t.getMonth(), t.getDate(), 0);
}

// The cutoff of a preset range: midnight ET of the date 2 or 10 days, or 1, 2, 3, 10 or 50 years, before today.
function rangeCutoff(range) {
  return etCutoff(t => {
    if (range === '2D') t.setDate(t.getDate() - 2); else if (range === '10D') t.setDate(t.getDate() - 10);
    else if (range === '1Y') t.setFullYear(t.getFullYear() - 1); else if (range === '2Y') t.setFullYear(t.getFullYear() - 2); else if (range === '3Y') t.setFullYear(t.getFullYear() - 3); else if (range === '10Y') t.setFullYear(t.getFullYear() - 10); else if (range === 'ALL') t.setFullYear(t.getFullYear() - 50);
  });
}

async function fetchOne(symbol, range, force = false) {
  if (range === 'Custom') {
    const history = await fetchHistory(symbol);
    const startMs = customStartDate ? customStartDate.getTime() : 0;
    const endMs = customEndDate ? customEndDate.getTime() : Date.now();
    let combined = (history || []).filter(p => p.x.getTime() >= startMs && p.x.getTime() < endMs && !isWeekendEt(p.x));
    if (endMs > Date.now() - 5 * 86400000) {
      const tipKey = `${symbol}_5Dtip`;
      let liveTip = liveCache[tipKey];
      if (!liveTip || force) {
        console.log(`%c[CNBC] %cFetching 5D tip for ${symbol}...`, "color: #2563eb; font-weight: bold", "color: inherit");
        liveTip = await fetchLive(symbol, '5D');
        if (liveTip) liveCache[tipKey] = liveTip;
      }
      if (liveTip) {
        const lastHistTime = combined.length > 0 ? combined[combined.length - 1].x.getTime() : 0;
        // Live points must respect the chosen start date too — not just the last stored
        // history point. Without the startMs floor, a symbol whose history has no point
        // inside the window (e.g. the sparse US5YTIPS) would let pre-start live bars leak in.
        const newPoints = liveTip.filter(p => p.x.getTime() > lastHistTime && p.x.getTime() >= startMs && p.x.getTime() < endMs && !isWeekendEt(p.x));
        combined = [...combined, ...newPoints];
      }
    }
    return combined;
  }
  const is2D = range === '2D', is10D = range === '10D';
  if (is2D || is10D) {
    const providerRange = is2D ? '1D' : '5D', cacheKey = `${symbol}_${providerRange}`;
    const tipKey = `${symbol}_5Dtip`;
    const fetchTasks = [];
    if (!force && liveCache[cacheKey]) {
      // Use cache
    } else {
      console.log(`%c[CNBC] %cFetching ${providerRange} for ${symbol}`, "color: #2563eb; font-weight: bold", "color: inherit");
      // Only cache a non-empty result — a transient CNBC hiccup that returns 0 bars
      // would otherwise get stuck cached for the rest of the session (every later
      // range switch reads the same empty cache entry instead of retrying).
      fetchTasks.push(fetchLive(symbol, providerRange).then(live => { if (live && live.length > 0) liveCache[cacheKey] = live; }));
    }
    if (is2D && (force || !liveCache[tipKey])) {
      console.log(`%c[CNBC] %cFetching 5D tip for metrics: ${symbol}`, "color: #2563eb; font-weight: bold", "color: inherit");
      fetchTasks.push(fetchLive(symbol, '5D').then(live => { if (live && live.length > 0) liveCache[tipKey] = live; }));
    }
    if (fetchTasks.length > 0) await Promise.all(fetchTasks);
    const data = liveCache[cacheKey] || [];
    const cutoff = rangeCutoff(range);
    const filtered = data.filter(p => p.x >= cutoff && !isWeekendEt(p.x));
    if (filtered.length > 0) return filtered;
    // CNBC returned nothing at all for this symbol/tier (see fetchArchiveFallback above) —
    // fall back to the last archived day rather than showing nothing on the chart. The
    // "TIPS latest"/"Treasuries latest" status labels no longer key off this fallback — they
    // track the live quote-time (see resolveGroupLatest), same as the sidebar yield table.
    const fallback = await fetchArchiveFallback(symbol, providerRange);
    if (fallback && fallback.length > 0) return fallback.slice();
    return filtered;
  } else {
    const cutoff = rangeCutoff(range);
    if (range === '1Y' || range === '2Y' || range === '3Y') {
      // Daily bars from provider 6M (~3Y), the same feed cnbc.com uses, kept per symbol and reused
      // unless missing, not reaching the cutoff, or the user asked for a fresh read (force); then
      // the 5D bars are appended, and Yield history (S6) fills the span older than the first daily
      // bar (2.1.2).
      // CNBC's 6M timeRange is unreliable per-symbol: it returns a fully-null payload (not an
      // empty array) for some symbols regardless of retry (observed 2026-08-20: US2YTIPS and
      // US10YTIPS, consistently, while every other symbol's 6M feed works). Since the shorter
      // tiers return the same daily-resolution data just shallower (3M ~2yr, 1M ~1yr — not
      // literally "3 months"/"1 month" despite the name), fall back through them rather than
      // showing no data at all for an affected symbol. The cache is keyed per-symbol (not per-
      // range), so it must be depth-checked against the current cutoff on every use — otherwise
      // a shallow fallback cached while on 1Y/2Y silently starves 3Y of its extra year forever.
      const cacheKey = `${symbol}_6Mdaily`;
      let daily = liveCache[cacheKey];
      // A prior call may have cached a shallow fallback (3M/1M) because 6M failed at the time.
      // That cache is valid for a shorter range but not for a longer one needing more look-back
      // (e.g. cached via 3M's ~2yr reach, then the user switches to 3Y) — reusing it as-is would
      // silently truncate history instead of showing the requested range. Retry the deeper tiers
      // whenever the cached data doesn't already reach back past the current cutoff.
      const needsDeeper = !daily || daily.length === 0 || daily[0].x > cutoff;
      if (needsDeeper || force) {
        console.log(`%c[CNBC] %cFetching 6M daily for ${symbol}...`, "color: #2563eb; font-weight: bold", "color: inherit");
        let fresh = await fetchLive(symbol, '6M');
        if (!fresh || fresh.length === 0) fresh = await fetchLive(symbol, '3M');
        if (!fresh || fresh.length === 0) fresh = await fetchLive(symbol, '1M');
        // Only replace the cache with a result that's at least as deep as what's already there —
        // never let a shallower retry regress an already-cached deeper series.
        if (fresh && fresh.length > 0 && (!daily || daily.length === 0 || fresh[0].x <= daily[0].x)) {
          daily = fresh;
          liveCache[cacheKey] = fresh;
        }
      }
      const livePortion = (daily || []).filter(p => p.x >= cutoff && !isWeekendEt(p.x));
      // CNBC's daily tiers can be non-empty overall yet still miss the most recent day
      // specifically (observed 2026-08-22: US5YTIPS's 6M tier had bars through 2025-08-13,
      // then jumped straight to today, skipping 8/21 entirely — while its own 3M tier did
      // have 8/21). The waterfall above only retries a shallower tier when the deeper one
      // comes back completely empty, not when it's merely missing its tail, so it wouldn't
      // have caught this. Appending the latest live 5D point directly — same "baseline +
      // live tip" pattern used for Custom range and 10Y/ALL — sidesteps needing to detect
      // that tier-by-tier and keeps the latest available point consistent across every range.
      const tipKey = `${symbol}_5Dtip`;
      let liveTip = liveCache[tipKey];
      if (!liveTip || force) {
        liveTip = await fetchLive(symbol, '5D');
        if (liveTip) liveCache[tipKey] = liveTip;
      }
      let withTip = livePortion;
      if (liveTip) {
        const lastTime = livePortion.length > 0 ? livePortion[livePortion.length - 1].x.getTime() : 0;
        const newPoints = liveTip.filter(p => p.x.getTime() > lastTime && p.x >= cutoff && !isWeekendEt(p.x));
        withTip = livePortion.concat(newPoints);
      }
      // Even after all three CNBC tiers, a symbol-specific outage can leave `daily` capped
      // well short of the requested range (e.g. 6M down, 3M's ~2yr reach doesn't cover 3Y).
      // Fill the gap older than CNBC's earliest bar from the same R2 history store the
      // 10Y/ALL branch below uses — reliable, but weekly/quarterly resolution, so the line
      // goes coarser before that point rather than showing a truncated range.
      if (!daily || daily.length === 0 || daily[0].x > cutoff) {
        const dailyFloor = daily && daily.length ? daily[0].x.getTime() : Infinity;
        const history = await fetchHistory(symbol);
        const historyPortion = (history || []).filter(p => p.x >= cutoff && p.x.getTime() < dailyFloor);
        return historyPortion.concat(withTip);
      }
      return withTip;
    } else {
      // 10Y, ALL: history.json (accumulated daily-resolution store; coarser CNBC feeds supplemented by past daily captures)
      // plus the latest live points appended from CNBC's 5D feed — same "baseline + live tip"
      // pattern as Custom range. The once-daily R2 baseline (refreshed by updateYieldsHistory.js
      // at 17:00 ET weekdays) can lag behind what other ranges already show live — if that
      // scheduled job hasn't run yet today, or failed for a symbol, the baseline's last point
      // can be a day or more stale even though 1Y/2Y/3Y/2D/10D already have it. Appending here
      // means the latest available point is consistent across every range rather than only
      // some of them; a genuinely long-stale symbol still shows a real gap between its last
      // baseline point and the live tip's own ~5-day reach, rather than a fabricated bridge.
      console.log(`%c[R2] %cLoading history for ${symbol}...`, "color: #ea580c; font-weight: bold", "color: inherit");
      const history = await fetchHistory(symbol);
      const base = (history || []).filter(p => p.x >= cutoff);
      const tipKey = `${symbol}_5Dtip`;
      let liveTip = liveCache[tipKey];
      if (!liveTip || force) {
        liveTip = await fetchLive(symbol, '5D');
        if (liveTip) liveCache[tipKey] = liveTip;
      }
      if (liveTip) {
        const lastBaseTime = base.length > 0 ? base[base.length - 1].x.getTime() : 0;
        const newPoints = liveTip.filter(p => p.x.getTime() > lastBaseTime && p.x >= cutoff && !isWeekendEt(p.x));
        return base.concat(newPoints);
      }
      return base;
    }
  }
}

async function fetchLive(symbol, range) {
  try {
    const response = await fetchWithTimeout(buildUrl(symbol, range));
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const json = await response.json();
    const priceBars = json?.data?.chartData?.priceBars || [];
    const parsed = priceBars.map(bar => { let v = bar.close; if (typeof v === "string" && v.endsWith("%")) v = v.slice(0, -1); return { x: parseSourceTime(bar.tradeTime), y: parseFloat(v) }; });
    // isNaN(p.x) coerces the Date via valueOf — catches an Invalid Date (e.g. a broken
    // Intl/timezone environment feeding parseSourceTime a value it can't converge on),
    // which a bare `p.x` truthiness check misses since a Date object is always truthy
    // even when its internal time value is NaN.
    const valid = parsed.filter(p => p.x && !isNaN(p.x) && !isNaN(p.y));
    if (valid.length < parsed.length) console.warn(`${symbol} ${range}: dropped ${parsed.length - valid.length} bar(s) with an invalid date — check Intl/timezone support in this browser environment`);
    return valid;
  } catch (err) {
    console.warn(`Live fetch failed for ${symbol}:`, err);
    return null;
  }
}

// A day's archive file never changes once written, so a fetched file is kept for the session; a
// missing or failed read is not kept, so a later update retries it.
const archiveMinuteCache = new Map();
async function fetchArchiveMinuteBars(symbol, dateStr) {
  const key = `${symbol}|${dateStr}`;
  if (!archiveMinuteCache.has(key)) {
    archiveMinuteCache.set(key, (async () => {
      const archive = await fetchIntradayArchiveDay(symbol, dateStr);
      const bars = archive?.feeds?.['1D']?.bars;
      if (!bars || bars.length === 0) { archiveMinuteCache.delete(key); return null; }
      return bars.map(b => ({ x: parseSourceTime(b.raw), y: parseFloat(String(b.close).replace('%', '')) })).filter(p => p.x && !isNaN(p.x) && !isNaN(p.y));
    })());
  }
  return archiveMinuteCache.get(key);
}

function etYmdKey(date) { const [m, d, y] = getEtDateStr(date).split('/'); return `${y}${m.padStart(2, '0')}${d.padStart(2, '0')}`; }
function nextYmd(s) { return new Date(Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8) + 1)).toISOString().slice(0, 10).replace(/-/g, ''); }
function isWeekendYmd(s) { return [0, 6].includes(new Date(Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8))).getUTCDay()); }

// The Time Series chart series for a Custom range: `daily` (what fetchOne assembled) layered with
// the finest bars available, one-minute from the live 1D feed and the Intraday archive (S18),
// five-minute from the live 5D feed, per knowledge/2.1_Assemble_Range_Data.md (2.1.4).
async function fetchCustomChartSeries(symbol, daily, force) {
  const startMs = customStartDate ? customStartDate.getTime() : 0, endMs = customEndDate ? customEndDate.getTime() : Date.now();
  const now = Date.now(), todayStr = etYmdKey(new Date(now));
  const fiveMin = liveCache[`${symbol}_5Dtip`] || [];
  let liveMinute = [];
  if (endMs > now - 5 * 86400000) {
    const key = `${symbol}_1D`;
    if (force || !liveCache[key]) { const live = await fetchLive(symbol, '1D'); if (live && live.length > 0) liveCache[key] = live; }
    liveMinute = (liveCache[key] || []).filter(p => +p.x >= startMs && +p.x < endMs);
  }
  const liveFirst = liveMinute.length > 0 ? etYmdKey(liveMinute[0].x) : null;
  // The window's most recent weekdays, oldest first: enough to cover the archive read cap plus
  // the days the live feed already covers.
  const weekdays = [];
  const lastMs = Math.min(endMs, now) - 1;
  for (let back = 0; back < 25; back++) {
    const dayMs = lastMs - back * 86400000;
    if (dayMs < startMs) break;
    const ds = etYmdKey(new Date(dayMs));
    if (!isWeekendYmd(ds) && !weekdays.includes(ds)) weekdays.unshift(ds);
  }
  const dates = archiveDatesToRead(weekdays, liveFirst, todayStr, nextYmd).filter(ds => !isWeekendYmd(ds));
  const archived = await Promise.all(dates.map(ds => fetchArchiveMinuteBars(symbol, ds)));
  const minute = liveMinute.concat(...archived.filter(Boolean));
  return layerCustomSeries({ daily, fiveMin, minute, startMs, endMs, etDay: getEtDateStr, isWeekend: isWeekendEt });
}

function snapXMax(date) {
  const d = new Date(date);
  if (activeRange === '2D') { d.setTime(d.getTime() + 15 * 60 * 1000); }
  else if (activeRange === '10D') { d.setTime(d.getTime() + 15 * 60 * 1000); }
  else { d.setDate(d.getDate() + 3); }
  return d;
}

function applyDefaultBounds(sym, chart, data) {
  if (!data || data.length === 0) {
    if (activeRange === 'Custom' && customStartDate && customEndDate) {
      chart.options.scales.x.min = customStartDate.getTime();
      chart.options.scales.x.max = customEndDate.getTime();
      chart.update('none');
    }
    return;
  }
  if (activeRange === '2D') {
    const lastDayStr = getEtDateStr(data[data.length-1].x), dayP = data.filter(p => getEtDateStr(p.x) === lastDayStr);
    if (dayP.length > 0) {
      const dayStart = dayP[0].x.getTime(); let prevDayP = [];
      for (let i = data.length-1; i >= 0; i--) { if (getEtDateStr(data[i].x) !== lastDayStr) { prevDayP = data.filter(p => getEtDateStr(p.x) === getEtDateStr(data[i].x)); break; } }
      if (prevDayP.length > 0) { if (dayStart - prevDayP[prevDayP.length-1].x.getTime() > 24*3600*1000) chart.options.scales.x.min = dayStart - 3600*1000; else chart.options.scales.x.min = prevDayP[0].x.getTime(); }
      else chart.options.scales.x.min = dayStart - 3600*1000;
    }
  } else if (activeRange === '10D') {
    const cutoff = new Date(); cutoff.setDate(cutoff.getDate() - 10);
    chart.options.scales.x.min = cutoff.getTime();
  } else {
    chart.options.scales.x.min = activeRange === 'Custom' ? customBounds(data).min : data[0].x.getTime();
  }
  chart.options.scales.x.max = xMaxAnchors[sym] ?? snapXMax(data[data.length-1].x).getTime();
  // The CMT points of the range are inside the bounds. The last one is later than the last Yield on a day the bond market closes before 15:30 ET.
  const cmt = showCmt ? plotSeries(cmtSeries(sym)) : null;
  if (cmt && cmt.length) {
    chart.options.scales.x.min = Math.min(chart.options.scales.x.min, +cmt[0].x);
    chart.options.scales.x.max = Math.max(chart.options.scales.x.max, +cmt[cmt.length - 1].x);
  }
  // Use data bounds directly — chart.scales.x.min may be uninitialized on first load
  applyXTimeUnit(chart, unitSpanPos());
  chart.update('none');
  defaultViews[sym] = { min: chart.scales.x.min, max: chart.scales.x.max };
  rescaleYToVisible(chart, sym);
}

// Refresh Data keeps a zoomed chart's window (see restoreChartViews). A chart still at its default
// view is reset as usual, since the new default bounds already cover the new data.
const defaultViews = {}; // sym -> { min, max } the x window applyDefaultBounds last set
function captureChartViews() {
  const views = {};
  Object.entries(charts).forEach(([sym, chart]) => {
    const x = chart.scales.x, def = defaultViews[sym], data = chartSeries(sym);
    if (!def || !data || data.length === 0) return;
    if (Math.abs(x.min - def.min) < 1000 && Math.abs(x.max - def.max) < 1000) return;
    views[sym] = { min: x.min, max: x.max, lastX: +data[data.length - 1].x, yOverride: yOverrideSyms.has(sym), ymin: chart.scales.y.min, ymax: chart.scales.y.max, ystep: chart.options.scales.y.ticks.stepSize };
  });
  return views;
}

// A window whose right edge was at or beyond the old latest point slides forward by the new data's
// extent, so the latest point stays visible with the same width; any other window is kept as is.
// With Sync Zoom & Pan on, every chart slides by the same amount.
// With Sync Zoom & Pan on, a chart that had no zoom of its own (one just added) takes the window the
// others hold.
function keepSyncedWindow(views) {
  if (!syncXAxis) return;
  const src = Object.keys(views).map(s => charts[s]).find(Boolean);
  if (src) syncAllChartsX(src);
}

// Runs a change that is not a new range or new dates (a symbol checked or unchecked), keeping every
// chart's zoom: the views are captured before the change builds or removes charts.
async function keepZoomDuring(change) {
  const views = captureChartViews();
  await change();
  restoreChartViews(views);
  keepSyncedWindow(views);
}

function restoreChartViews(views) {
  const syms = Object.keys(views).filter(s => charts[s] && chartSeries(s) && chartSeries(s).length > 0);
  if (syms.length === 0) return;
  const newLast = s => { const d = chartSeries(s); return +d[d.length - 1].x; };
  const sharedDelta = syncXAxis ? Math.max(0, Math.max(...syms.map(newLast)) - Math.max(...syms.map(s => views[s].lastX))) : null;
  isUpdatingData = true;
  syms.forEach(sym => {
    const v = views[sym], chart = charts[sym];
    const slide = v.max >= v.lastX ? (sharedDelta ?? Math.max(0, newLast(sym) - v.lastX)) : 0;
    chart.options.scales.x.min = v.min + slide; chart.options.scales.x.max = v.max + slide;
    applyXTimeUnit(chart, unitSpanPos());
    chart.update('none');
    if (v.yOverride) {
      chart.options.scales.y.min = v.ymin; chart.options.scales.y.max = v.ymax; chart.options.scales.y.ticks.stepSize = v.ystep;
      yOverrideSyms.add(sym); chart.update('none');
    } else rescaleYToVisible(chart, sym);
  });
  isUpdatingData = false;
}

function rescaleYToVisible(chart, sym) {
  const raw = plotSeries(chartSeries(sym)); if (!raw || raw.length === 0) return;
  const xMin = chart.options.scales.x.min ?? chart.scales.x.min, xMax = chart.options.scales.x.max ?? chart.scales.x.max;
  // Bounds are fit only to whichever line(s) are actually shown — the "Show TIPS yields"
  // toggles (Quoted/SA) hide a line's chart.data but rangeData[sym] always has the raw
  // series, so gate it here too or the Y-axis would still fit hidden quoted data.
  const data = (!showMarket || (SA_SYMBOLS.has(sym) && !showQuotedYieldTS)) ? [] : raw;
  const saData = (showMarket && showSaYieldTS && SA_SYMBOLS.has(sym) && chart.data.datasets[1]) ? chart.data.datasets[1].data : [];
  const cmtData = chart.data.datasets.find(d => d.tag === 'cmt')?.data ?? [];
  const allPoints = data.concat(saData, cmtData);
  const visible = allPoints.filter(p => { const t = +p.x; return p.y != null && t >= xMin && t <= xMax; }); if (visible.length === 0) return;
  const bounds = snapYBounds(Math.min(...visible.map(p=>p.y)), Math.max(...visible.map(p=>p.y)));
  chart.options.scales.y.min = bounds.min; chart.options.scales.y.max = bounds.max; chart.options.scales.y.ticks.stepSize = bounds.step; chart.update('none');
}

// A symbol's chart-bar feed can freeze or fall back to an archived day during a CNBC outage
// while its live quote keeps updating (see knowledge/2.5_Render_Time_Series.md) — this detects that
// divergence so 2D/10D charts can visually bridge the gap instead of looking complete when
// they aren't. 30 min tolerates the feed's normal per-bar cadence/lag without false-flagging.
const STALE_GAP_MS = 30 * 60 * 1000;
function staleQuoteTime(sym, data) {
  if (!data || data.length === 0) return null;
  const quoteTime = latestQuotes[sym]?.time;
  if (!quoteTime) return null;
  return (quoteTime.getTime() - data[data.length - 1].x.getTime() > STALE_GAP_MS) ? quoteTime : null;
}

function updateDynamicTicks(chart, data, sym) {
  if (!data || data.length === 0) return;
  const bounds = snapYBounds(Math.min(...data.map(p=>p.y)), Math.max(...data.map(p=>p.y)));
  chart.options.scales.y.min = bounds.min; chart.options.scales.y.max = bounds.max; chart.options.scales.y.ticks.stepSize = bounds.step;
  if (intradayRange()) {
    const annotations = {}, nowTs = Date.now(), shadeTo = activeRange === 'Custom' ? +data[data.length - 1].x : nowTs, [fm, fd, fy] = getEtDateStr(data[0].x).split('/').map(Number);
    let current = makeEtMoment(fy, fm - 1, fd, 0), dayIdx = 0, AH_BG = 'rgba(148, 163, 184, 0.13)';
    while (!compactOn() && current.getTime() <= shadeTo) {
      const etStr = getEtDateStr(current), [m, d, y] = etStr.split('/').map(Number), mid = makeEtMoment(y, m - 1, d, 0), am8 = makeEtMoment(y, m - 1, d, 8), pm5 = makeEtMoment(y, m - 1, d, 17), next = makeEtMoment(y, m - 1, d + 1, 0);
      if (isWeekendEt(current)) { annotations[`weekend-${dayIdx}`] = { type: 'box', xMin: mid, xMax: next, backgroundColor: AH_BG, borderWidth: 0, drawTime: 'beforeDatasetsDraw' }; }
      else { annotations[`pre-${dayIdx}`] = { type: 'box', xMin: mid, xMax: am8, backgroundColor: AH_BG, borderWidth: 0, drawTime: 'beforeDatasetsDraw' }; annotations[`aft-${dayIdx}`] = { type: 'box', xMin: pm5, xMax: next, backgroundColor: AH_BG, borderWidth: 0, drawTime: 'beforeDatasetsDraw' }; const dayD = data.filter(p => getEtDateStr(p.x) === etStr); if (dayD.length > 0) { const dMin = dayD[0].x, dMax = dayD[dayD.length-1].x; if (am8 >= dMin && am8 <= dMax) annotations[`am8-${dayIdx}`] = { type: 'line', xMin: am8, xMax: am8, borderColor: 'rgba(15,23,42,0.4)', borderWidth: 1.5, borderDash: [4,4] }; if (pm5 >= dMin && pm5 <= dMax) annotations[`pm5-${dayIdx}`] = { type: 'line', xMin: pm5, xMax: pm5, borderColor: 'rgba(15,23,42,0.4)', borderWidth: 1.5, borderDash: [4,4] }; } }
      current = next; dayIdx++;
    }
    const quoteTime = sym && activeRange !== 'Custom' ? staleQuoteTime(sym, data) : null;
    if (quoteTime) {
      const lastPoint = data[data.length - 1];
      annotations['stale-bridge'] = { type: 'line', xMin: lastPoint.x, xMax: nowTs, yMin: lastPoint.y, yMax: lastPoint.y, borderColor: chart.data.datasets[0].borderColor, borderWidth: 1.5, borderDash: [3, 3], drawTime: 'afterDatasetsDraw' };
    }
    chart.options.plugins.annotation.annotations = annotations;
  } else { chart.options.plugins.annotation.annotations = {}; }
}

// Per group (TIPS / Nominal): the live quote-time — matching the sidebar's own always-live
// yield readings (see updateCharts()) — falling back to the chart feed's own last-bar time
// only if the quote fetch itself failed for the group's reference symbol. This label sits
// directly under the sidebar yield table, so it tracks the same freshness the table shows,
// not the (possibly archived/stale) data drawn on the charts.
function resolveGroupLatest(quoteTime, tsList) {
  return quoteTime || (tsList.length > 0 ? new Date(Math.max(...tsList.map(d => d.getTime()))) : null);
}

async function fetchAllData(force = false) {
  const statusEl = document.getElementById('fetchStatus');
  statusEl.textContent = `Updating...`;
  const allSyms = Object.keys(AVAILABLE_SYMBOLS);
  const tsListTips = [], tsListNominal = [];

  const [, quotes] = await Promise.all([
    Promise.all(allSyms.map(async sym => {
      const data = await fetchOne(sym, activeRange, force);
      rangeData[sym] = data;
      if (activeRange === 'Custom' && activeSymbols.has(sym)) chartData[sym] = await fetchCustomChartSeries(sym, data || [], force);
      else delete chartData[sym];
      const isTips = sym.endsWith('TIPS');
      const tsList = isTips ? tsListTips : tsListNominal;
      if (data && data.length > 0) tsList.push(data[data.length - 1].x);
    })),
    fetchLatestQuotes(allSyms)
  ]);
  latestQuotes = quotes;

  latestDataTimeTips = resolveGroupLatest(quotes['US10YTIPS']?.time, tsListTips);
  latestDataTimeNominal = resolveGroupLatest(quotes['US10Y']?.time, tsListNominal);
  updateStatusMessage();
}

// Batched across all symbols in one request (the REST quote service accepts a
// pipe-separated symbol list) rather than one fetch per symbol.
async function fetchLatestQuotes(symbols) {
  const result = {};
  try {
    const url = `https://quote.cnbc.com/quote-html-webservice/restQuote/symbolType/symbol?symbols=${symbols.join('|')}&requestMethod=itv&noform=1&partnerId=2&fund=1&exthrs=1&output=json&events=1`;
    const response = await fetchWithTimeout(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const json = await response.json();
    const quotes = json?.FormattedQuoteResult?.FormattedQuote || [];
    for (const q of quotes) {
      const t = q.last_time ? new Date(q.last_time) : null;
      const y = q.last ? parseFloat(String(q.last).replace('%', '')) : null;
      const prevClose = q.previous_day_closing ? parseFloat(String(q.previous_day_closing).replace('%', '')) : null;
      result[q.symbol] = {
        time: t && !isNaN(t) ? t : null,
        yield: y != null && !isNaN(y) ? y : null,
        prevClose: prevClose != null && !isNaN(prevClose) ? prevClose : null
      };
    }
  } catch (err) {
    console.warn(`Quote fetch failed for ${symbols.join(',')}:`, err);
  }
  return result;
}

function updateStatusMessage() {
  const statusEl = document.getElementById('fetchStatus');
  const fmt = d => d.toLocaleString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }) + ' ET';
  const statusHtml = `<span class="fs-label">TIPS latest:</span><span class="fs-val">${latestDataTimeTips ? fmt(latestDataTimeTips) : 'No data'}</span>`
    + `<span class="fs-label">Treasuries latest:</span><span class="fs-val">${latestDataTimeNominal ? fmt(latestDataTimeNominal) : 'No data'}</span>`;
  statusEl.innerHTML = statusHtml;
}

// The sidebar's "Updated" column: the time of each symbol's latest plotted point, which differs by
// symbol because CNBC publishes a symbol's bars only when it quotes.
function latestPointTime(series) { return series && series.length > 0 ? series[series.length - 1].x : null; }
function formatUpdated(date) {
  if (!date) return '';
  const p = ET_HM_FMT.formatToParts(date).reduce((a, pt) => ({ ...a, [pt.type]: pt.value }), {});
  return getEtDateStr(date) === getEtDateStr(new Date()) ? `${p.hour}:${p.minute}` : `${p.month}/${p.day} ${p.hour}:${p.minute}`;
}

function updateCharts() {
  yOverrideSyms.clear();
  isUpdatingData = true;

  Object.keys(charts).forEach(sym => {
    const data = chartSeries(sym), chart = charts[sym], card = document.getElementById(`card-${sym}`);
    if (!data || data.length === 0) {
      if (chart) { chart.data.datasets[0].data = []; chart.update(); }
      if (card && !card.querySelector('.no-data-overlay')) {
        const overlay = document.createElement('div');
        overlay.className = 'no-data-overlay';
        overlay.textContent = 'No data available for this range';
        card.querySelector('.chart-container').appendChild(overlay);
      }
      return;
    }

    if (card) { const ov = card.querySelector('.no-data-overlay'); if (ov) ov.remove(); }

    if (chart) {
      chart.options.scales.x.compact = compactOn();
      chart.data.datasets[0].data = (!showMarket || (SA_SYMBOLS.has(sym) && !showQuotedYieldTS)) ? [] : plotSeries(data);
      chart.options.scales.x.time.unit = undefined;
      chart.options.scales.x.time.displayFormats = { month: 'MMM yyyy', year: 'yyyy' };
      updateDynamicTicks(chart, data, sym);
      chart.resetZoom();
      // If this chart's feed is stale relative to its live quote (see staleQuoteTime), the
      // default view extends out to "now" rather than stopping at the last plotted point —
      // otherwise the dashed stale-bridge line drawn above wouldn't be visible without the
      // user manually panning/zooming to find it.
      const staleTo = (activeRange === '2D' || activeRange === '10D') && staleQuoteTime(sym, data);
      // The anchor is the latest point drawn: with non-trading hours hidden, that is the last point inside trading hours.
      const drawn = plotSeries(data), anchorData = drawn && drawn.length > 0 ? drawn : data;
      xMaxAnchors[sym] = activeRange === 'Custom' ? customBounds(anchorData).max : snapXMax(staleTo ? new Date() : anchorData[anchorData.length - 1].x).getTime();
      applyDefaultBounds(sym, chart, data);
    }

  });

  Object.keys(AVAILABLE_SYMBOLS).forEach(sym => {
    // "Latest yield" always reads from the live quote service, not the chart-bar feed —
    // the chart feed can be frozen/stale during a CNBC outage (see fetchLatestQuotes)
    // while the quote service stays live. Fall back to the chart feed's own last point
    // only if the quote fetch failed for this symbol.
    const data = rangeData[sym];
    const quote = latestQuotes[sym];
    const updatedEl = document.getElementById(`updated-${sym}`);
    if (updatedEl) updatedEl.textContent = formatUpdated(latestPointTime(chartSeries(sym)));
    // Prefer the 10-day-span `_5D` cache, then the 2D view's own already-fetched `_5Dtip`
    // (same full 5D fetch, cached under a different key — see fetchOne), before falling
    // back to the ~1-2 day `_1D` cache. CNBC's `1D` provider range is a rolling window that
    // can slide forward far enough (e.g. over a weekend) to no longer contain the previous
    // trading day's actual session-close bar — only its overnight tail — which otherwise
    // starves the closeP walk below and silently falls through to the prevClose fallback.
    const calculationData = (liveCache[`${sym}_5D`] || liveCache[`${sym}_5Dtip`] || liveCache[`${sym}_1D`] || data);
    const chartLatest = (calculationData && calculationData.length > 0) ? calculationData[calculationData.length - 1] : null;
    const currentY = quote?.yield != null ? quote.yield : (chartLatest ? chartLatest.y : null);
    if (currentY == null) return;

    // Day change prefers the app's own documented 17:05 ET session-close reference (walked
    // back through the chart-bar feed — see knowledge/2.3_Calculate_Day_Change.md),
    // deliberately distinct from CNBC's own previous_day_closing. Only when
    // that reference is unreachable (chart feed frozen/stale) does it fall back to the quote
    // service's own previous_day_closing, so day change doesn't go blank during an outage.
    //
    // The walk excludes weekend-dated points, same as the chart data itself already does
    // (isWeekendEt, see fetchOne's 2D/10D filtering) — there's never a real trading close on
    // a Saturday or Sunday, so any bar dated one is necessarily a CNBC feed artifact (a
    // trailing live-quote tick can carry a timestamp rolled forward to the current wall-clock
    // day/time despite no trading having occurred). Left in, it would make the walk treat the
    // actual last trading day as "the previous day" and anchor closeP to a bar within that
    // same day's own session instead of walking back to the real previous trading day.
    //
    // Bond-market holidays get the same treatment (isHolidayEt, against saHolidaySet — same
    // set the SA overlay already fetches, best-effort: whatever's loaded by the time this
    // runs, same as every other saHolidaySet consumer). No live trading close exists on one
    // either, so a bar dated one is the same kind of artifact a weekend bar is.
    let closeP = null;
    const realData = calculationData ? calculationData.filter(p => !isWeekendEt(p.x) && !isHolidayEt(p.x)) : null;
    const lastReal = (realData && realData.length > 0) ? realData[realData.length - 1] : null;
    if (lastReal) {
      const latestDayET = getEtDateStr(lastReal.x);
      for (let i = realData.length - 1; i >= 0; i--) {
        const p = realData[i], etStr = getEtDateStr(p.x);
        if (etStr !== latestDayET) {
          const pts = ET_FULL_FMT.formatToParts(p.x).reduce((a, pt) => ({ ...a, [pt.type]: pt.value }), {}), ph = +pts.hour;
          if (ph < 17 || (ph === 17 && +pts.minute <= 5)) { closeP = p; break; }
        }
      }
    }
    const changeEl = document.getElementById(`change-${sym}`), yieldEl = document.getElementById(`yield-${sym}`);
    if (yieldEl) yieldEl.textContent = `${currentY.toFixed(3)}%`;
    if (changeEl) {
      if (closeP) {
        const diff = currentY - closeP.y;
        changeEl.textContent = `${diff >= 0 ? '+' : ''}${diff.toFixed(3)}%`;
        changeEl.className = `sym-change ${diff >= 0 ? 'up' : 'down'}`;
        changeEl.title = `Since ${ET_HM_FMT.format(closeP.x)} ET close (${closeP.y.toFixed(3)}%)`;
      } else if (quote?.prevClose != null) {
        const diff = currentY - quote.prevClose;
        changeEl.textContent = `${diff >= 0 ? '+' : ''}${diff.toFixed(3)}%`;
        changeEl.className = `sym-change ${diff >= 0 ? 'up' : 'down'}`;
        changeEl.title = `Since prior close (${quote.prevClose.toFixed(3)}%, CNBC settlement)`;
      } else {
        changeEl.textContent = '---';
      }
    }
  });

  if (activeTab === 'yieldcurves' || activeTab === 'breakeven') updateYieldCurves();
  refreshSaOverlays();
  refreshCmtLines();
  isUpdatingData = false;
}

async function updateAllData(force = false) {
  await Promise.all([fetchAllData(force), ensureHolidaysLoaded(), showCmt ? ensureCmtLoaded(force) : null]);
  updateCharts();
}

const TIPS_SYMBOLS = Object.keys(AVAILABLE_SYMBOLS).filter(s => s.endsWith('TIPS')).sort((a, b) => MATURITY_ORDER[a] - MATURITY_ORDER[b]);
const NOMINAL_SYMBOLS = Object.keys(AVAILABLE_SYMBOLS).filter(s => !s.endsWith('TIPS')).sort((a, b) => MATURITY_ORDER[a] - MATURITY_ORDER[b]);
const BEI_PAIRS = [
  { n: 'US1Y', t: 'US1YTIPS', label: '1Y' },
  { n: 'US2Y', t: 'US2YTIPS', label: '2Y' },
  { n: 'US5Y', t: 'US5YTIPS', label: '5Y' },
  { n: 'US10Y', t: 'US10YTIPS', label: '10Y' },
  { n: 'US30Y', t: 'US30YTIPS', label: '30Y' }
];

function adjustFirstPointToClosingTime(firstPoint) {
  const parts = ET_FULL_FMT.formatToParts(firstPoint).reduce((a, pt) => ({ ...a, [pt.type]: pt.value }), {});
  const y = +parts.year, m = +parts.month - 1, d = +parts.day;
  const hour = +parts.hour, minute = +parts.minute;
  if (hour === 0 && minute === 0) {
    return makeEtMoment(y, m, d, 17);
  }
  return firstPoint;
}

// Read one maturity's yield on a specific ET calendar date, from an arbitrary {x,y} series.
// pickLast=false returns that day's first print (the close, for a historical day); pickLast=true
// returns the last print (the latest reading on the end day). Returns null when the series has
// no print that day, so the curve shows a gap rather than borrowing a value from another date.
// With Hide non-trading hours on, the start reading is the first point inside the opening window
// and the end reading is the last point inside the closing window of the curve. A window is
// [fromMin, toMin] in ET minutes after midnight.
const CURVE_START_WINDOW = [8 * 60, 8 * 60 + 30], CURVE_END_WINDOW = [17 * 60, 17 * 60 + 5];
function etMinutesOfDay(ts) { const p = ET_FULL_FMT.formatToParts(new Date(+ts)).reduce((a, pt) => ({ ...a, [pt.type]: +pt.value }), {}); return p.hour * 60 + p.minute; }
// The opening window of a curve runs from the earliest first point of the session (08:00 through 17:05 ET)
// of any maturity of the curve to 08:30 ET, or to the latest such first point when that is later. The
// closing window runs from 17:00 ET, or from the earliest last point of the session when that is earlier,
// to the latest last point. Every maturity of the curve that quotes on the date has a point in the window.
function curveWindow(syms, dateStr, pickLast) {
  if (!compactOn() || !dateStr) return null;
  const inSession = p => p.d === dateStr && p.m >= CURVE_START_WINDOW[0] && p.m <= CURVE_END_WINDOW[1];
  const edges = syms.map(s => { const pts = (rangeData[s] || []).map(p => ({ d: getEtDateStr(p.x), m: etMinutesOfDay(p.x) })).filter(inSession); return pts.length ? pts[pickLast ? pts.length - 1 : 0].m : null; }).filter(m => m != null);
  if (!edges.length) return pickLast ? CURVE_END_WINDOW : CURVE_START_WINDOW;
  return pickLast ? [Math.min(CURVE_END_WINDOW[0], ...edges), Math.max(...edges)] : [Math.min(...edges), Math.max(CURVE_START_WINDOW[1], ...edges)];
}
function windowLabel(dateStr, win) {
  const hm = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  return `${dateStr}, ${win[0] === win[1] ? hm(win[0]) : hm(win[0]) + '–' + hm(win[1])} ET`;
}

function valueFromSeriesOnDate(data, dateStr, pickLast, win) {
  if (!data || !data.length || !dateStr) return null;
  const pts = data.filter(p => getEtDateStr(p.x) === dateStr && (!win || (etMinutesOfDay(p.x) >= win[0] && etMinutesOfDay(p.x) <= win[1])));
  if (!pts.length) return null;
  return (pickLast ? pts[pts.length - 1] : pts[0]).y;
}

function valueOnDate(sym, dateStr, pickLast, win) {
  return valueFromSeriesOnDate(rangeData[sym], dateStr, pickLast, win);
}

function updateYieldCurves() {
  // The displayed Start/End dates are decided once, from the 10Y TIPS — the one reliable
  // feed. The 5Y TIPS feed is too sparse to drive dates (see knowledge/2.1_Assemble_Range_Data.md).
  // Start = the chosen start date (or, for preset ranges, the first 10Y-TIPS trading day in
  // range); End = the chosen end date. fetchOne already clamps the 10Y-TIPS series to the
  // active window, so its first/last points ARE those dates (and snap past non-trading days).
  // Every maturity on every curve is then read on those exact dates; a maturity with no bar
  // that day is left as a gap.
  // Falls back through this priority list if the primary anchor has no data for the active
  // range (CNBC's per-symbol feed reliability can vary by range — see fetchOne's 1Y/2Y/3Y
  // fallback comment — and a single missing anchor symbol previously blanked every curve,
  // TIPS and Nominal alike, rather than just the anchor's own line).
  const ANCHOR_PRIORITY = ['US10YTIPS', 'US1YTIPS', 'US30YTIPS', 'US2YTIPS'];
  const anchorSym = ANCHOR_PRIORITY.find(s => rangeData[s] && rangeData[s].length) || 'US10YTIPS';
  const refData = plotSeries(rangeData[anchorSym]); // with Hide non-trading hours on, only the points drawn
  const refStart = refData && refData.length ? refData[0] : null;
  const refEnd = refData && refData.length ? refData[refData.length - 1] : null;
  const startDateStr = refStart ? getEtDateStr(refStart.x) : null;
  const endDateStr = refEnd ? getEtDateStr(refEnd.x) : null;
  const sT = refStart ? adjustFirstPointToClosingTime(refStart.x) : null, eT = refEnd ? refEnd.x : null;
  const startLabel = win => sT ? (win ? windowLabel(startDateStr, win) : ET_HM_FMT.format(sT) + ' ET') : '—', endLabel = win => eT ? (win ? windowLabel(endDateStr, win) : ET_HM_FMT.format(eT) + ' ET') : '—';

  // SA overlay data, per SA-eligible symbol, for the active range — reused by both the TIPS
  // curve (direct SA yield) and the BEI curve (Nominal - SA yield). Same "overlay, don't
  // replace" convention as the Time Series SA line (see 2.4_Adjust_For_Seasonality.md).
  const saSeriesBySym = {};
  if (showSaYieldCurve) SA_SYMBOLS.forEach(sym => { saSeriesBySym[sym] = computeSaSeries(sym, rangeData[sym]); });

  // Legend entries labeled "(SA)" are gated on showSaYieldCurve, same as before. Non-"(SA)" (raw/
  // quoted) entries are gated on showQuotedYieldCurve too, but only on charts that actually carry
  // an SA counterpart (TIPS curve, BEI) — the Nominal curve has no SA datasets at all and its
  // Start/End legend entries must always show regardless of the TIPS-scoped Quoted toggle.
  const curveOptions = { animation: false, responsive: true, maintainAspectRatio: false, interaction: { mode: 'index', intersect: false }, scales: { x: { grid: { color: '#f1f5f9' }, ticks: { font: { size: 10, weight: 'bold' }, color: '#000' } }, y: { grid: { color: '#f1f5f9' }, ticks: { font: { size: 9, family: 'monospace', weight: 'bold' }, color: '#000', callback: v => v.toFixed(3) + '%' } } }, plugins: { legend: { display: true, labels: { font: { size: 10, weight: 'bold' }, filter: (item, data) => {
    const label = String(data.datasets[item.datasetIndex].label);
    if (label.includes('CMT')) return showCmt;
    if (!showMarket) return false;
    if (label.includes('(SA)')) return showSaYieldCurve;
    const chartHasSa = data.datasets.some(d => String(d.label).includes('(SA)'));
    return !chartHasSa || showQuotedYieldCurve;
  } } }, tooltip: { callbacks: { label: ctx => `${ctx.dataset.label}: ${ctx.parsed.y == null ? '—' : ctx.parsed.y.toFixed(2)}` } }, zoom: { zoom: { wheel: { enabled: true }, mode: 'xy' }, pan: { enabled: true, mode: 'xy' } } } };

  // saEligible charts always reserve dataset slots 2/3 for the SA overlay (empty when SA is
  // off), so toggling SA doesn't need to recreate the chart — same pattern as the Time Series
  // charts reserving their SA dataset slot. Raw Start/End (dataset 0/1) are gated on
  // showQuotedYieldCurve only when saEligible — the Nominal curve has no SA counterpart, so the
  // TIPS-scoped Quoted toggle never hides it.
  const buildYield = (id, key, syms, saEligible) => {
    const sWin = curveWindow(syms, startDateStr, false), eWin = curveWindow(syms, endDateStr, true), sL = startLabel(sWin), eL = endLabel(eWin);
    const rawGap = !showMarket || (saEligible && !showQuotedYieldCurve);
    const sD = rawGap ? syms.map(() => null) : syms.map(s => valueOnDate(s, startDateStr, false, sWin));
    const eD = rawGap ? syms.map(() => null) : syms.map(s => valueOnDate(s, endDateStr, true, eWin));
    const saSD = saEligible ? syms.map(s => (showMarket && showSaYieldCurve) ? valueFromSeriesOnDate(saSeriesBySym[s], startDateStr, false, sWin) : null) : null;
    const saED = saEligible ? syms.map(s => (showMarket && showSaYieldCurve) ? valueFromSeriesOnDate(saSeriesBySym[s], endDateStr, true, eWin) : null) : null;
    const cmtName = saEligible ? 'R-CMT' : 'CMT', cmtSL = `${cmtName} ${startDateStr || '—'}`, cmtEL = `${cmtName} ${cmtEndDate(syms, endDateStr) || '—'}`;
    const cmtSD = syms.map(s => cmtOnDate(s, startDateStr)), cmtED = syms.map(s => cmtOnDate(s, cmtEndDate(syms, endDateStr)));
    if (yieldCurveCharts[key]) {
      const c = yieldCurveCharts[key];
      c.data.datasets[0].data = sD; c.data.datasets[0].label = sL;
      c.data.datasets[1].data = eD; c.data.datasets[1].label = eL;
      if (saEligible) { c.data.datasets[2].data = saSD; c.data.datasets[2].label = `${sL} (SA)`; c.data.datasets[3].data = saED; c.data.datasets[3].label = `${eL} (SA)`; }
      const n = c.data.datasets.length;
      c.data.datasets[n - 2].data = cmtSD; c.data.datasets[n - 2].label = cmtSL;
      c.data.datasets[n - 1].data = cmtED; c.data.datasets[n - 1].label = cmtEL;
      c.update();
      return;
    }
    const datasets = [
      { label: sL, data: sD, borderColor: '#1a56db', borderDash: [6,3], fill: false, tension: 0.3, spanGaps: true, segment: gapSegmentStyle('#1a56db') },
      { label: eL, data: eD, borderColor: '#dc2626', fill: false, tension: 0.3, spanGaps: true, segment: gapSegmentStyle('#dc2626') }
    ];
    if (saEligible) {
      datasets.push({ label: `${sL} (SA)`, data: saSD, borderColor: SA_COLOR, borderDash: [6,3], fill: false, tension: 0.3, spanGaps: true, segment: gapSegmentStyle(SA_COLOR) });
      datasets.push({ label: `${eL} (SA)`, data: saED, borderColor: SA_COLOR, fill: false, tension: 0.3, spanGaps: true, segment: gapSegmentStyle(SA_COLOR) });
    }
    datasets.push({ label: cmtSL, data: cmtSD, borderColor: CMT_COLOR, borderDash: [6,3], pointBackgroundColor: CMT_COLOR, pointRadius: 3, fill: false, tension: 0.3, spanGaps: true, segment: gapSegmentStyle(CMT_COLOR) });
    datasets.push({ label: cmtEL, data: cmtED, borderColor: CMT_COLOR, pointBackgroundColor: CMT_COLOR, pointRadius: 3, fill: false, tension: 0.3, spanGaps: true, segment: gapSegmentStyle(CMT_COLOR) });
    const ctx = document.getElementById(id).getContext('2d');
    yieldCurveCharts[key] = new Chart(ctx, { type: 'line', data: { labels: syms.map(s => SYMBOL_LABELS[s]), datasets }, options: curveOptions });
  };

  const buildBei = (id, key, pairs) => {
    const beiSyms = pairs.flatMap(p => [p.n, p.t]), sWin = curveWindow(beiSyms, startDateStr, false), eWin = curveWindow(beiSyms, endDateStr, true), sL = startLabel(sWin), eL = endLabel(eWin);
    const sD = (!showMarket || !showQuotedYieldCurve) ? pairs.map(() => null) : pairs.map(p => { const n = valueOnDate(p.n, startDateStr, false, sWin), t = valueOnDate(p.t, startDateStr, false, sWin); return (n == null || t == null) ? null : n - t; });
    const eD = (!showMarket || !showQuotedYieldCurve) ? pairs.map(() => null) : pairs.map(p => { const n = valueOnDate(p.n, endDateStr, true, eWin), t = valueOnDate(p.t, endDateStr, true, eWin); return (n == null || t == null) ? null : n - t; });
    const saBei = (p, dateStr, pickLast, win) => {
      if (!showMarket || !showSaYieldCurve || !SA_SYMBOLS.has(p.t)) return null;
      const n = valueOnDate(p.n, dateStr, pickLast, win), t = valueFromSeriesOnDate(saSeriesBySym[p.t], dateStr, pickLast, win);
      return (n == null || t == null) ? null : n - t;
    };
    const saSD = pairs.map(p => saBei(p, startDateStr, false, sWin));
    const saED = pairs.map(p => saBei(p, endDateStr, true, eWin));
    const cmtBei = (p, dateStr) => { const n = cmtOnDate(p.n, dateStr), r = cmtOnDate(p.t, dateStr); return (n == null || r == null) ? null : n - r; };
    const cmtEnd = cmtEndDate(beiSyms, endDateStr);
    const cmtSD = pairs.map(p => cmtBei(p, startDateStr)), cmtED = pairs.map(p => cmtBei(p, cmtEnd));
    const cmtSL = `CMT BEI ${startDateStr || '—'}`, cmtEL = `CMT BEI ${cmtEnd || '—'}`;
    if (yieldCurveCharts[key]) {
      const c = yieldCurveCharts[key];
      c.data.datasets[4].data = cmtSD; c.data.datasets[4].label = cmtSL;
      c.data.datasets[5].data = cmtED; c.data.datasets[5].label = cmtEL;
      c.data.datasets[0].data = sD; c.data.datasets[0].label = sL;
      c.data.datasets[1].data = eD; c.data.datasets[1].label = eL;
      c.data.datasets[2].data = saSD; c.data.datasets[2].label = `${sL} (SA)`;
      c.data.datasets[3].data = saED; c.data.datasets[3].label = `${eL} (SA)`;
      c.update();
      return;
    }
    const ctx = document.getElementById(id).getContext('2d');
    yieldCurveCharts[key] = new Chart(ctx, {
      type: 'line',
      data: {
        labels: pairs.map(p => p.label),
        datasets: [
          { label: sL, data: sD, borderColor: '#1a56db', borderDash: [6,3], fill: false, tension: 0.3, spanGaps: true, segment: gapSegmentStyle('#1a56db') },
          { label: eL, data: eD, borderColor: '#dc2626', fill: false, tension: 0.3, spanGaps: true, segment: gapSegmentStyle('#dc2626') },
          { label: `${sL} (SA)`, data: saSD, borderColor: SA_COLOR, borderDash: [6,3], fill: false, tension: 0.3, spanGaps: true, segment: gapSegmentStyle(SA_COLOR) },
          { label: `${eL} (SA)`, data: saED, borderColor: SA_COLOR, fill: false, tension: 0.3, spanGaps: true, segment: gapSegmentStyle(SA_COLOR) },
          { label: cmtSL, data: cmtSD, borderColor: CMT_COLOR, borderDash: [6,3], pointBackgroundColor: CMT_COLOR, pointRadius: 3, fill: false, tension: 0.3, spanGaps: true, segment: gapSegmentStyle(CMT_COLOR) },
          { label: cmtEL, data: cmtED, borderColor: CMT_COLOR, pointBackgroundColor: CMT_COLOR, pointRadius: 3, fill: false, tension: 0.3, spanGaps: true, segment: gapSegmentStyle(CMT_COLOR) }
        ]
      },
      options: curveOptions
    });
  };

  buildYield('yield-curve-tips', 'tips', TIPS_SYMBOLS, true);
  buildYield('yield-curve-nominal', 'nominal', NOMINAL_SYMBOLS, false);
  buildBei('yield-curve-breakeven', 'breakeven', BEI_PAIRS);
}

window.addEventListener('DOMContentLoaded', init);
