// Treasury Auctions - app.js

import { createDateRangeFilter } from '../../shared/src/date-range-filter.js';
import { formatCsv, downloadCsv } from '../../shared/src/csv.js';

const R2_CSV_URL = 'https://pub-ba11062b177640459f72e0a88d0261ae.r2.dev/Treasuries/Auctions.csv';

const UPCOMING_BASE_URL =
  'https://api.fiscaldata.treasury.gov/services/api/fiscal_service/v1/accounting/od/upcoming_auctions_v2' +
  '?format=csv&fields=cusip,announcemt_date,comp_auction_close_date,issue_date,security_term,security_type,reopening' +
  '&sort=announcemt_date,comp_auction_close_date';

function upcomingUrl() {
  const today = new Date().toISOString().substring(0, 10);
  return `${UPCOMING_BASE_URL}&filter=comp_auction_close_date:gte:${today}`;
}

// ── Default column sets per view ──────────────────────────────────────────────
// Fields the user confirmed from their two FiscalData URLs, plus reasonable
// defaults for Bills and Notes/Bonds. All fields remain available in the
// column chooser regardless of view.

const DEFAULT_COLS = {
  bills: [
    'cusip', 'security_term', 'original_security_term', 'maturity_date',
    'comp_auction_close_date', 'issue_date', 'investment_rate', 'high_price',
  ],
  notesbonds: [
    'cusip', 'security_term', 'original_security_term', 'maturity_date',
    'comp_auction_close_date', 'issue_date', 'high_yield', 'int_rate', 'high_price',
    'inflation_protected',
  ],
  tips: [
    'cusip', 'security_term', 'original_security_term', 'maturity_date',
    'comp_auction_close_date', 'issue_date', 'dated_date', 'high_yield', 'int_rate',
    'unadj_price', 'index_ratio_on_issue_date', 'adj_price',
    'ref_cpi_on_orig_dated_date', 'ref_cpi_on_issue_date',
  ],
  all: [
    'cusip', 'security_type', 'inflation_protected', 'security_term',
    'original_security_term', 'maturity_date', 'comp_auction_close_date', 'issue_date',
    'high_yield', 'int_rate', 'investment_rate', 'high_price',
  ],
};

// ── View row filters ──────────────────────────────────────────────────────────
const VIEW_FILTER = {
  all:       null,
  bills:     r => r.security_type === 'Bill',
  notesbonds:r => r.security_type !== 'Bill' && r.inflation_protected !== 'Yes',
  tips:      r => r.inflation_protected === 'Yes',
};

// ── Pretty column labels ──────────────────────────────────────────────────────
const FIELD_LABELS = {
  cusip: 'CUSIP', security_type: 'Type', security_term: 'Term',
  announcemt_date: 'Announced', dated_date: 'Dated Date',
  comp_auction_close_date: 'Auction Date', issue_date: 'Issue Date',
  maturity_date: 'Maturity', original_security_term: 'Orig Term',
  int_rate: 'Coupon', investment_rate: 'High Inv Rate',
  high_yield: 'High Yield', low_yield: 'Low Yield',
  high_price: 'High Price', low_price: 'Low Price', reopening: 'Reopen',
  inflation_protected: 'TIPS', comp_auction_close_time: 'Close Time (Comp)',
  noncomp_auction_close_time: 'Close Time (Noncomp)',
  unadj_price: 'Unadj Price', adj_price: 'Adj Price',
  offering_amt: 'Offering Amt',
  ref_cpi_on_orig_dated_date: 'Ref CPI (Dated)', ref_cpi_on_issue_date: 'Ref CPI (Issue)',
  index_ratio_on_issue_date: 'Index Ratio',
  bid_to_cover_ratio: 'Bid/Cover',
  subtot_comp_inside_awrd: 'Comp Accepted', subtot_comp_inside_recog: 'Comp Tendered',
  grand_total_par_awarded: 'Total Accepted', grand_total_par_recog: 'Total Tendered',
  prim_deal_comp_par_awarded: 'Primary Dealer Acc', prim_deal_comp_par_recog: 'Primary Dealer Ten',
  dir_bid_comp_par_awarded: 'Direct Bidder Acc', dir_bid_comp_par_recog: 'Direct Bidder Ten',
  indir_bid_comp_par_awarded: 'Indirect Bidder Acc', indir_bid_comp_par_recog: 'Indirect Bidder Ten',
  frn_index_determination_date: 'FRN Index Date', frn_index_determination_rate: 'FRN Index Rate',
};

