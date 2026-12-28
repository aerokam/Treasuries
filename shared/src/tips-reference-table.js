// tips-reference-table.js — the table of the TIPS Reference Rows with its header figures, filters, sort,
// outstanding choice, Coupon Calculation window and csv export. Specs: TipsReference/knowledge/6.3_Render_TIPS_Table.md
// and 6.4_Export_TIPS_Table.md. SharedModules.md M25. Stylesheet: tips-reference-table.css.
//
// TipsReference draws it as its page and TipsLadderManager draws it in its TIPS Reference popup.

import { buildTipsReferenceRows, isOutstanding } from './tips-reference-rows.js';
import { initDatePicker } from './date-picker.js';
import { createDateRangeFilter } from './date-range-filter.js';
import { todayEt } from './settlement.js';

// A date is shown as yyyy-mm-dd, so that a filter box matches it by year, month or day (6.3 §Columns).
function fmtDate(isoStr) {
  return isoStr || '';
}
const pct3 = v => v != null ? (v * 100).toFixed(3) + '%' : '—';
// A number of 1,000 or more has comma separators (6.3 §Columns).
const fix = dp => v => v != null ? v.toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp }) : '—';

// 6.3 §Columns. `group: 'cpn'` marks the three columns shown only while some TIPS has a coupon payment, and
// `needsPrice` the columns shown only at the Settlement Date of the quotes.
const COLS = [
  { key: 'cusip', label: 'CUSIP', align: 'left', sortType: 'str', fmt: v => v != null ? String(v) : '' },
  { key: 'maturity', label: 'Maturity', align: 'left', sortType: 'str', isDate: true, fmt: v => fmtDate(v) },
  { key: 'term', label: 'Term', align: 'right', sortType: 'num', fmt: v => v != null ? v.toFixed(2) + 'y' : '—' },
  { key: 'yield', needsPrice: true, label: 'Yield', align: 'right', sortType: 'num', fmt: pct3 },
  { key: 'saYield', needsPrice: true, label: 'SA Yield', align: 'right', sortType: 'num', group: 'saYield', fmt: pct3 },
  { key: 'coupon', label: 'Coupon', align: 'right', sortType: 'num', fmt: pct3 },
  { key: 'price', needsPrice: true, label: 'Price', align: 'right', sortType: 'num', fmt: fix(3) },
  { key: 'indexRatio', label: 'Index Ratio', align: 'right', sortType: 'num', fmt: fix(5) },
  { key: 'adjPrice', needsPrice: true, label: 'Adj Price', align: 'right', sortType: 'num', fmt: fix(3) },
  { key: 'qty', label: 'Qty', align: 'right', sortType: 'num', isQty: true, fmt: v => v != null ? String(v) : '',
    title: 'Number of $1,000 par; edit to change Adj Accrued, Cost and Adj Cpn' },
  { key: 'accruedQty', label: 'Adj Accrued', align: 'right', sortType: 'num', fmt: fix(2),
    title: 'Accrued Interest (Adjusted) for the Qty at the Settlement Date' },
  { key: 'cost', needsPrice: true, label: 'Cost', align: 'right', sortType: 'num', fmt: fix(2),
    title: 'Qty × 1,000 × Adj Price / 100 + Adj Accrued' },
  { key: 'datedDate', label: 'Dated Date', align: 'left', sortType: 'str', isDate: true, fmt: v => fmtDate(v) },
  { key: 'datedDateRefCpi', label: 'Dated Date Ref CPI', align: 'right', sortType: 'num', wrapHeader: true, fmt: fix(5) },
  { key: 'macDuration', needsPrice: true, label: 'Mac Duration', align: 'right', sortType: 'num', fmt: fix(2) },
  { key: 'modDuration', needsPrice: true, label: 'Mod Duration', align: 'right', sortType: 'num', fmt: fix(2) },
  { key: 'nextCoupon', label: 'Cpn Date', align: 'left', sortType: 'str', isDate: true, group: 'cpn',
    title: 'Coupon payment date on or after the Settlement Date', fmt: v => v != null ? fmtDate(v) : '—' },
  { key: 'cpnDateIR', label: 'Cpn Date IR', align: 'right', sortType: 'num', wrapHeader: true, group: 'cpn', fmt: fix(5) },
  { key: 'cpnPaymentQty', label: 'Adj Cpn', align: 'right', sortType: 'num', group: 'cpn', fmt: fix(2),
    title: 'Coupon payment for the Qty' },
];