function fieldLabel(f) {
  return FIELD_LABELS[f] || f.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

// ── Auto-insert slashes as the user types digits into a date filter (mm/dd/yyyy) ──
function autoMaskDateFilter(raw) {
  const opMatch = raw.match(/^(>=|<=|>|<)/);
  const op = opMatch ? opMatch[1] : '';
  const digits = raw.slice(op.length).replace(/\D/g, '').slice(0, 8);
  let formatted = digits;
  if (digits.length > 4) formatted = `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
  else if (digits.length > 2) formatted = `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return op + formatted;
}

// ── Format detection by field name ────────────────────────────────────────────
function detectFmt(f) {
  if (f.includes('cpi')) return 'num5';
  if (f === 'bid_to_cover_ratio') return 'num2';
  if (f.includes('ratio')) return 'num5';
  if (f.endsWith('_date') || f.endsWith('_dt')) return 'date';
  if (['amt', 'amount', 'awarded', 'awrd', 'recog', 'accepted', 'tendered'].some(w => f.includes(w))) return 'amt';
  if (['pct', 'threshold', 'increm'].some(w => f.includes(w))) return null;
  if (f.includes('_rate') || f.includes('_yield')) return 'pct3';
  if (f.includes('price') || f.includes('accrued')) return 'num6';
  return null;
}

function fmtVal(v, fmt) {
  if (v === '' || v == null) return '';
  const n = parseFloat(v);
  switch (fmt) {
    case 'date': if (v.length >= 10) { const [y,m,d] = v.substring(0,10).split('-'); return `${m}/${d}/${y}`; } return v;
    case 'pct3': return isNaN(n) ? v : n.toFixed(3) + '%';
    case 'num2': return isNaN(n) ? v : n.toFixed(2);
    case 'num3': return isNaN(n) ? v : n.toFixed(3);
    case 'num4': return isNaN(n) ? v : n.toFixed(4);
    case 'num5': return isNaN(n) ? v : n.toFixed(5);
    case 'num6': return isNaN(n) ? v : n.toFixed(6);
    case 'amt':  return isNaN(n) ? v : n.toLocaleString();
    default:     return v;
  }
}

// ── Column filters: the one matcher and the one input wiring, used by both tables ──

// True when the row satisfies every non-empty filter in the filter object (field -> filter string).
// Plain text is a substring match against the displayed text (mm/dd/yyyy for date fields).
// A leading >, <, >= or <= compares dates (mm/dd/yyyy target normalised to ISO) or numbers.
function rowMatchesFilters(row, filterObj) {
  return Object.entries(filterObj).every(([f, v]) => {
    const filterStr = v.trim().toLowerCase();
    if (!filterStr) return true;
    const fmt = detectFmt(f);
    const rawVal = (row[f] || '').toString();
    // Match against the displayed mm/dd/yyyy form for date fields so typed "/" isn't a dead end
    const val = (fmt === 'date' ? fmtVal(rawVal, fmt) : rawVal).toLowerCase();

    // Support range filters: >, <, >=, <=
    const match = filterStr.match(/^(>=|<=|>|<)(.*)$/);
    if (match) {
      const op = match[1];
      let target = match[2].trim();
      const rVal = row[f];
      if (rVal === '' || rVal == null) return false;

      // Normalize mm/dd/yyyy (or m/d/yyyy) targets to ISO yyyy-mm-dd for comparison
      const mdY = target.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
      if (mdY) target = `${mdY[3]}-${mdY[1].padStart(2, '0')}-${mdY[2].padStart(2, '0')}`;

      // If it's a date field or target looks like a date
      if (fmt === 'date' || /^\d{4}-\d{2}-\d{2}$/.test(target)) {
        const rowDate = rVal.substring(0, 10);
        if (op === '>') return rowDate > target;
        if (op === '<') return rowDate < target;
        if (op === '>=') return rowDate >= target;
        if (op === '<=') return rowDate <= target;
      }

      // Numeric comparison
      const nRow = parseFloat(rVal);
      const nTarget = parseFloat(target);
      if (!isNaN(nRow) && !isNaN(nTarget)) {
        if (op === '>') return nRow > nTarget;
        if (op === '<') return nRow < nTarget;
        if (op === '>=') return nRow >= nTarget;
        if (op === '<=') return nRow <= nTarget;
      }
    }

    return val.includes(filterStr);
  });
}

// Wires the `input` listener of every .filter-input under thead: masks date fields, stores the
// value in filterState (field -> filter string), toggles .active, and calls onChange after a 200 ms debounce.
function wireFilterInputs(thead, filterState, onChange) {
  let debounceTimer;
  thead.querySelectorAll('.filter-input').forEach(inp => {
    inp.addEventListener('input', e => {
      const f = e.target.dataset.field;
      let v = e.target.value;
      if (detectFmt(f) === 'date') {
        v = autoMaskDateFilter(v);
        e.target.value = v;
        e.target.setSelectionRange(v.length, v.length);
      }
      filterState[f] = v;
      e.target.classList.toggle('active', !!v);
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(onChange, 200);
    });
  });
}

// ── CSV parser ────────────────────────────────────────────────────────────────
function parseCSV(text) {
  const lines = text.trim().split('\n');
  if (lines.length < 2) return { headers: [], rows: [] };
  const headers = splitLine(lines[0]);
  const rows = lines.slice(1).filter(l => l.trim()).map(line => {
    const vals = splitLine(line);
    const obj = {};
    headers.forEach((h, i) => { obj[h] = vals[i] ?? ''; });
    return obj;
  });
  return { headers, rows };
}

function splitLine(line) {
  const out = [];
  let cur = '', inQ = false;
  for (const ch of line) {
    if (ch === '"') inQ = !inQ;
    else if (ch === ',' && !inQ) { out.push(cur.trim()); cur = ''; }
    else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

// ── State ─────────────────────────────────────────────────────────────────────
let allData = [];
let allColumns = [];           // all column names from CSV, in CSV order
let activeView = 'all';
let dateRangeFilter = null;    // shared date range filter manager instance
let tentativeAuctions = [];    // Parsed from Treasury's Tentative Auction Schedule XML
let tentSortCol = null;
let tentSortAsc = true;
let tentFilters = {};
let upcomingCount = 0;           // data rows in the Upcoming table (the message row is not counted)
let upcomingHeaders = [];        // columns of the Upcoming table, as drawn
let upcomingRows = [];           // rows of the Upcoming table, as drawn

let orderedColumns = { all: [], bills: [], notesbonds: [], tips: [] };
const DEFAULT_COL_WIDTHS = { issue_date: 82, maturity_date: 82 }; // wide enough to show a fully-typed mm/dd/yyyy filter

// Per-view state, kept while the user is on another view. The calendar date ranges of the active
// view are held by dateRangeFilter; `ranges` holds them while the view is inactive.
const newViewState = () => ({
  filters: {},                          // field -> filter string
  ranges: {},                           // field -> { from, to }
  sortCol: null,
  sortAsc: false,
  colWidths: { ...DEFAULT_COL_WIDTHS }, // field -> width (px)
  colSearch: '',
  scrollTop: 0,
  scrollLeft: 0,
});
const viewState = { all: newViewState(), bills: newViewState(), notesbonds: newViewState(), tips: newViewState() };

const ROW_LIMIT = 100;        // default cap for non-TIPS views when no date range set

// Per-view visible column sets (starts as defaults, user-adjustable)
const viewCols = {
  all:        new Set(DEFAULT_COLS.all),
  bills:      new Set(DEFAULT_COLS.bills),
  notesbonds: new Set(DEFAULT_COLS.notesbonds),
  tips:       new Set(DEFAULT_COLS.tips),
};

// ── Status ────────────────────────────────────────────────────────────────────
function setStatus(msg, isError = false) {
  const el = document.getElementById('status');
  el.textContent = msg;
  el.className = isError ? 'error' : '';
}

// ── Sidebar: column chooser ───────────────────────────────────────────────────
function renderColList() {
  const search = document.getElementById('colSearch').value.toLowerCase();
  const visible = viewCols[activeView];
  const list = document.getElementById('colList');

  // Use the specific order for the active view
  const cols = orderedColumns[activeView];

  list.innerHTML = cols.map(f => {
    const label = fieldLabel(f);
    const hidden = search && !label.toLowerCase().includes(search) && !f.toLowerCase().includes(search);
    const checked = visible.has(f);
    return `<div class="col-item${hidden ? ' hidden' : ''}" data-field="${f}" draggable="true">
      <input type="checkbox" id="col_${f}" ${checked ? 'checked' : ''}>
      <label for="col_${f}">${label}</label>
    </div>`;
  }).join('');

  // Drag-and-drop logic for reordering
  let draggedField = null;

  list.querySelectorAll('.col-item').forEach(el => {
    el.addEventListener('dragstart', e => {
      draggedField = el.dataset.field;
      el.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
    });
    el.addEventListener('dragover', e => {
      e.preventDefault();
      el.classList.add('drag-over');
    });
    el.addEventListener('dragleave', () => el.classList.remove('drag-over'));
    el.addEventListener('drop', e => {
      e.preventDefault();
      el.classList.remove('drag-over');
      const targetField = el.dataset.field;
      if (draggedField && draggedField !== targetField) {
        const arr = orderedColumns[activeView];
        const fromIdx = arr.indexOf(draggedField);
        const toIdx = arr.indexOf(targetField);
        arr.splice(fromIdx, 1);
        arr.splice(toIdx, 0, draggedField);
        renderColList();
        renderTable();
      }
    });
    el.addEventListener('dragend', () => {
      el.classList.remove('dragging');
      draggedField = null;
    });

    // Checkbox change logic
    const cb = el.querySelector('input');
    cb.addEventListener('change', e => {
      const f = el.dataset.field;
      if (e.target.checked) viewCols[activeView].add(f);
      else viewCols[activeView].delete(f);
      renderTable();
    });
  });
}

// ── Active/filtered data ──────────────────────────────────────────────────────
function getActiveRows() {
  const filter = VIEW_FILTER[activeView];
  let rows = filter ? allData.filter(filter) : allData;

  // Apply per-field date range filters (from range filter manager)
  if (dateRangeFilter) {
    Object.entries(dateRangeFilter.getAllRanges()).forEach(([f, r]) => {
      if (r.from) rows = rows.filter(row => (row[f] || '') >= r.from);
      if (r.to)   rows = rows.filter(row => (row[f] || '') <= r.to);
    });
  }

  // Apply column filters
  const { filters, sortCol, sortAsc } = viewState[activeView];
  rows = rows.filter(r => rowMatchesFilters(r, filters));

  // Sort
  if (sortCol !== null) {
    const field = sortCol;
    const fmt = detectFmt(field);
    const isNumeric = fmt && fmt !== 'date' && fmt !== null;
    rows = [...rows].sort((a, b) => {
      const av = a[field] ?? '';
      const bv = b[field] ?? '';
      if (isNumeric) {
        const na = parseFloat(av);
        const nb = parseFloat(bv);
        const aEmpty = av === '' || isNaN(na);
        const bEmpty = bv === '' || isNaN(nb);
        if (aEmpty && bEmpty) return 0;
        if (aEmpty) return 1;
        if (bEmpty) return -1;
        const cmp = na - nb;
        return sortAsc ? cmp : -cmp;
      }
      const cmp = av < bv ? -1 : av > bv ? 1 : 0;
      return sortAsc ? cmp : -cmp;
    });
  }

  // Pagination: cap at ROW_LIMIT unless TIPS view or a date range is active
  const totalRows = rows.length;
  const anyRangeActive = dateRangeFilter && Object.values(dateRangeFilter.getAllRanges()).some(r => r.from || r.to);
  const capped = activeView !== 'tips' && !anyRangeActive;
  const displayRows = capped ? rows.slice(0, ROW_LIMIT) : rows;

  return { displayRows, totalRows, capped, rows };
}

// ── Sticky Header Helpers ───────────────────────────────────────────────────
function updateFilterRowSticky() {
  const thead = document.getElementById('mainThead');
  if (!thead) return;
  const hdr = thead.querySelector('tr:first-child');
  const filterRow = thead.querySelector('.filter-row');
  if (hdr && filterRow) {
    const h = hdr.offsetHeight;
    filterRow.querySelectorAll('td').forEach(td => {
      td.style.top = h + 'px';
    });
  }
}

// Global ResizeObserver to handle header wrapping
const headerObserver = new ResizeObserver(() => updateFilterRowSticky());

// ── Render table ──────────────────────────────────────────────────────────────
function shownCols() {
  return (orderedColumns[activeView] || []).filter(f => viewCols[activeView].has(f));
}

// ── Scroll position of the Historical table, per view ─────────────────────────
// A hidden pane has no scroll position, so both act only while the Historical tab is active.
const isHistoricalActive = () => document.getElementById('tab-historical').classList.contains('active');

function saveScroll() {
  if (!isHistoricalActive()) return;
  const wrap = document.getElementById('tableWrap');
  viewState[activeView].scrollTop = wrap.scrollTop;
  viewState[activeView].scrollLeft = wrap.scrollLeft;
}

function restoreScroll() {
  if (!isHistoricalActive()) return;
  const wrap = document.getElementById('tableWrap');
  wrap.scrollTop = viewState[activeView].scrollTop;
  wrap.scrollLeft = viewState[activeView].scrollLeft;
}

function clearDateRanges() {
  if (!dateRangeFilter) return;
  dateRangeFilter.close();
  Object.keys(dateRangeFilter.getAllRanges()).forEach(f => dateRangeFilter.setDateRange(f, '', ''));
}

function selectView(view) {
  if (view === activeView) return;
  saveScroll();
  const from = viewState[activeView];
  from.ranges = dateRangeFilter ? { ...dateRangeFilter.getAllRanges() } : {};
  clearDateRanges();
  activeView = view;
  const to = viewState[activeView];
  if (dateRangeFilter) {
    Object.entries(to.ranges).forEach(([f, r]) => dateRangeFilter.setDateRange(f, r.from, r.to));
  }
  document.getElementById('colSearch').value = to.colSearch;
  renderColList();
  renderTable();
  restoreScroll();
}

function renderTable() {
  const cols = shownCols();
  const { filters, sortCol, sortAsc, colWidths } = viewState[activeView];
  const rows = getActiveRows();

  // Header row + filter row
  const thead = document.getElementById('mainThead');
  headerObserver.disconnect();

  thead.innerHTML = `
    <tr>
      ${cols.map(f => {
        const cls = sortCol === f ? (sortAsc ? 'sort-asc' : 'sort-desc') : '';
        const width = colWidths[f] ? `style="width:${colWidths[f]}px;min-width:${colWidths[f]}px;"` : '';
        return `<th class="${cls}" data-field="${f}" ${width}>
          <span class="col-delete" title="Remove column">✕</span>
          ${fieldLabel(f)}
          <div class="resizer"></div>
        </th>`;
      }).join('')}
    </tr>
    <tr class="filter-row">
      ${cols.map(f => {
        const val = filters[f] || '';
        const width = colWidths[f] ? `style="width:${colWidths[f]}px;min-width:${colWidths[f]}px;"` : '';
        const isDate = detectFmt(f) === 'date';
        const rangeActive = isDate && dateRangeFilter && dateRangeFilter.getDateRange(f) && (dateRangeFilter.getDateRange(f).from || dateRangeFilter.getDateRange(f).to);
        const toggle = isDate
          ? `<button class="range-toggle${rangeActive ? ' active' : ''}" data-field="${f}" type="button" title="Filter by range">\u{1F4C5}</button>`
          : '';
        return `<td ${width}><div class="filter-cell"><input class="filter-input${val ? ' active' : ''}${isDate ? ' has-range' : ''}" type="text" data-field="${f}" value="${val}" placeholder="…" size="1">${toggle}</div></td>`;
      }).join('')}
    </tr>
  `;

  // Start observing the new header row for height changes
  const firstRow = thead.querySelector('tr:first-child');
  if (firstRow) headerObserver.observe(firstRow);

  // Fix filter row sticky top after header renders
  requestAnimationFrame(() => {
    updateFilterRowSticky();
    initResizing();
  });

  // Sort click handlers on header cells
  thead.querySelectorAll('th[data-field]').forEach(th => {
    th.draggable = true;
    th.addEventListener('dragstart', e => {
      e.dataTransfer.setData('text/plain', th.dataset.field);
      th.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
    });
    th.addEventListener('dragover', e => {
      e.preventDefault();
      th.classList.add('drag-over');
    });
    th.addEventListener('dragleave', () => th.classList.remove('drag-over'));
    th.addEventListener('drop', e => {
      e.preventDefault();
      th.classList.remove('drag-over');
      const draggedField = e.dataTransfer.getData('text/plain');
      const targetField = th.dataset.field;
      if (draggedField && draggedField !== targetField) {
        const arr = orderedColumns[activeView];
        const fromIdx = arr.indexOf(draggedField);
        const toIdx = arr.indexOf(targetField);
        arr.splice(fromIdx, 1);
        arr.splice(toIdx, 0, draggedField);
        renderTable();
        renderColList(); // Sync sidebar
      }
    });
    th.addEventListener('dragend', () => th.classList.remove('dragging'));

    th.addEventListener('click', e => {
      if (e.target.classList.contains('resizer')) return;
      if (e.target.classList.contains('col-delete')) {
        const f = th.dataset.field;
        viewCols[activeView].delete(f);
        renderTable();
        renderColList();
        return;
      }
      const f = th.dataset.field;
      const st = viewState[activeView];
      if (st.sortCol === f) st.sortAsc = !st.sortAsc;
      else { st.sortCol = f; st.sortAsc = true; }
      renderTable();
    });
  });

  // Filter input handlers (debounced)
  wireFilterInputs(thead, filters, () => renderBody(shownCols()));

  // Range toggle handlers — open/close the range popover for a given field
  if (dateRangeFilter) {
    thead.querySelectorAll('.range-toggle').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        const f = btn.dataset.field;
        if (dateRangeFilter.getCurrentField() === f) dateRangeFilter.close();
        else dateRangeFilter.open(f, fieldLabel(f), btn);
      });
    });
  }

  renderBody(cols);
}


function renderBody(cols) {
  const { displayRows, totalRows, capped } = getActiveRows();
  const { colWidths } = viewState[activeView];
  const tbody = document.getElementById('mainTbody');
  let band = 0, lastDate = null;
  tbody.innerHTML = displayRows.map(r => {
    const d = r.comp_auction_close_date || '';
    if (d !== lastDate) { lastDate = d; band = 1 - band; }
    const cls = band === 1 ? ' class="row-band-b"' : '';
    return `<tr${cls}>${cols.map(f => {
      const width = colWidths[f] ? `style="width:${colWidths[f]}px;min-width:${colWidths[f]}px;"` : '';
      return `<td data-field="${f}" ${width}>${fmtVal(r[f], detectFmt(f))}</td>`;
    }).join('')}</tr>`;
  }).join('');
  if (!document.getElementById('tab-historical').classList.contains('active')) return;
  const countEl = document.getElementById('row-count');
  if (capped) {
    countEl.innerHTML = `<span style="color:#f59e0b;font-weight:600;">Showing ${ROW_LIMIT} of ${totalRows.toLocaleString()} rows — use date range to see more</span>`;
  } else {
    countEl.textContent = `${displayRows.length.toLocaleString()} rows`;
  }
}

// ── Render upcoming ───────────────────────────────────────────────────────────
// Writes the Upcoming count into #row-count when the Upcoming tab is the active tab.
function showUpcomingCount() {
  if (!document.getElementById('tab-upcoming').classList.contains('active')) return;
  document.getElementById('row-count').textContent = `${upcomingCount} upcoming auctions`;
}