const POPOVER_ID = 'trt-range-popover';

/**
 * @param {Object} o
 * @param {HTMLElement} o.host              receives the count bar and the table
 * @param {HTMLElement} o.metaHost          receives the header figures (Price Date, Settlement, Settlement Ref CPI)
 * @param {HTMLButtonElement} [o.exportButton]  the Export CSV button of the page; this module enables it and handles its click
 * @param {boolean} [o.flushPicker]         draw the Settlement Date picker without a box, for a dark header
 * @param {Array} o.tipsRefRows             TIPS reference data (S2)
 * @param {Iterable} o.quotes               { cusip, price, yield, saYield } for each quoted TIPS
 * @param {Array} o.refCpiRows              RefCPI (S3)
 * @param {Set} o.bondHolidays              Bond holidays (S16)
 * @param {string} o.tradeDateStr           the Price Date
 * @param {string} o.settlementDateStr     the Settlement Date of the quotes, at which the picker starts
 * @param {boolean} o.showSaYield           whether the market has SA Yields
 * @returns {{ destroy: () => void }}
 */
export function createTipsReferenceTable(o) {
  const todayStr = todayEt();
  const refCpiRows = o.refCpiRows;
  const bondHolidays = o.bondHolidays;
  const quotes = Array.from(o.quotes);

  let allRows = [];
  let settlementDateStr = o.settlementDateStr;
  let sortCol = 'maturity', sortDir = 'asc';
  const filters = {};
  let showOutstanding = true;
  let cpnKnown = false;
  let hasQuotes = true;
  let lastRenderedRows = [];
  const qtyByCusip = new Map();   // the Qty of each TIPS, kept across Settlement Dates
  const cleanups = [];

  // ── DOM ──
  o.metaHost.innerHTML =
    '<div class="trt-meta">' +
    '<div class="trt-meta-item trt-price-date"><span class="trt-meta-label">Price Date</span><span class="trt-meta-val">' + fmtDate(o.tradeDateStr) + '</span></div>' +
    '<div class="trt-meta-item"><span class="trt-meta-label">Settlement</span><input type="date" class="trt-picker"></div>' +
    '<div class="trt-meta-item"><span class="trt-meta-label">Settlement Ref CPI</span><span class="trt-meta-val trt-settlement-ref-cpi">—</span></div>' +
    '</div>';
  const pickerEl = o.metaHost.querySelector('.trt-picker');
  const priceDateEl = o.metaHost.querySelector('.trt-price-date');
  const settlementRefCpiEl = o.metaHost.querySelector('.trt-settlement-ref-cpi');

  o.host.innerHTML =
    '<div class="trt">' +
    '<div class="trt-count"><span class="trt-count-text"></span><button type="button" class="trt-btn trt-outstanding">Show all</button></div>' +
    '<div class="trt-wrap"><table class="trt-table"><thead><tr class="trt-head"></tr><tr class="trt-filter"></tr></thead><tbody></tbody></table></div>' +
    '</div>';
  const headRow = o.host.querySelector('tr.trt-head');
  const filterRow = o.host.querySelector('tr.trt-filter');
  const tbody = o.host.querySelector('tbody');
  const countText = o.host.querySelector('.trt-count-text');
  const outstandingBtn = o.host.querySelector('.trt-outstanding');

  // The date range popover and the Coupon Calculation window are children of the body: a page that transforms
  // the host (the popup of TipsLadderManager is centered with a transform) would otherwise move a fixed element.
  const stale = document.getElementById(POPOVER_ID);
  if (stale) stale.remove();
  const popover = document.createElement('div');
  popover.id = POPOVER_ID;
  popover.className = 'trt-range-popover';
  popover.innerHTML =
    '<div class="trt-range-title" id="trt-range-title"></div>' +
    '<label>From <input type="date" id="trt-range-from" class="trt-range-input"></label>' +
    '<label>To <input type="date" id="trt-range-to" class="trt-range-input"></label>' +
    '<div class="trt-range-buttons"><button type="button" id="trt-range-clear" class="trt-range-clear">Clear</button><button type="button" id="trt-range-done" class="trt-range-done">Done</button></div>';
  document.body.appendChild(popover);

  const cpnModal = document.createElement('div');
  cpnModal.className = 'trt-cpn-modal';
  cpnModal.innerHTML =
    '<div class="trt-cpn-overlay"></div><div class="trt-cpn-card"><button type="button" class="trt-cpn-close">&times;</button>' +
    '<div class="trt-cpn-title">Coupon Calculation</div><div class="trt-cpn-body"></div></div>';
  document.body.appendChild(cpnModal);
  const closeCpnModal = () => cpnModal.classList.remove('trt-open');
  cpnModal.querySelector('.trt-cpn-close').addEventListener('click', closeCpnModal);
  cpnModal.querySelector('.trt-cpn-overlay').addEventListener('click', closeCpnModal);
  const onKey = e => { if (e.key === 'Escape') closeCpnModal(); };
  document.addEventListener('keydown', onKey);
  cleanups.push(() => document.removeEventListener('keydown', onKey));

  const dateRangeFilter = createDateRangeFilter({
    popperId: POPOVER_ID, fromInputId: 'trt-range-from', toInputId: 'trt-range-to', titleId: 'trt-range-title',
    doneButtonId: 'trt-range-done', clearButtonId: 'trt-range-clear',
    onApply: () => {
      o.host.querySelectorAll('.trt-range-toggle').forEach(btn => {
        const range = dateRangeFilter.getDateRange(btn.dataset.field);
        btn.classList.toggle('trt-active', !!(range.from || range.to));
      });
      renderTable();
    },
  });

  // ── Columns shown ──
  const isShown = c => (!c.needsPrice || hasQuotes) && (c.group === 'cpn' ? cpnKnown : c.group === 'saYield' ? o.showSaYield : true);
  const visibleCols = () => COLS.filter(isShown);
  const cellDisplay = (row, col) => col.fmt(row[col.key]);

  // 6.3 §Columns: the figures for the Qty, rounded once to the cent on the total.
  const cents = v => Math.round(v * 100) / 100;
  function applyQty(r) {
    const q = qtyByCusip.has(r.cusip) ? qtyByCusip.get(r.cusip) : 1;
    r.qty = q;
    r.accruedQty = q != null && r.accruedInterest != null ? cents(q * r.accruedInterest) : null;
    r.cost = q != null && r.adjPrice != null && r.accruedQty != null ? cents(q * 1000 * r.adjPrice / 100 + q * r.accruedInterest) : null;
    r.cpnPaymentQty = q != null && r.cpnPayment != null ? cents(q * r.cpnPayment) : null;
  }

  function getFilteredSorted() {
    let rows = allRows.slice();
    if (showOutstanding) rows = rows.filter(r => isOutstanding(r, { bondHolidays, settlementDateStr, quoteSettlementDateStr: o.settlementDateStr, todayStr }));
    const cols = visibleCols();
    for (const [key, range] of Object.entries(dateRangeFilter.getAllRanges())) {
      if (!cols.some(c => c.key === key)) continue;
      if (range.from) rows = rows.filter(r => (r[key] || '') >= range.from);
      if (range.to) rows = rows.filter(r => (r[key] || '') <= range.to);
    }
    for (const key of Object.keys(filters)) {
      const val = filters[key].toLowerCase();
      const col = cols.find(c => c.key === key);
      if (!col) continue;
      rows = rows.filter(r => cellDisplay(r, col).toLowerCase().indexOf(val) !== -1);
    }
    const col = COLS.find(c => c.key === sortCol);
    if (col) {
      rows.sort((a, b) => {
        const av = a[sortCol], bv = b[sortCol];
        const cmp = col.sortType === 'num'
          ? (av != null ? av : -Infinity) - (bv != null ? bv : -Infinity)
          : String(av != null ? av : '').localeCompare(String(bv != null ? bv : ''));
        return sortDir === 'asc' ? cmp : -cmp;
      });
    }
    return rows;
  }

  // The filter row sticks under the header row, whose height depends on how many header cells wrap.
  function syncFilterRowTop() {
    const h = headRow.offsetHeight;
    filterRow.querySelectorAll('td').forEach(td => { td.style.top = h + 'px'; });
  }

  function buildHeader() {
    headRow.innerHTML = '';
    filterRow.innerHTML = '';
    for (const col of visibleCols()) {
      const th = document.createElement('th');
      th.textContent = col.label;
      if (col.align === 'left') th.classList.add('trt-left');
      if (col.wrapHeader) th.classList.add('trt-wrap-header');
      if (col.title) th.title = col.title;
      if (sortCol === col.key) th.classList.add(sortDir === 'asc' ? 'trt-sort-asc' : 'trt-sort-desc');
      th.addEventListener('click', () => {
        if (sortCol === col.key) sortDir = sortDir === 'asc' ? 'desc' : 'asc';
        else { sortCol = col.key; sortDir = 'asc'; }
        buildHeader();
        renderTable();
      });
      headRow.appendChild(th);

      // The input and the range button sit in an inner positioned element, because the td itself must stay sticky.
      const td = document.createElement('td');
      const wrap = document.createElement('div');
      wrap.style.position = 'relative';
      const inp = document.createElement('input');
      inp.type = 'text';
      inp.size = 1;
      inp.className = 'trt-filter-input';
      inp.placeholder = '…';
      inp.value = filters[col.key] || '';
      if (filters[col.key]) inp.classList.add('trt-active');
      if (col.isDate) inp.classList.add('trt-has-range');
      inp.addEventListener('input', () => {
        const v = inp.value.trim();
        if (v) { filters[col.key] = v; inp.classList.add('trt-active'); }
        else { delete filters[col.key]; inp.classList.remove('trt-active'); }
        renderTable();
      });
      wrap.appendChild(inp);
      if (col.isDate) {
        const range = dateRangeFilter.getDateRange(col.key);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'trt-range-toggle' + (range.from || range.to ? ' trt-active' : '');
        btn.innerHTML = '📅';
        btn.dataset.field = col.key;
        btn.addEventListener('click', e => {
          e.stopPropagation();
          if (dateRangeFilter.isOpen() && dateRangeFilter.getCurrentField() === col.key) dateRangeFilter.close();
          else dateRangeFilter.open(col.key, col.label, btn);
        });
        wrap.appendChild(btn);
      }
      td.appendChild(wrap);
      filterRow.appendChild(td);
    }
    syncFilterRowTop();
  }

  function renderTable() {
    const rows = getFilteredSorted();
    lastRenderedRows = rows;
    const cols = visibleCols();
    let html = '';
    rows.forEach((r, i) => {
      html += '<tr data-idx="' + i + '">';
      for (const col of cols) {
        const cls = [];
        if (col.align === 'right') cls.push('trt-right');
        if (col.key === 'cpnPaymentQty' && r.cpnPayment != null) cls.push('trt-cpn-clickable');
        const inner = col.isQty ? '<input type="number" min="0" step="1" class="trt-qty" value="' + (r.qty != null ? r.qty : '') + '">' : cellDisplay(r, col);
        html += '<td' + (cls.length ? ' class="' + cls.join(' ') + '"' : '') + '>' + inner + '</td>';
      }
      html += '</tr>';
    });
    tbody.innerHTML = html;
    syncFilterRowTop();
    countText.textContent = rows.length + ' of ' + allRows.length + ' TIPS';
  }

  function recompute(dateStr) {
    settlementDateStr = dateStr;
    const result = buildTipsReferenceRows({
      tipsRefRows: o.tipsRefRows, quotes, refCpiRows, bondHolidays,
      settlementDateStr: dateStr, quoteSettlementDateStr: o.settlementDateStr, todayStr,
    });
    allRows = result.rows;
    allRows.forEach(applyQty);
    cpnKnown = result.cpnKnown;
    hasQuotes = result.hasQuotes;
    // A sort by a column that is no longer shown falls back to Maturity, ascending.
    const sorted = COLS.find(c => c.key === sortCol);
    if (sorted && !isShown(sorted)) { sortCol = 'maturity'; sortDir = 'asc'; }
    priceDateEl.style.display = hasQuotes ? '' : 'none';
    settlementRefCpiEl.textContent = fix(5)(result.settlementRefCpi);
    buildHeader();
    renderTable();
  }

  // 6.3 §Table: the Coupon Calculation window.
  function showCpnModal(row) {
    const r2 = (label, val) => '<tr><td class="trt-cml">' + label + '</td><td class="trt-cmv">' + val + '</td></tr>';
    const sep = '<tr class="trt-cms"><td colspan="2"></td></tr>';
    const ir = row.cpnDateIR;
    const semiRate = row.coupon != null ? row.coupon / 2 : null;
    const formulaNums = (ir != null && semiRate != null)
      ? ir.toFixed(5) + ' &times; ' + (semiRate * 100).toFixed(4) + '% &times; 1,000' : '—';
    cpnModal.querySelector('.trt-cpn-body').innerHTML = '<table class="trt-cmt">' +
      r2('CUSIP', row.cusip || '—') +
      r2('Coupon Date', row.nextCoupon ? fmtDate(row.nextCoupon) : '—') + sep +
      r2('Coupon Rate', row.coupon != null ? (row.coupon * 100).toFixed(3) + '%' : '—') +
      r2('Semi-Annual Rate', semiRate != null ? (semiRate * 100).toFixed(4) + '%' : '—') + sep +
      r2('Index Ratio', ir != null ? ir.toFixed(5) : '—') + sep +
      '<tr class="trt-cmf"><td colspan="2">Index Ratio &times; (Coupon Rate / 2) &times; 1,000</td></tr>' +
      '<tr class="trt-cmf"><td colspan="2">= ' + formulaNums + '</td></tr>' +
      '<tr class="trt-cmr"><td class="trt-cml">Coupon Payment</td><td class="trt-cmv">' +
        (row.cpnPayment != null ? row.cpnPayment.toFixed(4) + ' per 1,000' : '—') + '</td></tr></table>';
    cpnModal.classList.add('trt-open');
  }

  tbody.addEventListener('click', e => {
    const td = e.target.closest('td.trt-cpn-clickable');
    if (!td) return;
    const idx = parseInt(td.closest('tr').getAttribute('data-idx'), 10);
    if (!isNaN(idx) && lastRenderedRows[idx]) showCpnModal(lastRenderedRows[idx]);
  });

  // An edit of a Qty updates the figures of its row in place; the filters and the sort apply again on leaving the cell.
  tbody.addEventListener('input', e => {
    if (!e.target.classList.contains('trt-qty')) return;
    const tr = e.target.closest('tr');
    const row = lastRenderedRows[parseInt(tr.getAttribute('data-idx'), 10)];
    if (!row) return;
    const v = e.target.value.trim() === '' ? NaN : Number(e.target.value);
    qtyByCusip.set(row.cusip, Number.isFinite(v) && v >= 0 ? v : null);
    applyQty(row);
    const cols = visibleCols();
    tr.querySelectorAll('td').forEach((td, i) => {
      if (cols[i] && !cols[i].isQty) td.textContent = cellDisplay(row, cols[i]);
    });
  });
  tbody.addEventListener('change', e => { if (e.target.classList.contains('trt-qty')) renderTable(); });

  outstandingBtn.addEventListener('click', () => {
    showOutstanding = !showOutstanding;
    outstandingBtn.textContent = showOutstanding ? 'Show all' : 'Show outstanding';
    renderTable();
  });

  // 6.4: the rows the table shows, in its sort order, with the columns it shows.
  function exportCsv() {
    const cols = visibleCols();
    // The header figures, each label in the first column and its value in the Maturity column (6.4).
    const figures = [['Settlement Date', settlementDateStr], ['Settlement Ref CPI', settlementRefCpiEl.textContent]];
    if (hasQuotes) figures.unshift(['Price Date', o.tradeDateStr]);
    const lines = figures.map(f => f.join(',')).concat(cols.map(c => c.label).join(','), getFilteredSorted().map(r =>
      cols.map(col => {
        const v = cellDisplay(r, col);
        return v.indexOf(',') !== -1 ? '"' + v + '"' : v;
      }).join(',')));
    const blob = new Blob([lines.join('\n')], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'tips-reference' + (settlementDateStr ? '-' + settlementDateStr : '') + '.csv';
    a.click();
    URL.revokeObjectURL(a.href);
  }
  if (o.exportButton) {
    o.exportButton.addEventListener('click', exportCsv);
    o.exportButton.disabled = false;
    cleanups.push(() => o.exportButton.removeEventListener('click', exportCsv));
  }

  initDatePicker(pickerEl, {
    value: o.settlementDateStr,
    className: o.flushPicker ? 'flush' : '',
    min: refCpiRows.length ? refCpiRows[0].date : undefined,
    max: refCpiRows.length ? refCpiRows[refCpiRows.length - 1].date : undefined,
    // A cleared picker holds no date, so the table keeps the last one.
    onChange: v => { if (v) recompute(v); },
  });
  recompute(o.settlementDateStr);

  return {
    destroy() {
      cleanups.forEach(fn => fn());
      popover.remove();
      cpnModal.remove();
      o.host.innerHTML = '';
      o.metaHost.innerHTML = '';
    },
  };
}