function renderUpcoming(csvText) {
  const tbody = document.getElementById('upcoming-tbody');
  const thead = document.getElementById('upcoming-thead');
  upcomingHeaders = [];
  upcomingRows = [];
  if (!csvText) {
    thead.innerHTML = '';
    tbody.innerHTML = '<tr><td style="padding:8px 10px;color:#64748b;font-style:italic;">No upcoming auction data available.</td></tr>';
    upcomingCount = 0;
    showUpcomingCount();
    return;
  }
  let { headers, rows } = parseCSV(csvText);
  if (!rows.length) {
    thead.innerHTML = '';
    tbody.innerHTML = '<tr><td style="padding:8px 10px;color:#64748b;font-style:italic;">No upcoming auctions found.</td></tr>';
    upcomingCount = 0;
    showUpcomingCount();
    return;
  }

  // Cross-reference with Tentative Schedule and the CUSIPs of past TIPS auctions to identify TIPS.
  // A reopening states a different security_term than the Tentative Schedule, but carries the CUSIP of the original issue.
  const tipsCusips = new Set(
    allData.filter(a => a.inflation_protected === 'Yes' && a.cusip).map(a => a.cusip)
  );
  const extendedHeaders = [...headers, 'inflation_protected'];
  rows.forEach(r => {
    const rDate = (r.comp_auction_close_date || '').trim();
    const rTerm = (r.security_term || '').toLowerCase().trim();
    const isActuallyTips = (r.security_type || '').toLowerCase().includes('tips');
    const isKnownTipsCusip = !!r.cusip && tipsCusips.has(r.cusip);

    const isTentativeTips = tentativeAuctions.some(t => {
      const tDate = (t.auction_date || '').trim();
      const tTerm = (t.security_term || '').toLowerCase().trim();
      return tDate === rDate && tTerm === rTerm && t.tips === 'Yes';
    });

    r.inflation_protected = (isActuallyTips || isTentativeTips || isKnownTipsCusip) ? 'Yes' : 'No';
  });

  upcomingHeaders = extendedHeaders;
  upcomingRows = rows;
  thead.innerHTML = extendedHeaders.map(f => `<th>${fieldLabel(f)}</th>`).join('');
  let band = 0, lastDate = null;
  tbody.innerHTML = rows.map(r => {
    const d = r.comp_auction_close_date || '';
    if (d !== lastDate) { lastDate = d; band = 1 - band; }
    const cls = band === 1 ? ' class="row-band-b"' : '';
    return `<tr${cls}>${extendedHeaders.map(f => {
      const val = r[f];
      const fmt = detectFmt(f);
      let cellClass = '';
      if (f === 'inflation_protected' && val === 'Yes') {
        cellClass = ' style="color:#059669;font-weight:600;"';
      }
      return `<td${cellClass}>${fmtVal(val, fmt)}</td>`;
    }).join('')}</tr>`;
  }).join('');
  upcomingCount = rows.length;
  showUpcomingCount();
}

function tentWeekKey(dateStr) {
  let d;
  if (/^\d{4}-\d{2}-\d{2}/.test(dateStr)) d = new Date(dateStr + 'T00:00:00');
  else if (/^\d{1,2}\/\d{1,2}\/\d{4}/.test(dateStr)) {
    const [m, day, y] = dateStr.split('/');
    d = new Date(+y, +m - 1, +day);
  } else return dateStr;
  if (isNaN(d.getTime())) return dateStr;
  const dow = d.getDay(); // 0=Sun
  d.setDate(d.getDate() - ((dow + 6) % 7)); // back to Monday
  return d.toISOString().substring(0, 10);
}

// ── Tentative table fields ────────────────────────────────────────────────────
const TENT_FIELDS = [
  { key: 'auction_date',      label: 'Auction Date' },
  { key: 'security_term',     label: 'Term' },
  { key: 'security_type',     label: 'Type' },
  { key: 'reopening',         label: 'Reopen' },
  { key: 'tips',              label: 'TIPS' },
  { key: 'announcement_date', label: 'Announcement Date' },
  { key: 'settlement_date',   label: 'Settlement Date' },
];

// ── Render Tentative Schedule ────────────────────────────────────────────────
function renderTentative() {
  const tbody = document.getElementById('tentative-tbody');
  const thead = document.getElementById('tentative-thead');

  if (!tentativeAuctions.length) {
    thead.innerHTML = '';
    tbody.innerHTML = '<tr><td colspan="7" style="padding:20px; color:#64748b; font-style:italic; text-align:center;">No tentative schedule data available.</td></tr>';
    return;
  }

  thead.innerHTML = `
    <tr>
      ${TENT_FIELDS.map(f => {
        const cls = tentSortCol === f.key ? (tentSortAsc ? 'sort-asc' : 'sort-desc') : '';
        return `<th class="${cls}" data-field="${f.key}">${f.label}</th>`;
      }).join('')}
    </tr>
    <tr class="filter-row">
      ${TENT_FIELDS.map(f => {
        const val = tentFilters[f.key] || '';
        return `<td><input class="filter-input${val ? ' active' : ''}" type="text" data-field="${f.key}" value="${val}" placeholder="…" size="1"></td>`;
      }).join('')}
    </tr>
  `;

  // Sort click handlers
  thead.querySelectorAll('th[data-field]').forEach(th => {
    th.addEventListener('click', () => {
      const f = th.dataset.field;
      if (tentSortCol === f) tentSortAsc = !tentSortAsc;
      else { tentSortCol = f; tentSortAsc = true; }
      renderTentative();
    });
  });

  // Filter input handlers (debounced)
  wireFilterInputs(thead, tentFilters, renderTentBody);

  // Fix filter row sticky top
  requestAnimationFrame(() => {
    const hdr = thead.querySelector('tr:first-child');
    const filterRow = thead.querySelector('.filter-row');
    if (hdr && filterRow) {
      const h = hdr.offsetHeight;
      filterRow.querySelectorAll('td').forEach(td => { td.style.top = h + 'px'; });
    }
  });

  renderTentBody();
}

// Rows of the Tentative Schedule table: FRNs excluded, typed filters applied, sorted.
function getTentRows() {
  let rows = tentativeAuctions.filter(a => a.floating_rate !== 'Yes');
  rows = rows.filter(r => rowMatchesFilters(r, tentFilters));

  // Sort (raw values, so ISO dates order correctly)
  if (tentSortCol) {
    const field = tentSortCol;
    rows = [...rows].sort((a, b) => {
      const av = a[field] ?? '';
      const bv = b[field] ?? '';
      const cmp = av < bv ? -1 : av > bv ? 1 : 0;
      return tentSortAsc ? cmp : -cmp;
    });
  }
  return rows;
}

function renderTentBody() {
  const tbody = document.getElementById('tentative-tbody');
  const rows = getTentRows();

  // Band by auction_date change
  let band = 0, lastDate = null;
  tbody.innerHTML = rows.map(node => {
    const d = node.auction_date;
    if (d !== lastDate) { lastDate = d; band = 1 - band; }
    const cls = band === 1 ? ' class="row-band-b"' : '';
    let rowHtml = `<tr${cls}>`;
    TENT_FIELDS.forEach(f => {
      const val = node[f.key];
      let cellStyle = '';
      if (f.key === 'tips' && val === 'Yes') cellStyle = ' style="color:#059669; font-weight:600;"';
      rowHtml += `<td${cellStyle}>${fmtVal(val, detectFmt(f.key))}</td>`;
    });
    rowHtml += '</tr>';
    return rowHtml;
  }).join('');
}

// ── Export CSV ────────────────────────────────────────────────────────────────
// Writes the table of the active tab: its visible columns in their order, labelled and
// formatted as the table shows them, and every row that passes the filters in the table's sort.
function exportActiveTab() {
  let name, fields, rows;
  if (document.getElementById('tab-historical').classList.contains('active')) {
    name = `historical-${activeView}`;
    fields = shownCols();
    rows = getActiveRows().rows;
  } else if (document.getElementById('tab-upcoming').classList.contains('active')) {
    name = 'upcoming';
    fields = upcomingHeaders;
    rows = upcomingRows;
  } else {
    name = 'tentative';
    fields = TENT_FIELDS.map(f => f.key);
    rows = getTentRows();
  }
  if (!fields.length) return;
  const labels = name === 'tentative' ? TENT_FIELDS.map(f => f.label) : fields.map(fieldLabel);
  const table = rows.map(r => fields.map(f => fmtVal(r[f], detectFmt(f))));
  const today = new Date().toISOString().substring(0, 10);
  downloadCsv(`auctions-${name}-${today}.csv`, formatCsv(labels, table));
}

// ── Load data ─────────────────────────────────────────────────────────────────
async function loadData() {
  setStatus('Fetching data...');

  const R2_XML_MIRROR = 'https://pub-ba11062b177640459f72e0a88d0261ae.r2.dev/Treasuries/Tentative-Auction-Schedule.xml';

  const [csvResult, upcomingResult, xmlResult] = await Promise.allSettled([
    fetch(R2_CSV_URL, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(`R2 HTTP ${r.status}`); return r.text(); }),
    fetch(upcomingUrl(), { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(`Upcoming HTTP ${r.status}`); return r.text(); }),
    fetch(R2_XML_MIRROR, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(`XML HTTP ${r.status}`); return r.text(); }),
  ]);

  if (xmlResult.status === 'fulfilled') {
    try {
      const parser = new DOMParser();
      const xmlDoc = parser.parseFromString(xmlResult.value, 'text/xml');
      const nodes = xmlDoc.getElementsByTagName('AuctionCalendarDate');
      tentativeAuctions = Array.from(nodes).map(node => ({
        auction_date: node.getElementsByTagName('AuctionDate')[0]?.textContent || '',
        security_term: node.getElementsByTagName('SecurityTermWeekYear')[0]?.textContent || '',
        security_type: node.getElementsByTagName('SecurityType')[0]?.textContent || '',
        reopening: node.getElementsByTagName('ReOpeningIndicator')[0]?.textContent === 'Y' ? 'Yes' : 'No',
        tips: node.getElementsByTagName('TIPS')[0]?.textContent === 'Y' ? 'Yes' : 'No',
        floating_rate: node.getElementsByTagName('FloatingRate')[0]?.textContent === 'Y' ? 'Yes' : 'No',
        announcement_date: node.getElementsByTagName('AnnouncementDate')[0]?.textContent || '',
        settlement_date: node.getElementsByTagName('SettlementDate')[0]?.textContent || '',
      }))
      .filter(a => a.auction_date.trim() !== '') // Remove blank rows
      .sort((a, b) => a.auction_date < b.auction_date ? -1 : a.auction_date > b.auction_date ? 1 : 0); // Sort by date
    } catch (err) {
      console.warn('Error parsing tentative XML:', err);
    }
  }

  if (csvResult.status === 'fulfilled') {
    const { headers, rows } = parseCSV(csvResult.value);
    allColumns = headers;
    allData = rows;
    ['all', 'bills', 'notesbonds', 'tips'].forEach(v => {
      if (!orderedColumns[v].length) {
        const defs = DEFAULT_COLS[v];
        const rest = allColumns.filter(c => !defs.includes(c));
        orderedColumns[v] = [...defs, ...rest];
      }
    });

    // Initialize date range filter (if not already initialized)
    if (!dateRangeFilter) {
      dateRangeFilter = createDateRangeFilter({
        popperId: 'rangePopover',
        fromInputId: 'rangeFrom',
        toInputId: 'rangeTo',
        titleId: 'rangePopoverTitle',
        doneButtonId: 'rangeDoneBtn',
        clearButtonId: 'rangeClearBtn',
        onApply: (field, from, to) => renderTable(),
      });
    }

    renderColList();
    renderTable();
  } else {
    setStatus(`Failed to load auction data: ${csvResult.reason}`, true);
    console.error(csvResult.reason);
    return;
  }

  renderUpcoming(upcomingResult.status === 'fulfilled' ? upcomingResult.value : null);
  if (upcomingResult.status === 'rejected') console.warn('Upcoming fetch failed:', upcomingResult.reason);

  setStatus(`Updated: ${new Date().toLocaleTimeString()}`);
}

// ── Resizing Logic ───────────────────────────────────────────────────────────
let isResizing = false;
let startX, startWidth, resizerField;

function initResizing() {
  const resizers = document.querySelectorAll('.resizer');
  resizers.forEach(resizer => {
    resizer.addEventListener('mousedown', e => {
      e.preventDefault();
      e.stopPropagation(); // prevent sort
      isResizing = true;
      resizerField = resizer.parentElement.dataset.field;
      startX = e.pageX;
      startWidth = resizer.parentElement.offsetWidth;
      document.body.style.cursor = 'col-resize';
    });

    resizer.addEventListener('dblclick', e => {
      e.stopPropagation();
      const field = resizer.parentElement.dataset.field;
      delete viewState[activeView].colWidths[field];
      renderTable();
    });
  });
}

window.addEventListener('mousemove', e => {
  if (!isResizing) return;
  const width = Math.max(30, startWidth + (e.pageX - startX));
  viewState[activeView].colWidths[resizerField] = width;

  // Real-time update ONLY table cells in this column for smooth feel
  const cells = document.querySelectorAll(`th[data-field="${resizerField}"], td[data-field="${resizerField}"]`);
  cells.forEach(c => {
    c.style.width = width + 'px';
    c.style.minWidth = width + 'px';
  });
});

window.addEventListener('mouseup', () => {
  if (isResizing) {
    isResizing = false;
    document.body.style.cursor = '';
    renderTable(); // finalized re-render
  }
});

// ── Init ──────────────────────────────────────────────────────────────────────
function init() {
  // View tab buttons
  document.querySelectorAll('.view-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.view-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      selectView(btn.dataset.view);
    });
  });

  // Column search
  document.getElementById('colSearch').addEventListener('input', e => {
    viewState[activeView].colSearch = e.target.value;
    renderColList();
  });

  // Sort Selected
  document.getElementById('sortSelectedBtn').addEventListener('click', () => {
    document.getElementById('colSearch').value = '';
    viewState[activeView].colSearch = '';
    const visible = viewCols[activeView];
    orderedColumns[activeView].sort((a, b) => {
      const aVis = visible.has(a);
      const bVis = visible.has(b);
      if (aVis && !bVis) return -1;
      if (!aVis && bVis) return 1;
      return 0;
    });
    renderColList();
    renderTable();
  });

  // Reset defaults
  document.getElementById('resetColsBtn').addEventListener('click', () => {
    viewCols[activeView] = new Set(DEFAULT_COLS[activeView]);
    const defs = DEFAULT_COLS[activeView];
    const rest = allColumns.filter(c => !defs.includes(c));
    orderedColumns[activeView] = [...defs, ...rest];
    viewState[activeView].colWidths = { ...DEFAULT_COL_WIDTHS };
    renderColList();
    renderTable();
  });

  // Clear filters
  document.getElementById('clearFiltersBtn').addEventListener('click', () => {
    viewState[activeView].filters = {};
    clearDateRanges();
    renderTable();
  });


  // Tab switching
  document.getElementById('tabHeader').addEventListener('click', e => {
    const btn = e.target.closest('.tab-btn');
    if (!btn) return;

    saveScroll();
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-pane').forEach(p => p.classList.remove('active'));
    
    const tabName = btn.dataset.tab;
    btn.classList.add('active');
    document.getElementById(`tab-${tabName}`).classList.add('active');
    
    if (tabName === 'tentative') {
      renderTentative();
      document.getElementById('row-count').textContent = '';
    } else if (tabName === 'upcoming') {
      showUpcomingCount();
    } else {
      renderTable(); // Updates row-count for historical
      restoreScroll();
    }
  });

  // Refresh
  document.getElementById('refreshBtn').addEventListener('click', loadData);

  // Export CSV
  document.getElementById('exportBtn').addEventListener('click', exportActiveTab);

  loadData();
}

init();
