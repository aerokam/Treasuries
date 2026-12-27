#!/usr/bin/env node
// Builds the levelled data flow diagrams under knowledge/ from the model below.
// Run: node scripts/build-dfd.cjs
//
// Level 0 (knowledge/DFD_LEVEL0.html, the context diagram) is hand-written and not generated
// here. It is one level of the Knowledge Map, not the whole of it -- the user-facing term
// covers every diagram and spec the portal has, not this one file.
// Everything else is, so a diagram is never hand-edited out of step with its model.
//
// Naming: below Level 1 a process is named by a verb phrase stating what it does, with no
// article; at Level 1 an app is named as the portal names it. A data flow is named by one
// noun for the structure it holds, defined in knowledge/DATA_DICTIONARY.md §6.0 or as a
// term there. Two structures passing between the same two processes are two flows.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const NL = '\r\n';
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const V = p => 'viewer.html#/md/' + p;
const DS = a => V('knowledge/DATA_DICTIONARY.md#' + (a || '2.0-data-stores-s'));
const K = 'YieldCurves/knowledge/';
const KC = 'knowledge/';
const F31 = KC + '1.3.1_Parse_Sources_And_Calculate_Yields.md';

// ── connections ─────────────────────────────────────────────────────────────
// Which data stores each lowest-level process reads and writes, and which external entities feed
// it, are held in knowledge/connections.json and nowhere in this script. A higher-level process is
// the union of the processes numbered under it.
const CONN = JSON.parse(fs.readFileSync(path.join(ROOT, 'knowledge/connections.json'), 'utf8'));
const under = id => {
  const hit = Object.entries(CONN.processes).filter(([p]) => p === id || p.startsWith(id + '.'));
  if (!hit.length) { console.error(`process ${id} is not in knowledge/connections.json`); process.exit(1); }
  return hit;
};
const storesOf = (id, kind = 'reads') => [...new Set(under(id).flatMap(([, p]) => p[kind] || []))];
const entitiesOf = id => [...new Set(under(id).flatMap(([, p]) => Object.keys(p.from || {})))];
// The ids a page gives the stores process id reads, from the page's list of stores.
const readsOf = (id, stores) => storesOf(id).map(sid => {
  const s = stores.find(x => x.href && x.href.endsWith('#' + sid.toLowerCase()));
  if (!s) { console.error(`process ${id} reads ${sid}, which its diagram does not list`); process.exit(1); }
  return s.id;
});

// ── geometry ────────────────────────────────────────────────────────────────
// A flow bows off its chord, as DeMarco drew them. The bow is not fixed: the
// candidates below are tried in order and the first one taken that clears every
// process it is not attached to, so no flow passes behind a bubble. Positive bows
// come first, which puts the curve — and its label — above the chord, where a
// label is not hidden by the flows beneath it.
const BOWS = [0.08, 0.16, 0.26, -0.08, -0.16, -0.26, 0.38, -0.38];
function curveWith(x1, y1, x2, y2, bow) {
  const dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1;
  const ux = dx / L, uy = dy / L;
  const perp = [uy, -ux];              // for a rightward chord this points up the page
  return { x1, y1, x2, y2, perp, L, cx: (x1 + x2) / 2 + perp[0] * bow * L, cy: (y1 + y2) / 2 + perp[1] * bow * L };
}
function pointOn(c, t) {
  const u = 1 - t;
  return [u * u * c.x1 + 2 * u * t * c.cx + t * t * c.x2,
          u * u * c.y1 + 2 * u * t * c.cy + t * t * c.y2];
}
function clears(c, obstacles) {
  for (let i = 1; i < 20; i++) {
    const [x, y] = pointOn(c, i / 20);
    for (const o of obstacles) if (Math.hypot(x - o.x, y - o.y) < o.r + 10) return false;
  }
  return true;
}

// A flow label is one term, and clicking it opens that term's Data Dictionary entry.
// A label listing several terms is a build error: two structures are two flows. A
// term with no entry is reported rather than linked, so the shortfall stays visible.
const DD = 'viewer.html#/md/knowledge/DATA_DICTIONARY.md#';
const TERMS = {
  'source data': 'source-data', 'reference data': 'reference-data', 'app inputs': 'app-inputs',
  'app outputs': 'app-outputs', 'downloaded data sets': 'downloaded-data-sets',
  'FedInvest daily price list': 'fedinvest-daily-price-list', 'daily Ref CPI': 'daily-ref-cpi',
  'auction results': 'auction-results', 'TIPS reference data': 'tips-reference-data',
  'monthly CPI-U': 'monthly-cpi-u', 'market yields': 'market-yields', 'market quotes': 'market-quotes',
  'fund holdings': 'fund-holdings', 'GSW curve parameters': 'gsw-curve-parameters',
  'CMT rates': 'cmt-rates', 'CMT': 'cmt', 'R-CMT': 'r-cmt', 'holiday recommendations': 'holiday-recommendations',
  'tentative auction schedule': 'tentative-auction-schedule', 'CPI release schedule': 'cpi-release-schedule',
  'TIPS prices': 'tips-prices', 'Treasury prices': 'treasury-prices', 'TIPS quotes': 'tips-quotes',
  'Treasury quotes': 'treasury-quotes', 'TIPS yields': 'tips-yields', 'Treasury yields': 'treasury-yields',
  'SA factors': 'sa-factor', 'Ref CPI': 'ref-cpi', 'SA yields': 'sa-yields', 'SAO yields': 'sao-yields',
  'spot yield curves': 'spot-yield-curves', 'breakeven inflation': 'breakeven-inflation',
  'bid and ask spreads': 'bid-and-ask-spreads', 'settlement date': 'settlement-date',
  'download date': 'download-date', 'bond holidays': 'bond-holiday',
  'view selections': 'view-selections', 'axis scales': 'axis-scales', 'drill request': 'drill-request',
  'charts and tables': 'charts-and-tables', 'drill popup': 'drill-popup',
  'live quotes': 'live-quotes', 'upcoming auctions': 'upcoming-auctions', 'yield series': 'yield-series', 'day change': 'day-change',
  'TIPS market data': 'tips-market-data',
  'SA yield series': 'sa-yield-series',
  'CPI series': 'cpi-series', 'TIPS reference rows': 'tips-reference-rows',
  'deck pages': 'deck-pages', 'OID': 'oid',
  'ladder parameters': 'ladder-parameters', 'build result': 'build-result', 'before-state preview': 'before-state-preview',
  'rebalance result': 'rebalance-result', 'ladder table': 'ladder-table', 'ladder export': 'ladder-export',
  'trade ticket': 'trade-ticket', 'construction parameters': 'construction-parameters', 'cash flow calendar': 'cash-flow-calendar',
  'Holdings File': 'holdings-file', 'DARA Plan File': 'dara-plan-file', 'TIPS Transactions File': 'tips-transactions-file',
  'OID Calculator User Selections': 'oid-calculator-user-selections', 'OID Range': 'oid-range', 'Index Ratio Rounding': 'index-ratio-rounding', 'OID Entry': 'oid-entry',
  'Document Selection': 'document-selection', 'Document Text': 'document-text',
  'per-year DARA': 'per-year-dara',
  'holdings': 'holdings', 'DARA plan': 'dara-plan',
};
const unlinked = new Set();
function labelMarkup(text) {
  if (text.includes(',')) { console.error(`flow label lists more than one term: "${text}"`); process.exit(1); }
  const term = text.replace(/\s*[→←].*$/, '').trim();       // a process number after an arrow is not a term
  const tail = text.slice(term.length);
  const a = TERMS[term];
  if (!a) { unlinked.add(term); return esc(text); }
  return `<a href="${DD}${a}"><tspan class="lk">${esc(term)}</tspan></a>${esc(tail)}`;
}
const labelAt = (x, y, text, anchor) =>
  `  <text class="flow-label" x="${Math.round(x)}" y="${Math.round(y)}"${anchor ? ` text-anchor="${anchor}"` : ''}>${labelMarkup(text)}</text>`;

// A label sits by the process that consumes the flow, where the flows have fanned
// apart, rather than at the midpoint where they cross and it is unclear which flow
// a label belongs to. Placed labels are remembered so a later one steps aside.
function flow(x1, y1, x2, y2, opts = {}) {
  const obstacles = opts.obstacles || [], placed = opts.placed;
  let c = null;
  for (const b of (opts.bows || BOWS)) { const k = curveWith(x1, y1, x2, y2, b); if (clears(k, obstacles)) { c = k; break; } }
  if (!c) c = curveWith(x1, y1, x2, y2, BOWS[0]);
  const out = [`  <path class="flow" d="M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${c.cx.toFixed(1)} ${c.cy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}" marker-end="url(#a1)"/>`];
  if (opts.text) {
    const w = opts.text.length * 6.2, h = 15;
    const avoid = opts.labelAvoid || [];
    const onCircle = (b, o) => Math.hypot(Math.max(b.x, Math.min(o.x, b.x + b.w)) - o.x, Math.max(b.y, Math.min(o.y, b.y + b.h)) - o.y) < o.r + 3;
    let best = null;
    search:
    for (const tt of [0.82, 0.74, 0.9, 0.66, 0.58, 0.5, 0.42, 0.34, 0.26]) {
      for (const side of [1, -1]) {
        const [px, py] = pointOn(c, tt);
        const lx = px + c.perp[0] * 11 * side, ly = py + c.perp[1] * 11 * side + (side > 0 ? -3 : 12);
        const box = { x: lx - w / 2, y: ly - h, w, h };
        const hit = (placed || []).some(q => box.x < q.x + q.w && box.x + box.w > q.x && box.y < q.y + q.h && box.y + box.h > q.y)
          || avoid.some(o => onCircle(box, o));
        if (!hit) { best = { lx, ly, box }; break search; }
        if (!best) best = { lx, ly, box };
      }
    }
    if (placed) placed.push(best.box);
    out.push(`  <text class="flow-label" x="${best.lx.toFixed(0)}" y="${best.ly.toFixed(0)}" text-anchor="middle">${labelMarkup(opts.text)}</text>`);
  }
  return out.join(NL);
}
// The flows between one pair of processes, each drawn on its own line, set apart
// across the chord so neither hides the other.
function flowSet(x1, y1, x2, y2, labels, opts = {}) {
  const L = Math.hypot(x2 - x1, y2 - y1) || 1, nx = -(y2 - y1) / L, ny = (x2 - x1) / L;
  return labels.map((text, k) => {
    const o = (k - (labels.length - 1) / 2) * 20;
    return flow(x1 + nx * o, y1 + ny * o, x2 + nx * o, y2 + ny * o, { ...opts, text });
  }).join(NL);
}
const toCircle = (x1, y1, cx, cy, r) => { const dx = cx - x1, dy = cy - y1, L = Math.hypot(dx, dy) || 1; return [cx - r * dx / L, cy - r * dy / L]; };
const fromCircle = (cx, cy, r, x2, y2) => { const dx = x2 - cx, dy = y2 - cy, L = Math.hypot(dx, dy) || 1; return [cx + r * dx / L, cy + r * dy / L]; };

// Orthogonal H-V-H routing for a dense many-to-many region between two columns — a
// curve there has no way to avoid crossing whatever sits between its two endpoints, and
// is hard to trace by eye once several of them cross the same intervening column, or once
// several unrelated edges share a lane and a viewer can no longer tell which vertical
// belongs to which horizontal. Every line here gets its own lane, never shared with a
// different line — the only line that fans to more than one horizontal is a genuine
// single flow with several consumers (routeLines' 'trunk' kind), drawn as one vertical
// with a branch at each real consumer's row and nowhere else, so a vertical crossing an
// unrelated row without a branch there is unambiguously just passing through, not
// terminating. Shortest-span lines get the innermost lane (closest to the column), so a
// short local hop's own stub never has to reach out through a lane a long-spanning line
// or trunk owns.
function routeLines(lines, x0, x1) {
  lines.sort((a, b) => a.span - b.span);
  lines.forEach((ln, i) => { ln.laneX = x0 + (i + 1) * (x1 - x0) / (lines.length + 1); });
}
function drawLine(P, ln) {
  if (ln.kind === 'trunk') {
    const ys = [ln.rootY, ...ln.branches.map(b => b.y)];
    P.push(`  <path class="flow" d="M ${ln.rootX.toFixed(1)} ${ln.rootY.toFixed(1)} H ${ln.laneX.toFixed(1)}"/>`);
    P.push(`  <path class="flow" d="M ${ln.laneX.toFixed(1)} ${Math.min(...ys).toFixed(1)} V ${Math.max(...ys).toFixed(1)}"/>`);
    ln.branches.forEach(b => {
      P.push(`  <path class="flow" d="M ${ln.laneX.toFixed(1)} ${b.y.toFixed(1)} H ${b.x.toFixed(1)}" marker-end="url(#a1)"/>`);
    });
  } else {
    P.push(`  <path class="flow" d="M ${ln.x1.toFixed(1)} ${ln.y1.toFixed(1)} H ${ln.laneX.toFixed(1)} V ${ln.y2.toFixed(1)} H ${ln.x2.toFixed(1)}" marker-end="url(#a1)"/>`);
  }
}

const marker = () => `  <defs><marker id="a1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto"><path d="M 0 0 L 10 5 L 0 10 z" fill="#55558c"/></marker></defs>`;

// An entity or store box names its identifier in parentheses, the same form the
// prose everywhere else uses (FedInvest (E1), Market quotes (S7)) — derived from
// the href's own trailing anchor so every call site gets it with no data change.
function idSuffix(href) {
  const m = /#([esm])(\d+)$/.exec(href);
  return m ? ` (${m[1].toUpperCase()}${m[2]})` : '';
}
// An external entity, drawn as a box at whichever level the process reading it is
// decomposed into the specific jobs or processes that actually do the reading —
// see DFD_Worklist.md §4.0. Multi-line name, centered on its own y.
function entityShape(x, y, w, h, href, lines) {
  const top = y - h / 2;
  const suf = idSuffix(href);
  const shown = suf ? [...lines.slice(0, -1), lines[lines.length - 1] + suf] : lines;
  return [`  <a class="entity" href="${href}">`,
    `    <rect x="${x}" y="${top}" width="${w}" height="${h}" rx="3"/>`,
    ...shown.map((ln, k) => `    <text class="e-name" x="${x + w / 2}" y="${top + h / 2 + (k - (shown.length - 1) / 2) * 16 + 5}">${esc(ln)}</text>`),
    `  </a>`].join(NL);
}
// closed draws the two ends as well, for a tall store that stands for several.
function storeShape(x, y, w, href, name, plain, h = 40, closed = false) {
  return [`  <a class="store" href="${href}">`,
    `    <rect x="${x}" y="${y - h / 2}" width="${w}" height="${h}" fill="transparent" stroke="none"/>`,
    `    <line x1="${x}" y1="${y - h / 2}" x2="${x + w}" y2="${y - h / 2}"/>`,
    `    <line x1="${x}" y1="${y + h / 2}" x2="${x + w}" y2="${y + h / 2}"/>`,
    ...(closed ? [`    <line x1="${x}" y1="${y - h / 2}" x2="${x}" y2="${y + h / 2}"/>`, `    <line x1="${x + w}" y1="${y - h / 2}" x2="${x + w}" y2="${y + h / 2}"/>`] : []),
    `    <text class="s-name" x="${x + w / 2}" y="${y + 5}">${esc(name + (plain ? '' : idSuffix(href)))}</text>`, `  </a>`].join(NL);
}
// caption, when given, is written beneath the circle: the portal name of an app.
function procShape(cx, cy, r, href, id, lines, caption) {
  const top = cy - 20 - (lines.length - 2) * 8;
  return [`  <a class="process" href="${href}">`, `    <circle cx="${cx}" cy="${cy}" r="${r}"/>`,
    `    <text class="p-id" x="${cx}" y="${top}">${esc(id)}</text>`,
    ...lines.map((ln, k) => `    <text class="p-name" x="${cx}" y="${top + 21 + k * 16}">${esc(ln)}</text>`),
    ...(caption ? [`    <text class="p-app" x="${cx}" y="${cy + r + 17}">${esc(caption)}</text>`] : []),
    `  </a>`].join(NL);
}
// A shared module: a real, independently reusable code file called by two or more sibling
// processes. A square was tried and rejected: a rectangle is already the entity shape, and
// two rectangular categories on one diagram invites confusing a module for an entity. A
// circle in the module's own distinct color reads as "a process-like thing, but not a
// pipeline step of this diagram" instead. Registered once in SharedModules.md; every
// consuming process's own diagram draws its own copy of this shape, all pointing at the
// identical href, per DFD_Worklist.md §2.0.
function moduleShape(cx, cy, r, href, id, lines) {
  const top = cy - 14 - (lines.length - 1) * 7;
  return [`  <a class="module" href="${href}">`,
    `    <circle cx="${cx}" cy="${cy}" r="${r}"/>`,
    `    <text class="p-id" x="${cx}" y="${top}">${esc(id)}</text>`,
    ...lines.map((ln, k) => `    <text class="m-name" x="${cx}" y="${top + 17 + k * 14}">${esc(ln)}</text>`),
    `  </a>`].join(NL);
}
// ── shared modules on a diagram ─────────────────────────────────────────────
// A shared module is drawn on every diagram where a process of that diagram calls it
// (DFD_Worklist.md §2.0): one circle per module, however many processes call it, and one arrow
// from the circle to each caller. The arrow points from the module toward the process, the
// same direction a store's data takes toward the job reading it, since a module is a resource
// a process draws on rather than a data-transformation step of its own. A module is drawn on
// the diagram where its caller appears at the lowest level: a process with a Level 3 page is
// listed on that page and not on its Level 2 page. A call that goes only through another module
// is listed in SharedModules.md and is not drawn. Each page's SHARED entry holds where its
// circles sit (at), the module ids each process calls (calls, in the page's process order) and
// the circle radius (r); the viewBox grows to take in any circle placed beyond the page's edge.
const MODULE_NAMES = {
  m1: ['csv.js'], m2: ['settlement.js'], m3: ['bond-math.js'], m4: ['market-', 'quotes.js'], m5: ['ladder-', 'core.js'],
  m6: ['drill.js'], m7: ['popup.js'], m8: ['modal.js'], m9: ['gap-math.js'], m10: ['shape-math.js'],
  m11: ['chart-keys.js'], m12: ['chart-time-', 'axis.js'], m13: ['market-data.js'], m14: ['ref-cpi.js'],
  m15: ['sa-yields.js'], m16: ['spot-curve.js'],
  m22: ['date-', 'picker.js'],
  m23: ['date-range-', 'filter.js'],
  m24: ['tips-reference-', 'rows.js'],
  m25: ['tips-reference-', 'table.js'],
  m26: ['fedinvest-', 'prices.js'],
};
// The ingestion jobs 1.2 to 1.16 are registered below from INGEST_JOBS, with the job's own module list.
const SHARED = {
  'ingest-fedinvest': { r: 46,
    at: { m1: [310, 326], m2: [513, 296], m3: [644, 466], m26: [800, 560] },
    calls: { '1.1.1': ['m1', 'm2'], '1.1.2': ['m26'], '1.1.3': ['m2', 'm3', 'm26'] } },
  'ingest-yieldcurvedata': { r: 46,
    at: { m14: [546, 66], m15: [669, 46], m16: [746, 306], m3: [406, 366] },
    calls: { '1.3.2': ['m14', 'm15'], '1.3.3': ['m16'], '1.3.4': ['m3', 'm16'] } },
  'yc': { r: 46, at: {}, calls: {} },
  'ingest-yieldcurvedata-parse': { r: 46,
    at: { m1: [271, 701], m4: [666, 486], m2: [496, 712], m3: [1046, 746], m26: [640, 90] },
    calls: { '1.3.1.1': ['m1', 'm26'], '1.3.1.2': ['m4'], '1.3.1.3': ['m1'], '1.3.1.4': ['m1', 'm2'], '1.3.1.5': ['m2'], '1.3.1.6': ['m3'], '1.3.1.7': ['m3'] } },
  'yc-render': { r: 46,
    at: { m22: [153, 246], m11: [153, 606], m12: [786, 586], m2: [806, 406], m3: [706, 6], m16: [496, 66], m14: [286, 766] },
    calls: { '3.2.1': ['m22'], '3.2.2': ['m11', 'm12'], '3.2.3': ['m2', 'm3', 'm12'], '3.2.4': ['m2', 'm16'], '3.2.6': ['m12'] },
    bows: { 'm12>3.2.2': [0.16], 'm2>3.2.3': [-0.08] } },
  'ym': { r: 46,
    at: { m2: [526, 886], m1: [1147, 60], m3: [724, 866], m15: [884, 886], m11: [766, 66], m12: [964, 286] },
    calls: { '2.2': ['m2'], '2.3': ['m1'], '2.4': ['m1', 'm2', 'm3', 'm15'], '2.5': ['m1', 'm11', 'm12'] },
    bows: { 'm1>2.4': [0.5] } },
  'tlm': { r: 50,
    at: { m3: [515, 168], m13: [487, 50] },
    calls: { '4.6': ['m3', 'm13'] } },
  'tlm-load': { r: 50,
    at: { m2: [1150, 420], m3: [1150, 100], m4: [1150, 260], m13: [560, 350], m1: [1150, 580] },
    calls: { '4.1.1': ['m2', 'm3', 'm4', 'm13'], '4.1.3': ['m1', 'm2', 'm13'] },
    bows: { 'm2>4.1.1': [-0.5], 'm2>4.1.3': [-0.08], 'm3>4.1.1': [-0.08] } },
  'tlm-build': { r: 50,
    at: { m5: [920, 220], m14: [540, 70], m3: [920, 360] },
    calls: { '4.3.1': ['m5', 'm14'], '4.3.2': ['m5', 'm3'] } },
  'tlm-rebalance': { r: 50,
    at: { m5: [980, 450], m9: [980, 730], m10: [980, 230], m14: [523, 380], m3: [980, 590] },
    calls: { '4.4.1': ['m5', 'm9', 'm10', 'm14'], '4.4.2': ['m3', 'm5', 'm10'], '4.4.3': ['m5', 'm3', 'm9', 'm10', 'm14'] },
    bows: { 'm5>4.4.3': [-0.08], 'm9>4.4.1': [0] } },
  'tlm-render': { r: 46,
    at: { m6: [595, 310], m14: [1200, 515], m5: [890, 510], m7: [630, 515], m8: [760, 280], m3: [905, 1010], m2: [1328, 1008], m9: [620, 995], m25: [1350, 280] },
    calls: { '4.5.1': ['m6', 'm14'], '4.5.2': ['m5', 'm6', 'm7', 'm8', 'm14', 'm25'], '4.5.3': ['m3', 'm6', 'm7', 'm8', 'm14'], '4.5.4': ['m2', 'm3', 'm5', 'm6', 'm7', 'm8', 'm9', 'm14'] } },
  'tipsref': { r: 50,
    at: { m24: [570, 150], m13: [419, 550], m25: [1100, 525] },
    calls: { '6.1': ['m13', 'm24'], '6.2': ['m24'], '6.3': ['m25'], '6.4': ['m25'] } },
  'primer': { r: 46,
    at: { m1: [544, 386], m14: [786, 346], m3: [986, 386] },
    calls: { '10.2': ['m1', 'm14'], '10.3': ['m3', 'm14'] } },
  'cpi': { r: 46,
    at: { m1: [446, 166], m11: [1091, 228], m12: [1062, 454], m22: [966, 106] },
    calls: { '7.1': ['m1'], '7.3': ['m11', 'm12', 'm22'] } },
  'tx': { r: 46,
    at: { m13: [440, 166], m14: [700, 770] },
    calls: { '8.1': ['m13'], '8.2': ['m14'] } },
  'fund': { r: 46,
    at: { m1: [386, 466] },
    calls: { '9.1': ['m1'] } },
  'auctions': { r: 46,
    at: { m23: [806, 266] },
    calls: { '5.2': ['m23'] } },
  'sa': { r: 46,
    at: { m1: [466, 206], m2: [388, 486], m3: [926, 206] },
    calls: { '11.1': ['m1', 'm2'], '11.2': ['m3'] } },
};
const SHARED_NOTE = '  The amber circles are shared modules (<a href="' + V('knowledge/SharedModules.md') + '">SharedModules.md</a>), not process steps of this diagram.';
function sharedModules(page) {
  const spec = SHARED[page] || { at: {}, calls: {} }, r = spec.r || 46;
  const mods = Object.entries(spec.at).map(([id, [x, y]]) => ({ id, x, y, r }));
  const byId = Object.fromEntries(mods.map(m => [m.id, m]));
  return {
    obstacles: mods.map(m => ({ x: m.x, y: m.y, r: m.r })),
    // The page's viewBox: [minX, minY, width, height], taking in every circle.
    viewBox(W, H) {
      const x0 = Math.min(0, ...mods.map(m => Math.floor(m.x - m.r - 12))), y0 = Math.min(0, ...mods.map(m => Math.floor(m.y - m.r - 12)));
      const x1 = Math.max(W, ...mods.map(m => Math.ceil(m.x + m.r + 12))), y1 = Math.max(H, ...mods.map(m => Math.ceil(m.y + m.r + 12)));
      return [x0, y0, x1 - x0, y1 - y0]; },
    flows(P, px, py, PR, OBS) {
      Object.entries(spec.calls).forEach(([pid, ids]) => ids.forEach(id => {
        const m = byId[id];
        if (!m || px[pid] === undefined) { console.error(`shared module ${id} or process ${pid} is not drawn on ${page}`); process.exit(1); }
        const [x1, y1] = fromCircle(m.x, m.y, m.r, px[pid], py[pid]);
        const [x2, y2] = toCircle(x1, y1, px[pid], py[pid], PR);
        const others = OBS.filter(o => !(o.x === m.x && o.y === m.y) && !(o.x === px[pid] && o.y === py[pid]));
        P.push(flow(x1, y1, x2, y2, { obstacles: others, bows: (spec.bows || {})[id + '>' + pid] }));
      })); },
    shapes(P) { mods.forEach(m => P.push(moduleShape(m.x, m.y, m.r, V('knowledge/SharedModules.md#' + m.id), m.id.toUpperCase(), MODULE_NAMES[m.id]))); },
  };
}

// ── process 1: the ingestion jobs ───────────────────────────────────────────
// The one definition of the jobs, of the external entities they read and of the data stores they
// read and write. Level 2 of process 1 and the Level 3 page of every job are drawn from it, so a
// store, an entity or a job is named, linked and wired in one place. Reads and writes are what the
// job's process spec states; modules are the shared modules whose Called by line in
// knowledge/SharedModules.md names the job (1.1 names its three processes there, so its Level 3
// page keeps its own SHARED entry). stops, where the spec states it, says when the run writes nothing.
const INGEST_STORES = {
  fedinv: ['YieldsFromFedInvestPrices', DS('s1')], fedhist: ['FedInvestPriceYieldHistory', DS('s26')], tipsref: ['TIPS reference data', DS('s2')],
  refcpi: ['Ref CPI', DS('s3')],
  auctions: ['Auction results', DS('s5')], yhist: ['Yield history', DS('s6')],
  quotes: ['Market quotes', DS('s7')], cpihist: ['CPI', DS('s8')],
  tent: ['Tentative auction schedule', DS('s9')],
  funds: ['Fund holdings', DS('s11')], gsw: ['GSW curve parameters', DS('s12')],
  cmt: ['CMT rates', DS('s24')], rcmt: ['R-CMT rates', DS('s25')],
  yc: ['Yield curves', DS('s13')], bei: ['Breakeven inflation', DS('s14')],
  spread: ['Bid and ask spreads', DS('s15')], hol: ['Bond holidays', DS('s16')],
  ia: ['Intraday archive', DS('s18')],
  cpisched: ['CPI release schedule', DS('s19')],
};
const INGEST_ENTITIES = {
  e1: { name: ['FedInvest'], href: DD + 'e1' },
  e2: { name: ['TreasuryDirect', 'SecIndex'], href: DD + 'e2' },
  e15: { name: ['TreasuryDirect'], href: DD + 'e15' },
  e3: { name: ['FiscalData'], href: DD + 'e3' },
  e4: { name: ['BLS'], href: DD + 'e4' },
  e5: { name: ['CNBC'], href: DD + 'e5' },
  e6: { name: ['Market quotes', 'source'], href: DD + 'e6' },
  fund: { name: ['Fund providers', '(E7-E12)'], href: DD + 'fund-holdings', sources: 6 },
  e13: { name: ['Federal Reserve', 'FEDS 2008-05'], href: DD + 'e13' },
  e14: { name: ['Treasury Tentative', 'Auction Schedule'], href: DD + 'e14' },
  e16: { name: ['Treasury Par', 'Yield Curve Rates'], href: DD + 'e16' },
  e17: { name: ['SIFMA U.S. Holiday', 'Recommendations'], href: DD + 'e17' },
};
const INGEST_JOBS = [
  { id: '1.1', slug: 'FEDINVEST', file: '1.1_Download_FedInvest_Prices.md', title: 'Download FedInvest prices and calculate yields',
    name: ['Download', 'FedInvest prices', 'and calculate', 'yields'] },
  { id: '1.2', slug: 'MARKETQUOTES', file: '1.2_Download_Market_Quotes.md', title: 'Download market quotes',
    name: ['Download', 'market quotes'],
    modules: ['m1', 'm2', 'm4'],
    stops: 'The run is skipped on a weekend or a Bond Holiday, and {quotes} is left unchanged when the capture holds fewer than 10 TIPS rows.' },
  { id: '1.3', slug: 'YIELDCURVEDATA', file: '1.3_Calculate_Yield_Curve_Data_Sets.md', title: 'Calculate yield curve data sets',
    name: ['Calculate', 'yield curve', 'data sets'] },
  { id: '1.4', slug: 'AUCTIONRESULTS', file: '1.4_Fetch_Auction_Results.md', title: 'Fetch auction results',
    name: ['Fetch auction', 'results'],
    modules: ['m1'],
    stops: 'The run ends with an error and writes nothing when {auctions} is missing or lacks a column of the table it reads.' },
  { id: '1.5', slug: 'AUCTIONSCHEDULE', file: '1.5_Fetch_Tentative_Auction_Schedule.md', title: 'Fetch tentative auction schedule',
    name: ['Fetch tentative', 'auction', 'schedule'] },
  { id: '1.6', slug: 'TIPSREFERENCE', file: '1.6_Fetch_TIPS_Reference_Data.md', title: 'Fetch TIPS reference data',
    name: ['Fetch TIPS', 'reference data'],
    modules: ['m1'] },
  { id: '1.7', slug: 'YIELDHISTORY', file: '1.7_Update_Yield_History.md', title: 'Update yield history',
    name: ['Update yield', 'history'] },
  { id: '1.8', slug: 'INTRADAYARCHIVE', file: '1.8_Archive_Intraday_Yields.md', title: 'Archive intraday yields',
    name: ['Archive', 'intraday yields'] },
  { id: '1.12', slug: 'CPIHISTORY', file: '1.12_Fetch_CPI.md', title: 'Fetch CPI',
    name: ['Fetch CPI', 'history'],
    stops: 'The run is skipped when the current date, on an Eastern clock, is not a Release Date of {cpisched}. The run ends with an error and fetches nothing when {cpisched} cannot be read.' },
  { id: '1.13', slug: 'DAILYREFCPI', file: '1.13_Calculate_Daily_Ref_CPI.md', title: 'Calculate daily Ref CPI',
    name: ['Calculate', 'daily Ref CPI'],
    modules: ['m14'],
    stops: '{refcpi} is not written when {cpihist} cannot be read, or when the merged series has a gap of more than one calendar day.' },
  { id: '1.14', slug: 'FUNDHOLDINGS', file: '1.14_Enrich_Fund_Holdings.md', title: 'Enrich fund holdings',
    name: ['Enrich fund', 'holdings'],
    modules: ['m26', 'm1', 'm2', 'm3', 'm4'], moduleD: 280 },
  { id: '1.15', slug: 'GSWCURVE', file: '1.15_Fetch_GSW_Curve_Parameters.md', title: 'Fetch GSW curve parameters',
    name: ['Fetch GSW', 'curve parameters'] },
  { id: '1.16', slug: 'CPIRELEASESCHEDULE', file: '1.16_Fetch_CPI_Release_Schedule.md', title: 'Fetch CPI release schedule',
    name: ['Fetch CPI', 'release', 'schedule'],
    stops: 'The run ends with an error and writes nothing when the release table is missing or has no rows, when a Release Date cannot be read, or when two rows share a Release Date.' },
  { id: '1.17', slug: 'CHECKREFCPI', file: '1.17_Check_Daily_Ref_CPI.md', title: 'Check daily Ref CPI',
    name: ['Check daily', 'Ref CPI'],
    stops: 'The run is skipped when the day before the current date, on an Eastern clock, is not a Release Date of {cpisched}. The run ends with an error and fetches nothing when {cpisched} cannot be read. The run writes no store: it reports a match, a mismatch, or a range {refcpi} holds that TreasuryDirect SecIndex has not yet published.' },
  { id: '1.18', slug: 'CMTRATES', file: '1.18_Fetch_CMT_Rates.md', title: 'Fetch CMT rates',
    name: ['Fetch CMT', 'rates'],
    stops: 'A series writes nothing, and the run ends with an error, when a yearly file cannot be read, has no Date column or a maturity that is not a column of the store, or has a Date that cannot be read or is repeated. A failure in one series does not stop the other.' },
  { id: '1.19', slug: 'BONDHOLIDAYS', file: '1.19_Update_Bond_Holidays.md', title: 'Update bond holidays',
    name: ['Update bond', 'holidays'],
    stops: 'The run ends with an error and writes nothing when the dates of {hol} that SIFMA recommends and the dates the holiday rules give differ from today on, or when SIFMA states no full year through next calendar year.' },
];
// The fund providers are drawn as one box at this level.
const FUND_PROVIDERS = ['E7', 'E8', 'E9', 'E10', 'E11', 'E12'];
const storeKey = sid => {
  const k = Object.keys(INGEST_STORES).find(x => INGEST_STORES[x][1].endsWith('#' + sid.toLowerCase()));
  if (!k) { console.error(`data store ${sid} has no entry in INGEST_STORES`); process.exit(1); }
  return k;
};
const entityKey = eid => FUND_PROVIDERS.includes(eid) ? 'fund' : eid.toLowerCase();
for (const job of INGEST_JOBS) {
  job.reads = storesOf(job.id).map(storeKey);
  job.writes = storesOf(job.id, 'writes').map(storeKey);
  job.entities = [...new Set(entitiesOf(job.id).map(entityKey))];
}
// The flow an external entity sends a job.
const entityData = (job, key) => under(job.id).flatMap(([, p]) => Object.entries(p.from || {})).find(([e]) => entityKey(e) === key)[1][0];
const ingestPageName = job => 'DFD_LEVEL3_INGEST_' + job.slug + '.html';
const ingestSharedKey = job => 'ingest-' + job.slug.toLowerCase();
const ingestJob = id => INGEST_JOBS.find(j => j.id === id);
const ingestStore = (k, x, y, w) => storeShape(x, y, w, INGEST_STORES[k][1], INGEST_STORES[k][0]);
const termLink = t => `<a href="${DD}${TERMS[t]}">${esc(t)}</a>`;
const storeRef = k => `<a href="${INGEST_STORES[k][1]}">${esc(INGEST_STORES[k][0] + idSuffix(INGEST_STORES[k][1]))}</a>`;
const entityText = e => [...e.name.slice(0, -1), e.name[e.name.length - 1] + idSuffix(e.href)].join(' ');
const andList = a => a.length < 3 ? a.join(' and ') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];

// The Level 3 page of a job that has no sub-processes: the one process, the external entities that
// feed it down the left, the data stores it only reads beneath them, the data stores it writes down
// the right (a store it also reads takes an arrow each way), and the shared modules it calls in a row
// above and a row below, each on a straight arrow to the process. The module rows keep clear of both
// store columns, so no arrow crosses a box or another arrow; assertIngestClear stops the build if one does.
const ING = { PR: 60, SW: 235, EW: 190, EH: 52, ROW: 96, LGAP: 210, RGAP: 150, PAD: 30, MR: 46, PITCH: 114, PAIR: 8 };
function ingestLayout(job) {
  const { PR, SW, EW, EH, ROW, LGAP, RGAP, PAD, MR, PITCH } = ING;
  const left = [...job.entities.map(key => ({ kind: 'entity', key })),
    ...job.reads.filter(k => !job.writes.includes(k)).map(key => ({ kind: 'store', key }))];
  const right = job.writes.map(key => ({ key, also: job.reads.includes(key) }));
  const mods = job.modules || [];
  const nTop = Math.ceil(mods.length / 2), nBot = mods.length - nTop;
  const dxMax = Math.max(0, (Math.max(nTop, nBot) - 1) / 2 * PITCH);
  const D = mods.length ? (job.moduleD ?? Math.max(175, Math.ceil(dxMax * 0.8 / 5) * 5)) : 0;
  const leftHalf = ((left.length - 1) * ROW + EH) / 2, rightHalf = ((right.length - 1) * ROW + 40) / 2;
  const up = Math.max(PR, leftHalf, rightHalf, nTop ? D + MR : 0), down = Math.max(PR, leftHalf, rightHalf, nBot ? D + MR : 0);
  const cy = PAD + up, LR = PAD + SW;
  const cx = Math.max(LR + LGAP + PR, PAD + dxMax + MR);
  const RX = cx + PR + RGAP;
  left.forEach((it, i) => { it.y = cy + (i - (left.length - 1) / 2) * ROW; });
  right.forEach((it, i) => { it.y = cy + (i - (right.length - 1) / 2) * ROW; });
  const at = {};
  mods.slice(0, nTop).forEach((id, k) => { at[id] = [cx + (k - (nTop - 1) / 2) * PITCH, cy - D]; });
  mods.slice(nTop).forEach((id, k) => { at[id] = [cx + (k - (nBot - 1) / 2) * PITCH, cy + D]; });
  return { cx, cy, LR, RX, left, right, at, W: RX + SW + PAD, H: cy + down + PAD };
}
for (const job of INGEST_JOBS) {
  if (!job.modules) continue;
  SHARED[ingestSharedKey(job)] = { r: ING.MR, at: ingestLayout(job).at, calls: { [job.id]: job.modules },
    bows: Object.fromEntries(job.modules.map(m => [m + '>' + job.id, [0]])) };
}

// Fails the build when an arrow of an ingestion Level 3 page passes through a box or a circle it is
// not attached to, crosses another arrow, or runs under a flow label.
function assertIngestClear(job, segs, shapes, labels) {
  const fail = msg => { console.error(`${job.id} Level 3: ${msg}`); process.exit(1); };
  const hitsCircle = (s, c, pad) => {
    const dx = s.x2 - s.x1, dy = s.y2 - s.y1, L2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((c.x - s.x1) * dx + (c.y - s.y1) * dy) / L2));
    return Math.hypot(s.x1 + t * dx - c.x, s.y1 + t * dy - c.y) < c.r + pad;
  };
  const hitsRect = (s, r, pad) => {
    for (let i = 0; i <= 40; i++) {
      const x = s.x1 + (s.x2 - s.x1) * i / 40, y = s.y1 + (s.y2 - s.y1) * i / 40;
      if (x > r.x - pad && x < r.x + r.w + pad && y > r.y - pad && y < r.y + r.h + pad) return true;
    }
    return false;
  };
  const cross = (a, b) => {
    const d = (a.x2 - a.x1) * (b.y2 - b.y1) - (a.y2 - a.y1) * (b.x2 - b.x1);
    if (Math.abs(d) < 1e-9) return false;
    const t = ((b.x1 - a.x1) * (b.y2 - b.y1) - (b.y1 - a.y1) * (b.x2 - b.x1)) / d;
    const u = ((b.x1 - a.x1) * (a.y2 - a.y1) - (b.y1 - a.y1) * (a.x2 - a.x1)) / d;
    return t > 0.001 && t < 0.999 && u > 0.001 && u < 0.999;
  };
  segs.forEach(s => {
    shapes.forEach(sh => {
      if (sh.id === s.a || sh.id === s.b) return;
      if (sh.r ? hitsCircle(s, sh, 6) : hitsRect(s, sh, 6)) fail(`${s.id} passes through ${sh.id}`);
    });
    labels.forEach(l => { if (hitsRect(s, l, 2)) fail(`${s.id} runs under the label ${l.id}`); });
  });
  segs.forEach((a, i) => segs.slice(i + 1).forEach(b => { if (cross(a, b)) fail(`${a.id} crosses ${b.id}`); }));
  labels.forEach(l => shapes.forEach(sh => {
    const hit = sh.r ? (Math.hypot(Math.max(l.x, Math.min(sh.x, l.x + l.w)) - sh.x, Math.max(l.y, Math.min(sh.y, l.y + l.h)) - sh.y) < sh.r)
      : (l.x < sh.x + sh.w && l.x + l.w > sh.x && l.y < sh.y + sh.h && l.y + l.h > sh.y);
    if (hit) fail(`the label ${l.id} overlaps ${sh.id}`);
  }));
}

// Draws every flow in a model whose processes name their outputs as { target: [labels] }.
function internalFlows(procs, px, py, PR, OBS, LBL) {
  const out = [];
  procs.forEach(p => Object.entries(p.out).forEach(([t, labels]) => {
    const [x1, y1] = fromCircle(px[p.id], py[p.id], PR, px[t], py[t]);
    const [x2, y2] = toCircle(x1, y1, px[t], py[t], PR);
    const others = OBS.filter(o => !(o.x === px[p.id] && o.y === py[p.id]) && !(o.x === px[t] && o.y === py[t]));
    out.push(flowSet(x1, y1, x2, y2, labels, { obstacles: others, placed: LBL, labelAvoid: OBS }));
  }));
  return out.join(NL);
}
// Sort each column by the mean position of what it connects to, so the flows
// between two columns cross as little as the model allows.
function barycentre(stores, apps) {
  const mean = v => v.reduce((a, b) => a + b, 0) / (v.length || 1);
  let sIdx = Object.fromEntries(stores.map((s, i) => [s.id, i]));
  for (let pass = 0; pass < 8; pass++) {
    const linked = apps.filter(a => a.reads.length), bare = apps.filter(a => !a.reads.length);
    linked.sort((a, b) => mean(a.reads.map(r => sIdx[r])) - mean(b.reads.map(r => sIdx[r])));
    apps.length = 0; apps.push(...linked, ...bare);
    const aIdx = Object.fromEntries(apps.map((a, i) => [a.key, i]));
    const pos = id => { const r = apps.filter(a => a.reads.includes(id)); return mean((r.length ? r : apps).map(a => aIdx[a.key])); };
    stores.sort((x, y) => pos(x.id) - pos(y.id));
    sIdx = Object.fromEntries(stores.map((s, i) => [s.id, i]));
  }
}

// ── page shell ──────────────────────────────────────────────────────────────
const mapHtml = fs.readFileSync(path.join(ROOT, 'knowledge/DFD_LEVEL0.html'), 'utf8');
const sharedStyle = mapHtml.slice(mapHtml.indexOf('<style>'), mapHtml.indexOf('</style>') + 8);

function page({ title, h1, up, upLabel, spec, specLabel, svg, notes, maxWidth }) {
  return ['<!DOCTYPE html>', '<html lang="en">', '<head>', '<meta charset="UTF-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${title}</title>`, sharedStyle, '<style>',
    '  .cat-band { fill-opacity: 0.13; stroke-opacity: 0.55; stroke-width: 1.5; }',
    '  .cat-label { font-size: 12px; font-weight: 600; letter-spacing: 0.08em; text-transform: uppercase; opacity: 0.85; }',
    '  .store line { stroke: #4a8a4a; stroke-width: 2; }',
    '  .store:hover line { stroke: #7ada7a; }',
    '  .store .s-name { fill: #a8e6a8; font-size: 13px; }',
    '  a.store { cursor: pointer; text-decoration: none; }',
    '  .process .p-name { font-size: 12.5px; }',
    '  .process .p-app { fill: #c8d0ea; font-size: 12px; font-style: italic; text-anchor: middle; }',
    '  .flow-label { font-size: 12px; }',
    '  .flow-label a { cursor: pointer; }',
    '  tspan.lk { fill: #a8b2e0; text-decoration: underline; text-decoration-style: dotted; }',
    '  .flow-label a:hover tspan.lk { fill: #ffffff; }',
    '  .nav-header .spec-link { margin-left: auto; }',
    `  .diagram { max-width: ${maxWidth}px; }`, '</style>', '</head>', '<body>', '',
    '<div class="nav-header">', '  <a href="../" class="portal-link">&#8592; Portal</a>',
    `  <a href="${up}">&#8593; ${upLabel}</a>`,
    ...(spec ? [`  <a href="${spec}" class="spec-link">&#9776; ${specLabel}</a>`] : []),
    '</div>', '',
    `<h1>${h1}</h1>`, '', '<div class="diagram">', svg, '</div>', '',
    '<p class="notes">', notes, '</p>', '', '</body>', '</html>', ''].join(NL);
}

// ── Level 1 ─────────────────────────────────────────────────────────────────
function level1() {
  const stores = [
    { id: 'fedinv', name: 'YieldsFromFedInvestPrices', href: DS('s1') },
    { id: 'fedhist', name: 'FedInvestPriceYieldHistory', href: DS('s26') },
    { id: 'tipsref', name: 'TIPS reference data', href: DS('s2') },
    { id: 'refcpi', name: 'Ref CPI', href: DS('s3') },
    { id: 'auctions', name: 'Auction results', href: DS('s5') },
    { id: 'yhist', name: 'Yield history', href: DS('s6') },
    { id: 'quotes', name: 'Market quotes', href: DS('s7') },
    { id: 'cpihist', name: 'CPI', href: DS('s8') },
    { id: 'tent', name: 'Tentative auction schedule', href: DS('s9') },
    { id: 'funds', name: 'Fund holdings', href: DS('s11') },
    { id: 'gsw', name: 'GSW curve parameters', href: DS('s12') },
    { id: 'cmt', name: 'CMT rates', href: DS('s24') },
    { id: 'rcmt', name: 'R-CMT rates', href: DS('s25') },
    { id: 'hol', name: 'Bond holidays', href: DS('s16') },
    { id: 'ia', name: 'Intraday archive', href: DS('s18') },
    { id: 'cpisched', name: 'CPI release schedule', href: DS('s19') },
    { id: 'spot', name: 'Yield curves', href: DS('s13') },
    { id: 'bei', name: 'Breakeven inflation', href: DS('s14') },
    { id: 'spread', name: 'Bid and ask spreads', href: DS('s15') },
  ];
  // Each app is named as the portal names it.
  const apps = [
    { key: 'lm', cat: 'workflow', name: ['Ladder', 'Manager'], spec: 'DFD_LEVEL2_TIPSLADDERMANAGER.html' },
    { key: 'tr', cat: 'reference', name: ['TIPS', 'Reference'], spec: 'DFD_LEVEL2_TIPSREFERENCE.html' },
    { key: 'pr', cat: 'educational', name: ['Portal', 'Primer'], spec: 'DFD_LEVEL2_PRIMER.html' },
    { key: 'ce', cat: 'reference', name: ['CPI', 'Explorer'], spec: 'DFD_LEVEL2_CPIEXPLORER.html' },
    { key: 'ym', cat: 'workflow', name: ['Yields', 'Monitor'], spec: 'DFD_LEVEL2_YIELDSMONITOR.html' },
    { key: 'yc', cat: 'workflow', name: ['Yield', 'Curves'], spec: 'DFD_LEVEL2_YIELDCURVES.html' },
    { key: 'sa', cat: 'educational', name: ['Seasonal', 'Adjustments'], spec: 'DFD_LEVEL2_SEASONALADJUSTMENTS.html' },
    { key: 'fh', cat: 'reference', name: ['Fund', 'Holdings'], spec: 'DFD_LEVEL2_FUNDHOLDINGS.html' },
    { key: 'ta', cat: 'reference', name: ['Treasury', 'Auctions'], spec: 'DFD_LEVEL2_TREASURYAUCTIONS.html' },
    { key: 'tx', cat: 'reference', name: ['Taxation of', 'Treasuries'], spec: 'DFD_LEVEL2_TAXATIONOFTREASURIES.html' },
    // Developed and maintained independently: it reads none of the data stores and none of the external entities.
    { key: 'at', cat: 'external', name: ['After-Tax TIPS', 'Ladder', 'Calculator'], spec: 'https://mweinb.github.io/after-tax-tips/' },
  ];
  // Files held in the repository, not in R2: no job writes them, and three apps read them.
  const repoStores = [
    { name: 'Taxation documents', href: DS('s20') },
    { name: 'Deck content', href: DS('s21') },
    { name: 'Yield curves snapshot', href: DS('s22') },
    { name: 'Ref CPI NSA and SA snapshot', href: DS('s23') },
  ];
  const repoReaders = ['tx', 'pr', 'sa'];
  // Each app is process 2 upward, in the order of the portal index.
  const PORTAL_ORDER = ['ym', 'yc', 'lm', 'ta', 'tr', 'ce', 'tx', 'fh', 'pr', 'sa', 'at'];
  apps.forEach(a => {
    // The external app (at) has no process of its own in the connections file.
    const reads = a.key === 'at' ? [] : storesOf(String(PORTAL_ORDER.indexOf(a.key) + 2));
    a.reads = stores.filter(s => reads.some(sid => s.href.endsWith('#' + sid.toLowerCase()))).map(s => s.id);
  });
  barycentre(stores, apps);
  // The column reproduces the portal index: the same four sections in the same
  // order, and the same apps in the same order inside each. Barycentre still
  // runs, because the store order it produces is what keeps the flows readable.
  const CATS = [
    { id: 'workflow',    label: 'Daily Workflow', fill: '#5a6e5a' },
    { id: 'reference',   label: 'Reference',      fill: '#2474a6' },
    { id: 'educational', label: 'Educational',    fill: '#6c4ab8' },
    { id: 'external',    label: 'External Resources', fill: '#c8920a' },
  ];
  for (const a of apps) {
    if (!PORTAL_ORDER.includes(a.key)) { console.error(`app ${a.key} is missing from PORTAL_ORDER`); process.exit(1); }
  }
  apps.sort((a, b) => PORTAL_ORDER.indexOf(a.key) - PORTAL_ORDER.indexOf(b.key));
  apps.forEach((a, i) => a.n = i + 2);

  // Level 1 answers which app reads what, not which file. The stores are drawn as
  // one shape that opens the full list, and the flows out of it are a trunk that
  // fans to each app. Level 2 is where the individual stores appear.
  const SX = 430, SW = 230, SH = 96, AX = 900, AR = 60, UX = 1110, UW = 145;
  const breaks = apps.map((a, j) => apps.slice(0, j + 1).filter((b, k) => k > 0 && b.cat !== apps[k - 1].cat).length);
  const ay = j => 190 + j * 150 + breaks[j] * 44;
  const BOTTOM = ay(apps.length - 1) + AR + 80;   // the row beneath the apps
  const H = BOTTOM + 50, W = 1285;
  const mid = Math.round((ay(0) + ay(apps.length - 1)) / 2);
  const acq = { cx: 200, cy: mid, r: 78 };
  const store = { x: SX, y: mid, w: SW };
  const JX = SX + SW + 90;                       // where the trunk fans out
  const OBS = [{ x: acq.cx, y: acq.cy, r: acq.r }, ...apps.map((a, j) => ({ x: AX, y: ay(j), r: AR }))];
  const P = [`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Level 1: one acquisition process, the R2 data stores as one shape, the repository data stores as one shape, eleven app processes and the user.">`, marker()];

  for (const c of CATS) {
    const idx = apps.map((a, j) => a.cat === c.id ? j : -1).filter(j => j >= 0);
    if (!idx.length) continue;
    const top = ay(idx[0]) - AR - 36, bot = ay(idx[idx.length - 1]) + AR + 30;
    P.push(`  <rect class="cat-band" x="${AX - 100}" y="${top}" width="200" height="${bot - top}" rx="10" fill="${c.fill}" stroke="${c.fill}"/>`);
    P.push(`  <text class="cat-label" x="${AX}" y="${top + 20}" text-anchor="middle" fill="${c.fill}">${c.label}</text>`);
  }

  P.push(flow(8, acq.cy, acq.cx - acq.r - 3, acq.cy));
  P.push(labelAt(10, acq.cy - 12, 'source data'));

  // Process 1 writes every store, and reads one of them back.
  P.push(flow(acq.cx + acq.r + 3, acq.cy - 10, SX - 5, mid - 10));
  P.push(flow(SX - 5, mid + 10, acq.cx + acq.r + 3, acq.cy + 10));
  P.push(labelAt((acq.cx + acq.r + SX) / 2, mid - 22, 'reference data', 'middle'));

  // One trunk out of the store, fanning to each app.
  P.push(`  <path class="flow" d="M ${SX + SW + 5} ${mid} L ${JX} ${mid}"/>`);
  apps.forEach((a, j) => {
    if (!a.reads.length) return;
    const ty = ay(j), [x2, y2] = toCircle(JX, mid, AX, ty, AR);
    P.push(flow(JX, mid, x2, y2, { obstacles: OBS }));
  });
  P.push(labelAt((SX + SW + JX) / 2, mid - 12, 'reference data', 'middle'));

  // Yields Monitor is the one app that also reads two external entities directly, live,
  // rather than only a store process 1 has written — no acquisition job stores either feed.
  const ymJ = apps.findIndex(a => a.key === 'ym'), ymY = ay(ymJ);
  const ymL = toCircle(AX - 70, 15, AX, ymY, AR), ymR = toCircle(AX + 70, 15, AX, ymY, AR);
  P.push(flow(AX - 70, 15, ymL[0], ymL[1], { obstacles: OBS }));
  P.push(labelAt(AX - 70, 40, 'market yields', 'middle'));
  P.push(flow(AX + 70, 15, ymR[0], ymR[1], { obstacles: OBS }));
  P.push(labelAt(AX + 70, 64, 'live quotes', 'middle'));

  // Treasury Auctions reads the upcoming auctions of FiscalData directly as well; no
  // acquisition job stores them.
  const taJ = apps.findIndex(a => a.key === 'ta'), taY = ay(taJ);
  const taX0 = AX + 140, taY0 = taY - 80, taE = toCircle(taX0, taY0, AX, taY, AR);
  P.push(flow(taX0, taY0, taE[0], taE[1], { obstacles: OBS }));
  P.push(labelAt(taX0, taY0 - 8, 'upcoming auctions', 'middle'));

  apps.forEach((a, j) => {
    const y = ay(j);
    P.push(flow(AX + AR + 3, y - 9, UX - 5, y - 9));
    P.push(flow(UX - 5, y + 9, AX + AR + 3, y + 9));
  });
  P.push(labelAt((AX + AR + UX) / 2, ay(0) - 34, 'app outputs', 'middle'));
  P.push(labelAt((AX + AR + UX) / 2, ay(0) + 44, 'app inputs', 'middle'));

  // Four stores can also be downloaded into a spreadsheet, so a flow leaves the store shape for the user.
  const DLX = SX + 30;
  P.push(`  <path class="flow" d="M ${DLX} ${mid + SH / 2 + 5} L ${DLX} ${BOTTOM} L ${UX - 5} ${BOTTOM}" marker-end="url(#a1)"/>`);
  P.push(labelAt(DLX + 12, BOTTOM - 9, 'downloaded data sets'));

  P.push(`  <g class="entity"><rect x="${UX}" y="70" width="${UW}" height="${BOTTOM + 20 - 70}" rx="3"/><text class="e-name" x="${UX + UW / 2}" y="${(70 + BOTTOM + 20) / 2}">User</text></g>`);
  P.push(procShape(acq.cx, acq.cy, acq.r, 'DFD_LEVEL2_INGESTION.html', '1', ['Acquire and', 'derive', 'reference data']));

  // The store shape carries the count rather than the names; the names are one
  // click away, and every one of them is drawn at Level 2.
  P.push(`  <a class="store" href="${DS()}">`);
  P.push(`    <rect x="${store.x}" y="${store.y - SH / 2}" width="${store.w}" height="${SH}" fill="transparent" stroke="none"/>`);
  P.push(`    <line x1="${store.x}" y1="${store.y - SH / 2}" x2="${store.x + store.w}" y2="${store.y - SH / 2}"/>`);
  P.push(`    <line x1="${store.x}" y1="${store.y + SH / 2}" x2="${store.x + store.w}" y2="${store.y + SH / 2}"/>`);
  P.push(`    <text class="s-name" x="${store.x + store.w / 2}" y="${store.y - 8}">R2 data stores</text>`);
  P.push(`    <text class="s-name" x="${store.x + store.w / 2}" y="${store.y + 16}" style="opacity:0.7">${stores.length} files</text>`);
  P.push('  </a>');

  // The repository shape: beside the R2 shape's downloaded-data line, level with the last app that reads it.
  const RX = SX + 80, RW = SW - 80, ry = ay(apps.findIndex(a => a.key === 'pr'));
  P.push(`  <path class="flow" d="M ${RX + RW + 5} ${ry} L ${JX} ${ry}"/>`);
  apps.forEach((a, j) => {
    if (!repoReaders.includes(a.key)) return;
    const [x2, y2] = toCircle(JX, ry, AX, ay(j), AR);
    P.push(flow(JX, ry, x2, y2, { obstacles: OBS }));
  });
  P.push(`  <a class="store" href="${DS()}">`);
  P.push(`    <rect x="${RX}" y="${ry - SH / 2}" width="${RW}" height="${SH}" fill="transparent" stroke="none"/>`);
  P.push(`    <line x1="${RX}" y1="${ry - SH / 2}" x2="${RX + RW}" y2="${ry - SH / 2}"/>`);
  P.push(`    <line x1="${RX}" y1="${ry + SH / 2}" x2="${RX + RW}" y2="${ry + SH / 2}"/>`);
  P.push(`    <text class="s-name" x="${RX + RW / 2}" y="${ry - 8}">Repository data stores</text>`);
  P.push(`    <text class="s-name" x="${RX + RW / 2}" y="${ry + 16}" style="opacity:0.7">${repoStores.length} files</text>`);
  P.push('  </a>');

  apps.forEach((a, j) => P.push(procShape(AX, ay(j), AR, a.spec, String(a.n), a.name)));
  P.push('</svg>');

  return page({
    title: 'Treasury Investors Portal — Level 1', h1: 'Level 1', maxWidth: W,
    up: 'DFD_LEVEL0.html', upLabel: 'Context Diagram', svg: P.join(NL),
    notes: ['  Process 1 writes every R2 store drawn here. No app writes one: the apps read, and the scheduled jobs inside process 1 do all the writing.',
      '  Process 1 explodes at Level 2 into those jobs, one per store it writes.',
      '  The stores are drawn as one shape. Level 1 answers which app reads what rather than which file, and the shape opens the full list.',
      '  The user can also download four of those files into a spreadsheet: YieldCurves.csv, BreakevenInflation.csv, BidAskSpreads.csv and FedInvestPriceYieldHistory.json.',
      '  External entities are not redrawn at this level. Their flows are drawn against each entity on the <a href="DFD_LEVEL0.html">context diagram</a> and enter here as one flow.',
      '  The repository data stores are drawn as one shape as well: Taxation documents (S20), Deck content (S21), Yield curves snapshot (S22) and Ref CPI NSA and SA snapshot (S23). No process writes them. Taxation of Treasuries, Portal Primer and Seasonal Adjustments read them, and Seasonal Adjustments reads nothing else.',
      '  After-Tax TIPS Ladder Calculator is developed and maintained independently. It reads no store and no external entity, so only its flows with the user are drawn, and its bubble opens the app.',
      '  The app column reproduces the portal index: the same four sections in the same order, and the same apps in the same order inside each.',
      '  Every app has the same pair of flows with the user, labelled once at the top. The user is drawn once, as a tall shape, so no flow to it crosses another.'].join(NL)
  });
}

// ── Level 3: 1.3 Calculate yield curve data sets ────────────────────────────
function level3IngestYieldCurveData() {
  const stores = [
    { id: 'fedinv', name: 'YieldsFromFedInvestPrices', href: DS('s1') },
    { id: 'quotes', name: 'Market quotes', href: DS('s7') },
    { id: 'refcpi', name: 'Ref CPI', href: DS('s3') },
    { id: 'hol', name: 'Bond holidays', href: DS('s16') },
  ];
  const outStores = [
    { id: 'yc', name: 'Yield curves', href: DS('s13') },
    { id: 'bei', name: 'Breakeven inflation', href: DS('s14') },
    { id: 'spread', name: 'Bid and ask spreads', href: DS('s15') },
  ];
  const procs = [
    { id: '1.3.1', name: ['Parse sources', 'and calculate', 'yields'], href: 'DFD_LEVEL4_INGEST_YIELDCURVEDATA_PARSE.html',
      out: { '1.3.2': ['TIPS yields', 'SA factors'], '1.3.4': ['Treasury yields'], '1.3.5': ['Treasury yields'],
             '1.3.6': ['TIPS yields', 'Treasury yields'], '1.3.7': ['Treasury yields', 'download date'] } },
    { id: '1.3.2', name: ['Adjust for', 'seasonality'], href: V(KC + '1.3.2_Adjust_For_Seasonality.md'),
      out: { '1.3.3': ['SA yields'], '1.3.4': ['SA yields'] } },
    { id: '1.3.3', name: ['Adjust for', 'other effects'], href: V(KC + '1.3.3_Adjust_For_Other_Effects.md'),
      out: { '1.3.5': ['SAO yields'], '1.3.7': ['SAO yields'] } },
    { id: '1.3.4', name: ['Fit spot', 'yield curves'], href: V(KC + '1.3.4_Fit_Spot_Yield_Curves.md'),
      out: { '1.3.5': ['spot yield curves'], '1.3.7': ['spot yield curves'] } },
    { id: '1.3.5', name: ['Calculate', 'breakeven', 'inflation'], href: V(KC + '1.3.5_Calculate_Breakeven_Inflation.md'), out: { '1.3.7': ['breakeven inflation'] } },
    { id: '1.3.6', name: ['Calculate', 'bid and ask', 'spreads'], href: V(KC + '1.3.6_Calculate_Bid_And_Ask_Spreads.md'), out: { '1.3.7': ['bid and ask spreads'] } },
    { id: '1.3.7', name: ['Write yield', 'curve data sets'], href: V(KC + '1.3.7_Write_Yield_Curve_Data_Sets.md'), out: {} },
  ];
  const SX = 40, SW = 215, PR = 58, TX = 1170, TW = 215;
  const sy = i => 290 + i * 118;
  const ty = i => 400 + i * 120;
  const px = { '1.3.1': 410, '1.3.2': 630, '1.3.3': 850, '1.3.4': 630, '1.3.5': 850, '1.3.6': 850, '1.3.7': 1010 };
  const py = { '1.3.1': 520, '1.3.2': 190, '1.3.3': 190, '1.3.4': 430, '1.3.5': 640, '1.3.6': 880, '1.3.7': 520 };
  const H = 1000, W = 1460;
  const SM = sharedModules('ingest-yieldcurvedata');
  const OBS = [...procs.map(q => ({ x: px[q.id], y: py[q.id], r: PR })), ...SM.obstacles];
  const LBL = [];
  const [vx, vy, vw, vh] = SM.viewBox(W, H);
  const P = [`<svg viewBox="${vx} ${vy} ${vw} ${vh}" role="img" aria-label="Level 3 for 1.3 Calculate yield curve data sets: seven processes reading four data stores, the last writing three data stores. Amber circles are the shared modules its processes call.">`, marker()];
  const sIdx = Object.fromEntries(stores.map((s, i) => [s.id, i]));
  procs.forEach(p => readsOf(p.id, stores).concat(p.also || []).forEach(id => {
    const y = sy(sIdx[id]), [x2, y2] = toCircle(SX + SW + 5, y, px[p.id], py[p.id], PR);
    P.push(flow(SX + SW + 5, y, x2, y2, { obstacles: OBS }));
  }));
  P.push(internalFlows(procs, px, py, PR, OBS, LBL));
  outStores.forEach((s, i) => {
    const [x1, y1] = fromCircle(px['1.3.7'], py['1.3.7'], PR, TX - 5, ty(i));
    P.push(flow(x1, y1, TX - 5, ty(i), { obstacles: OBS.filter(o => o.x !== px['1.3.7']) }));
  });
  SM.flows(P, px, py, PR, OBS);
  stores.forEach((s, i) => P.push(storeShape(SX, sy(i), SW, s.href, s.name)));
  outStores.forEach((s, i) => P.push(storeShape(TX, ty(i), TW, s.href, s.name)));
  procs.forEach(p => P.push(procShape(px[p.id], py[p.id], PR, p.href, p.id, p.name)));
  SM.shapes(P);
  P.push('</svg>');

  return page({
    spec: V('knowledge/1.3_Calculate_Yield_Curve_Data_Sets.md'), specLabel: '1.3 Calculate yield curve data sets',
    title: '1.3 Calculate yield curve data sets — Level 3', h1: 'Level 3 &mdash; 1.3 Calculate yield curve data sets', maxWidth: vw,
    up: 'DFD_LEVEL2_INGESTION.html', upLabel: 'Level 2 — 1 Acquire and derive reference data',
    svg: P.join(NL),
    notes: ['  <b>Only 1.3.7 writes a data store.</b> Every other flow ends at 1.3.7 and is gone when the run ends.',
      '  1.3.1 is the only process that reads a store; the others take their input from each other. It explodes at <a href="DFD_LEVEL4_INGEST_YIELDCURVEDATA_PARSE.html">Level 4</a>.',
      '  Each flow is named by the one structure it holds, defined in <a href="viewer.html#/md/knowledge/DATA_DICTIONARY.md#6.0-data-flows">Data Dictionary &sect;6.0</a>. Two structures passing between the same two processes are drawn as two flows.',
      SHARED_NOTE].join(NL)
  });
}

// ── Level 4: 1.3.1 Parse sources and calculate yields ───────────────────────
function level4IngestYieldCurveDataParse() {
  const stores = [
    { id: 'fedinv', name: 'YieldsFromFedInvestPrices', href: DS('s1') },
    { id: 'quotes', name: 'Market quotes', href: DS('s7') },
    { id: 'refcpi', name: 'Ref CPI', href: DS('s3') },
    { id: 'hol', name: 'Bond holidays', href: DS('s16') },
  ];
  const S = a => V(F31 + '#' + a);
  const procs = [
    { id: '1.3.1.1', name: ['Parse FedInvest', 'prices'], href: S('parse-fedinvest-prices'), out: { '1.3.1.6': ['TIPS prices', 'settlement date'], '1.3.1.7': ['Treasury prices', 'settlement date'] } },
    { id: '1.3.1.2', name: ['Parse market', 'quotes'], href: S('parse-market-quotes'), out: { '1.3.1.5': ['download date'], '1.3.1.6': ['TIPS quotes'], '1.3.1.7': ['Treasury quotes'] } },
    { id: '1.3.1.3', name: ['Parse Ref CPI', 'and SA factors'], href: S('parse-ref-cpi-and-sa-factors'), out: {} },
    { id: '1.3.1.4', name: ['Parse bond', 'holidays'], href: S('parse-bond-holidays'), out: { '1.3.1.5': ['bond holidays'] } },
    { id: '1.3.1.5', name: ['Determine', 'settlement date'], href: S('determine-settlement-date'), out: { '1.3.1.6': ['settlement date'], '1.3.1.7': ['settlement date'] } },
    { id: '1.3.1.6', name: ['Calculate', 'TIPS yields'], href: S('calculate-tips-yields'), out: {} },
    { id: '1.3.1.7', name: ['Calculate', 'Treasury yields'], href: S('calculate-treasury-yields'), out: {} },
  ];
  const SX = 40, SW = 205, PR = 56, W = 1340, H = 900;
  const sy = i => 150 + i * 150;
  const px = { '1.3.1.1': 400, '1.3.1.2': 400, '1.3.1.3': 400, '1.3.1.4': 400, '1.3.1.5': 640, '1.3.1.6': 880, '1.3.1.7': 880 };
  const py = { '1.3.1.1': 150, '1.3.1.2': 300, '1.3.1.3': 450, '1.3.1.4': 600, '1.3.1.5': 680, '1.3.1.6': 300, '1.3.1.7': 540 };
  const SM = sharedModules('ingest-yieldcurvedata-parse');
  const OBS = [...procs.map(q => ({ x: px[q.id], y: py[q.id], r: PR })), ...SM.obstacles];
  const LBL = [];
  const [vx, vy, vw, vh] = SM.viewBox(W, H);
  const P = [`<svg viewBox="${vx} ${vy} ${vw} ${vh}" role="img" aria-label="Level 4: 1.3.1, one process per source parsed and three that calculate from what the parses produce, plus the shared modules its processes call.">`, marker()];
  const sIdx = Object.fromEntries(stores.map((s, i) => [s.id, i]));
  procs.forEach(p => readsOf(p.id, stores).concat(p.also || []).forEach(id => {
    const y = sy(sIdx[id]), [x2, y2] = toCircle(SX + SW + 5, y, px[p.id], py[p.id], PR);
    P.push(flow(SX + SW + 5, y, x2, y2, { obstacles: OBS }));
  }));
  P.push(internalFlows(procs, px, py, PR, OBS, LBL));
  // The outputs of 1.3.1 at Level 3, each leaving the process that produces it.
  [['1.3.1.2', 110, 'download date  →  1.3.7'], ['1.3.1.6', 300, 'TIPS yields  →  1.3.2 and 1.3.6'], ['1.3.1.3', 420, 'SA factors  →  1.3.2'],
   ['1.3.1.7', 540, 'Treasury yields  →  1.3.4 to 1.3.7']].forEach(([id, y, lab]) => {
    const [x1, y1] = fromCircle(px[id], py[id], PR, W - 12, y);
    const others = OBS.filter(o => !(o.x === px[id] && o.y === py[id]));
    P.push(flow(x1, y1, W - 12, y, { obstacles: others }));
    P.push(labelAt(W - 16, y - 8, lab, 'end'));
  });
  SM.flows(P, px, py, PR, OBS);
  stores.forEach((s, i) => P.push(storeShape(SX, sy(i), SW, s.href, s.name)));
  procs.forEach(p => P.push(procShape(px[p.id], py[p.id], PR, p.href, p.id, p.name)));
  SM.shapes(P);
  P.push('</svg>');

  return page({
    spec: V(F31), specLabel: '1.3.1 Parse sources and calculate yields',
    title: '1.3.1 Parse sources and calculate yields — Level 4', h1: 'Level 4 &mdash; 1.3.1 Parse sources and calculate yields', maxWidth: vw,
    up: 'DFD_LEVEL3_INGEST_YIELDCURVEDATA.html', upLabel: 'Level 3 — 1.3 Calculate yield curve data sets', svg: P.join(NL),
    notes: ['  One process per source parsed, then 1.3.1.5, 1.3.1.6 and 1.3.1.7, which calculate from what the parses produce. The four flows leaving on the right are the outputs of 1.3.1 at Level 3.',
      '  Every process here drills to its section of <a href="viewer.html#/md/' + F31 + '">1.3.1 Parse sources and calculate yields</a>.',
      '  1.3.1.3 produces nothing another process here uses: its output leaves 1.3.1 directly, for 1.3.2.',
      SHARED_NOTE].join(NL)
  });
}

// ── Level 2: Yield Curves ───────────────────────────────────────────────────
function level2YieldCurves() {
  const stores = [
    { id: 'yc', name: 'Yield curves', href: DS('s13') },
    { id: 'bei', name: 'Breakeven inflation', href: DS('s14') },
    { id: 'spread', name: 'Bid and ask spreads', href: DS('s15') },
    { id: 'cmt', name: 'CMT rates', href: DS('s24') },
    { id: 'rcmt', name: 'R-CMT rates', href: DS('s25') },
    { id: 'hol', name: 'Bond holidays', href: DS('s16') },
    { id: 'gsw', name: 'GSW curve parameters', href: DS('s12') },
  ];
  const procs = [
    { id: '3.1', name: ['Read yield curve', 'data sets'], href: V('YieldCurves/knowledge/3.1_Read_Yield_Curve_Data_Sets.md'),
      out: { '3.2': ['Treasury yields', 'SAO yields', 'spot yield curves', 'CMT', 'R-CMT', 'breakeven inflation', 'bid and ask spreads', 'download date'] } },
    { id: '3.2', name: ['Render charts', 'and tables'], href: 'DFD_LEVEL3_YC_RENDER.html', out: {} },
  ];
  const SX = 40, SW = 215, PR = 58, UX = 1110, UW = 145;
  const sy = i => 140 + i * 80;
  const px = { '3.1': 410, '3.2': 840 };
  const py = { '3.1': 328, '3.2': 328 };
  const H = 660, W = 1290;
  const SM = sharedModules('yc');
  const OBS = [...procs.map(q => ({ x: px[q.id], y: py[q.id], r: PR })), ...SM.obstacles];
  const LBL = [];
  const [vx, vy, vw, vh] = SM.viewBox(W, H);
  const P = [`<svg viewBox="${vx} ${vy} ${vw} ${vh}" role="img" aria-label="Level 2 for Yield Curves: two processes reading seven data stores. No process writes a data store.">`, marker()];
  const sIdx = Object.fromEntries(stores.map((s, i) => [s.id, i]));
  procs.forEach(p => readsOf(p.id, stores).concat(p.also || []).forEach(id => {
    const y = sy(sIdx[id]), [x2, y2] = toCircle(SX + SW + 5, y, px[p.id], py[p.id], PR);
    P.push(flow(SX + SW + 5, y, x2, y2, { obstacles: OBS }));
  }));
  P.push(internalFlows(procs, px, py, PR, OBS, LBL));
  P.push(flow(px['3.2'] + PR + 3, py['3.2'] - 9, UX - 5, py['3.2'] - 9));
  P.push(flow(UX - 5, py['3.2'] + 9, px['3.2'] + PR + 3, py['3.2'] + 9));
  P.push(labelAt((px['3.2'] + PR + UX) / 2, py['3.2'] - 26, 'charts and tables', 'middle'));
  P.push(labelAt((px['3.2'] + PR + UX) / 2, py['3.2'] + 42, 'view selections', 'middle'));
  P.push(`  <g class="entity"><rect x="${UX}" y="${py['3.2'] - 130}" width="${UW}" height="260" rx="3"/><text class="e-name" x="${UX + UW / 2}" y="${py['3.2'] + 5}">User</text></g>`);
  SM.flows(P, px, py, PR, OBS);
  stores.forEach((s, i) => P.push(storeShape(SX, sy(i), SW, s.href, s.name)));
  procs.forEach(p => P.push(procShape(px[p.id], py[p.id], PR, p.href, p.id, p.name)));
  SM.shapes(P);
  P.push('</svg>');

  return page({
    title: 'Yield Curves — Level 2', h1: 'Level 2 &mdash; Yield Curves', maxWidth: vw,
    up: 'DFD_LEVEL1.html', upLabel: 'Level 1',
    svg: P.join(NL),
    notes: ['  <b>No process here writes a data store.</b> Every flow ends at 3.2 and is gone when the page closes.',
      '  The first three stores are written by <a href="DFD_LEVEL3_INGEST_YIELDCURVEDATA.html">Level 3 of 1.3 Calculate yield curve data sets</a>, a scheduled job; the app calculates none of their values. The CMT rates and R-CMT rates are written by <a href="DFD_LEVEL3_INGEST_CMTRATES.html">Level 3 of 1.18 Fetch CMT rates</a>; 3.1 calculates the breakeven inflation of the CMT from them.',
      '  Each flow is named by the one structure it holds, defined in <a href="viewer.html#/md/knowledge/DATA_DICTIONARY.md#6.0-data-flows">Data Dictionary &sect;6.0</a>. Two structures passing between the same two processes are drawn as two flows.',
      '  3.1 reads the GSW curve parameters only when the analysis view is opened with ?gsw, for a reference curve.',
      SHARED_NOTE].join(NL)
  });
}


// ── Level 2: Yields Monitor ─────────────────────────────────────────────────
const KYM = 'YieldsMonitor/knowledge/';
function level2YieldsMonitor() {
  const stores = [
    { id: 'yhist', name: 'Yield history', href: DS('s6') },
    { id: 'ia', name: 'Intraday archive', href: DS('s18') },
    { id: 'cnbc', entity: true, name: ['CNBC'], href: DD + 'e5' },
    { id: 'hol', name: 'Bond holidays', href: DS('s16') },
    { id: 'tipsref', name: 'TIPS reference data', href: DS('s2') },
    { id: 'refcpi', name: 'Ref CPI', href: DS('s3') },
    { id: 'cmt', name: 'CMT rates', href: DS('s24') },
    { id: 'rcmt', name: 'R-CMT rates', href: DS('s25') },
  ];
  const procs = [
    { id: '2.1', name: ['Assemble', 'range data'], href: 'DFD_LEVEL3_YM_ASSEMBLE.html',
      out: { '2.3': ['yield series'], '2.4': ['yield series'], '2.5': ['yield series'], '2.6': ['yield series'], '2.7': ['yield series'] } },
    { id: '2.2', name: ['Read live', 'quotes'], href: V(KYM + '2.2_Read_Live_Quotes.md'),
      out: { '2.3': ['live quotes'], '2.4': ['live quotes'], '2.5': ['live quotes'] } },
    { id: '2.3', name: ['Calculate', 'day change'], href: V(KYM + '2.3_Calculate_Day_Change.md'),
      out: { '2.5': ['day change'] } },
    { id: '2.4', name: ['Adjust for', 'seasonality'], href: V(KYM + '2.4_Adjust_For_Seasonality.md'),
      out: { '2.5': ['SA yield series'], '2.6': ['SA yield series'], '2.7': ['SA yield series'] } },
    { id: '2.5', name: ['Render time', 'series'], href: V(KYM + '2.5_Render_Time_Series.md'), out: {} },
    { id: '2.6', name: ['Render yield', 'curve', 'snapshots'], href: V(KYM + '2.6_Render_Yield_Curve_Snapshots.md'), out: {} },
    { id: '2.7', name: ['Render', 'breakeven', 'inflation'], href: V(KYM + '2.7_Render_Breakeven_Inflation.md'), out: {} },
  ];
  const SX = 40, SW = 215, EH = 52, PR = 58, UX = 1190, UW = 145;
  const sy = i => 130 + i * 100;
  const px = { '2.1': 410, '2.2': 410, '2.3': 630, '2.4': 630, '2.5': 850, '2.6': 850, '2.7': 850 };
  const py = { '2.1': 320, '2.2': 590, '2.3': 190, '2.4': 750, '2.5': 190, '2.6': 470, '2.7': 750 };
  const H = 950, W = 1360;
  const SM = sharedModules('ym');
  const OBS = [...procs.map(q => ({ x: px[q.id], y: py[q.id], r: PR })), ...SM.obstacles];
  const LBL = [];
  const [vx, vy, vw, vh] = SM.viewBox(W, H);
  const P = [`<svg viewBox="${vx} ${vy} ${vw} ${vh}" role="img" aria-label="Level 2 for Yields Monitor: seven processes reading seven data stores and one external entity directly. No process writes a data store. Amber circles are the shared modules its processes call.">`, marker()];
  const sIdx = Object.fromEntries(stores.map((s, i) => [s.id, i]));
  procs.forEach(p => readsOf(p.id, stores).concat(p.also || []).forEach(id => {
    const y = sy(sIdx[id]), [x2, y2] = toCircle(SX + SW + 5, y, px[p.id], py[p.id], PR);
    P.push(flow(SX + SW + 5, y, x2, y2, { obstacles: OBS }));
  }));
  // CNBC is drawn as a box, in the same column as the stores, rather than an unlabelled
  // edge-flow — the one entity this app reads live, feeding two processes with two
  // independently named flows. See DFD_Worklist.md §4.0.
  const cnbcY = sy(sIdx.cnbc);
  const mY = cnbcY - 14, lY = cnbcY + 14;
  const [m2, m3] = toCircle(SX + SW + 5, mY, px['2.1'], py['2.1'], PR);
  P.push(flow(SX + SW + 5, mY, m2, m3, { obstacles: OBS.filter(o => !(o.x === px['2.1'] && o.y === py['2.1'])) }));
  P.push(labelAt(SX + SW + 12, mY - 8, 'market yields'));
  const [l2, l3] = toCircle(SX + SW + 5, lY, px['2.2'], py['2.2'], PR);
  P.push(flow(SX + SW + 5, lY, l2, l3, { obstacles: OBS.filter(o => !(o.x === px['2.2'] && o.y === py['2.2'])) }));
  P.push(labelAt(SX + SW + 12, lY + 20, 'live quotes'));
  P.push(internalFlows(procs, px, py, PR, OBS, LBL));
  ['2.5', '2.6', '2.7'].forEach(id => {
    P.push(flow(px[id] + PR + 3, py[id], UX - 5, py[id], { obstacles: OBS.filter(o => !(o.x === px[id] && o.y === py[id])) }));
  });
  P.push(labelAt((px['2.5'] + PR + UX) / 2, py['2.5'] - 14, 'charts and tables', 'middle'));
  P.push(flow(UX - 5, py['2.1'], px['2.1'] + PR + 3, py['2.1'] + 20, { obstacles: OBS.filter(o => !(o.x === px['2.1'] && o.y === py['2.1'])) }));
  P.push(labelAt((px['2.1'] + PR + UX) / 2, py['2.1'] + 40, 'view selections', 'middle'));
  P.push(`  <g class="entity"><rect x="${UX}" y="100" width="${UW}" height="${H - 180}" rx="3"/><text class="e-name" x="${UX + UW / 2}" y="${H / 2}">User</text></g>`);
  SM.flows(P, px, py, PR, OBS);
  stores.forEach((s, i) => P.push(s.entity ? entityShape(SX, sy(i), SW, EH, s.href, s.name) : storeShape(SX, sy(i), SW, s.href, s.name)));
  procs.forEach(p => P.push(procShape(px[p.id], py[p.id], PR, p.href, p.id, p.name)));
  SM.shapes(P);
  P.push('</svg>');

  return page({
    title: 'Yields Monitor — Level 2', h1: 'Level 2 &mdash; Yields Monitor', maxWidth: vw,
    up: 'DFD_LEVEL1.html', upLabel: 'Level 1',
    svg: P.join(NL),
    notes: ['  <b>No process here writes a data store.</b> Every flow ends at 2.5, 2.6 or 2.7 and is gone when the page closes.',
      '  <a href="viewer.html#/md/knowledge/DATA_DICTIONARY.md#e5">CNBC (E5)</a> is drawn as a box, in the store column, since this is the one place a Level 2 diagram in this portal shows an app reading an entity directly, live — no acquisition job stands between it and the app (see <a href="viewer.html#/md/knowledge/DFD_Worklist.md">DFD_Worklist.md</a> §4.0). Its two flows are independently named: <a href="viewer.html#/md/knowledge/DATA_DICTIONARY.md#market-yields">market yields</a>, its chart-bar feed, to 2.1; <a href="viewer.html#/md/knowledge/DATA_DICTIONARY.md#live-quotes">live quotes</a>, its quote service, to 2.2.',
      '  2.1 explodes at <a href="DFD_LEVEL3_YM_ASSEMBLE.html">Level 3</a>.',
      '  2.3 and 2.4 each read <a href="viewer.html#/md/knowledge/DATA_DICTIONARY.md#s16">Bond holidays (S16)</a> directly, to exclude a weekend or holiday bar from their own calculation, rather than through 2.1. 2.5 and 2.6 read it to leave a Bond Holiday out of the points drawn.',
      '  Each flow is named by the one structure it holds, defined in <a href="viewer.html#/md/knowledge/DATA_DICTIONARY.md#6.0-data-flows">Data Dictionary &sect;6.4</a>.',
      SHARED_NOTE].join(NL)
  });
}

// ── Level 3: Yields Monitor 2.1 ─────────────────────────────────────────────
function level3YieldsMonitorAssemble() {
  const stores = [
    { id: 'yhist', name: 'Yield history', href: DS('s6') },
    { id: 'ia', name: 'Intraday archive', href: DS('s18') },
    { id: 'cmt', name: 'CMT rates', href: DS('s24') },
    { id: 'rcmt', name: 'R-CMT rates', href: DS('s25') },
  ];
  const S = a => V(KYM + '2.1_Assemble_Range_Data.md' + (a ? '#' + a : ''));
  const procs = [
    { id: '2.1.1', name: ['Assemble', '2D/10D', 'range data'], href: S('assemble-2d-10d-range-data'), out: {} },
    { id: '2.1.2', name: ['Assemble', '1Y/2Y/3Y', 'range data'], href: S('assemble-1y-2y-3y-range-data'), out: {} },
    { id: '2.1.3', name: ['Assemble', '10Y/ALL', 'range data'], href: S('assemble-10y-all-range-data'), out: {} },
    { id: '2.1.4', name: ['Assemble', 'Custom', 'range data'], href: S('assemble-custom-range-data'), out: {} },
    { id: '2.1.5', name: ['Assemble', 'CMT', 'range data'], href: S('assemble-cmt-range-data'), out: {} },
  ];
  const SX = 40, SW = 205, PR = 60, W = 1150, H = 960;
  const sy = i => 130 + i * 230;
  const px = { '2.1.1': 420, '2.1.2': 420, '2.1.3': 420, '2.1.4': 420, '2.1.5': 420 };
  const py = { '2.1.1': 110, '2.1.2': 290, '2.1.3': 470, '2.1.4': 650, '2.1.5': 830 };
  const OBS = procs.map(q => ({ x: px[q.id], y: py[q.id], r: PR }));
  const P = [`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Level 3: Yields Monitor 2.1, one process per family of UI ranges.">`, marker()];
  const sIdx = Object.fromEntries(stores.map((s, i) => [s.id, i]));
  procs.forEach(p => readsOf(p.id, stores).concat(p.also || []).forEach(id => {
    const y = sy(sIdx[id]), [x2, y2] = toCircle(SX + SW + 5, y, px[p.id], py[p.id], PR);
    P.push(flow(SX + SW + 5, y, x2, y2, { obstacles: OBS.filter(o => !(o.x === px[p.id] && o.y === py[p.id])) }));
  }));
  // Every process here also reads market yields live; each emits a yield series that
  // leaves 2.1 directly, for every other Yields Monitor process (see Level 2).
  procs.forEach(p => {
    if (p.id !== '2.1.5') {
      P.push(flow(8, py[p.id] - 14, px[p.id] - PR - 3, py[p.id] - 14, { obstacles: OBS.filter(o => !(o.x === px[p.id] && o.y === py[p.id])) }));
      P.push(labelAt(12, py[p.id] - 26, 'market yields'));
    }
    const [x1, y1] = fromCircle(px[p.id], py[p.id], PR, W - 12, py[p.id]);
    P.push(flow(x1, y1, W - 12, py[p.id], { obstacles: OBS.filter(o => !(o.x === px[p.id] && o.y === py[p.id])) }));
    P.push(labelAt(W - 16, py[p.id] - 8, 'yield series', 'end'));
  });
  stores.forEach((s, i) => P.push(storeShape(SX, sy(i), SW, s.href, s.name)));
  procs.forEach(p => P.push(procShape(px[p.id], py[p.id], PR, p.href, p.id, p.name)));
  P.push('</svg>');

  return page({
    spec: V(KYM + '2.1_Assemble_Range_Data.md'), specLabel: '2.1 Assemble range data',
    title: 'Yields Monitor 2.1 — Level 3', h1: 'Level 3 &mdash; Yields Monitor 2.1 Assemble range data', maxWidth: W,
    up: 'DFD_LEVEL2_YIELDSMONITOR.html', upLabel: 'Level 2 — Yields Monitor', svg: P.join(NL),
    notes: ['  One process per family of UI ranges — 2D/10D, 1Y/2Y/3Y, 10Y/ALL and Custom — each independent: only one is active at a time, so nothing here combines their output. 2.1.5 runs beside the active one when CMTs is checked.',
      '  Every process here drills to its own section of <a href="' + S() + '">2.1 Assemble range data</a>.',
      '  Every process except 2.1.5 also reads <a href="viewer.html#/md/knowledge/DATA_DICTIONARY.md#market-yields">market yields</a> live, from <a href="viewer.html#/md/knowledge/DATA_DICTIONARY.md#e5">CNBC (E5)</a>\'s chart-bar feed, for its own primary feed or its own live tip — only <a href="viewer.html#/md/knowledge/DATA_DICTIONARY.md#s18">Intraday archive (S18)</a> and <a href="viewer.html#/md/knowledge/DATA_DICTIONARY.md#s6">Yield history (S6)</a> are the fallbacks drawn on the left.'].join(NL)
  });
}

// ── Level 2: process 1, the ingestion jobs ──────────────────────────────────
function level2Ingestion() {
  // Each job is a process. The data stores are one shape on the right, standing for all of them: a
  // job has an arrow to it when it writes a store and an arrow from it when it reads one, and its
  // Level 3 page draws the stores themselves. Unlike Level 1, an external entity IS drawn here — the
  // fan-out this diagram would need to show every entity is bounded (one box per source, some feeding
  // two jobs), not the every-app fan-out that rules entities out at Level 1. See DFD_Worklist.md §4.0.
  const jobs = INGEST_JOBS;
  const entities = Object.entries(INGEST_ENTITIES).map(([key, e]) => ({ ...e, key, jobs: jobs.filter(j => j.entities.includes(key)).map(j => j.id) }));
  const JX = 470, JR = 54, BX = JX + JR + 150, BW = 170, PAIR = 8;
  const EX = 20, EW = 190, EH = 52;
  const jy = i => 90 + i * 116;
  const jobIdx = Object.fromEntries(jobs.map((j, i) => [j.id, i]));
  const H = jy(jobs.length - 1) + 110, W = BX + BW + 30;
  entities.forEach(e => { e.y = e.jobs.reduce((s, jid) => s + jy(jobIdx[jid]), 0) / e.jobs.length; });
  // An entity feeding two jobs sits at their midpoint, which can land exactly on a
  // single-job entity sitting between them (FiscalData's two jobs bracket Treasury
  // Tentative Auction Schedule's one). Sorting by that midpoint and enforcing a
  // minimum gap keeps every box legible without losing the "near its own jobs" placement.
  entities.sort((a, b) => a.y - b.y);
  const MIN_ENTITY_GAP = EH + 24;
  for (let i = 1; i < entities.length; i++) {
    if (entities[i].y - entities[i - 1].y < MIN_ENTITY_GAP) entities[i].y = entities[i - 1].y + MIN_ENTITY_GAP;
  }

  const P = [`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Level 2 for process 1: the ingestion jobs, the external entity each one reads, and one shape that stands for the data stores each one reads and writes.">`, marker()];
  // An entity flow is drawn horizontal-out, vertical, horizontal-in — never a curve — so a line
  // crossing the gap between the entity column and the job column stays a straight run rather than
  // a bow that can sweep behind a box. One named flow reaching several jobs from the same entity is
  // one trunk line with a branch at each real consumer, never several independent lines that
  // happen to share a lane — see routeLines/drawLine.
  const EGAP0 = EX + EW + 4, EGAP1 = JX - JR - 4;
  const entLines = [];
  entities.forEach(e => {
    const groups = {};
    e.jobs.forEach(jid => (groups[entityData(jobs[jobIdx[jid]], e.key)] ||= []).push(jid));
    const labels = Object.keys(groups);
    labels.forEach((label, gi) => {
      const jids = groups[label];
      const rootY = e.y + (labels.length > 1 ? (gi - (labels.length - 1) / 2) * 16 : 0);
      if (jids.length === 1) {
        const y2 = jy(jobIdx[jids[0]]);
        entLines.push({ kind: 'simple', x1: EGAP0, y1: rootY, x2: EGAP1, y2, span: Math.abs(rootY - y2), label, labelAt: [EGAP0 + 8, rootY - 8] });
      } else {
        const branches = jids.map(jid => ({ y: jy(jobIdx[jid]), x: EGAP1 }));
        const ys = [rootY, ...branches.map(b => b.y)];
        entLines.push({ kind: 'trunk', rootX: EGAP0, rootY, branches, span: Math.max(...ys) - Math.min(...ys), label, labelAt: [EGAP0 + 8, rootY - 8] });
      }
    });
  });
  routeLines(entLines, EGAP0 + 8, EGAP1 - 8);
  entLines.forEach(ln => { drawLine(P, ln); P.push(labelAt(...ln.labelAt, ln.label)); });

  // The data stores: a job that writes one has a plain horizontal arrow to the shape and a job that
  // reads one has a plain horizontal arrow from it, set a few px apart when it does both.
  const JE = JX + JR + 3, BE = BX - 5;
  jobs.forEach((j, i) => {
    const y = jy(i), both = j.writes.length > 0 && j.reads.length > 0;
    if (j.writes.length) P.push(flow(JE, both ? y - PAIR : y, BE, both ? y - PAIR : y, { bows: [0] }));
    if (j.reads.length) P.push(flow(BE, both ? y + PAIR : y, JE, both ? y + PAIR : y, { bows: [0] }));
  });
  const top = jy(0) - JR, bottom = jy(jobs.length - 1) + JR;
  P.push(storeShape(BX, (top + bottom) / 2, BW, DS(), 'Data Stores', true, bottom - top, true));
  entities.forEach(e => P.push(entityShape(EX, e.y, EW, EH, e.href, e.name)));
  jobs.forEach((j, i) => P.push(procShape(JX, jy(i), JR, ingestPageName(j), j.id, j.name)));
  P.push('</svg>');

  const storeOnly = jobs.filter(j => !j.entities.length && j.reads.length).map(j => j.id);
  const entityAndStore = jobs.filter(j => j.entities.length && j.reads.length).map(j => j.id);
  return page({
    title: 'Ingestion jobs — Level 2', h1: 'Level 2 &mdash; 1 Acquire and derive reference data', maxWidth: W,
    up: 'DFD_LEVEL1.html', upLabel: 'Level 1', svg: P.join(NL),
    notes: ['  One process per scheduled job, with the external entity it reads (if any). The <a href="' + DS() + '">Data Stores</a> shape stands for every data store: a job that writes one has an arrow to it, a job that reads one has an arrow from it, and a job that does both has both.',
      '  ' + andList(storeOnly) + ' read no external source: they calculate from what the retrieving jobs have stored. ' + andList(entityAndStore) + ' read both an external source and one or more stores.',
      '  An entity feeding two or more jobs (FedInvest, FiscalData, BLS, CNBC) is drawn once, with a separately labelled flow to each — the same source, not two sources. FiscalData\'s two flows here match its two flows in the Data Dictionary; BLS\'s 1.12 reads one flow and 1.16 reads a second, <a href="viewer.html#/md/knowledge/DATA_DICTIONARY.md#cpi-release-schedule">CPI release schedule</a>; CNBC\'s two jobs read the same flow independently, and so do FedInvest\'s 1.1 and 1.14.',
      '  1.4 reads two entities, FiscalData and TreasuryDirect, for the one flow <a href="viewer.html#/md/knowledge/DATA_DICTIONARY.md#auction-results">auction results</a>.',
      '  E7 through E12 are drawn as one box: the six fund-holdings providers, each with its own entry in the <a href="viewer.html#/md/knowledge/DATA_DICTIONARY.md">Data Dictionary</a>, are otherwise identical in shape from this diagram\'s point of view — one job reads all six.',
      '  Each job explodes at Level 3, which draws the data stores that job reads and writes and the shared modules it calls. 1.1 decomposes into three processes; every other job is one process there, and its bubble opens the job\'s process spec, which names the script that implements it and the script that registers its schedule.'].join(NL)
  });
}


// ── Level 3: Yield Curves 3.2 ───────────────────────────────────────────────
function level3YieldCurvesRender() {
  const S = K + '3.2_Render_Charts_And_Tables.md';
  const views = ['3.2.3', '3.2.4', '3.2.5', '3.2.6'];
  const procs = [
    { id: '3.2.1', name: ['Select', 'view'], a: 'select-view',
      out: { '3.2.2': ['view selections'], ...Object.fromEntries(views.map(v => [v, ['']])) } },
    { id: '3.2.2', name: ['Build', 'axis scales'], a: 'build-scales',
      out: Object.fromEntries(views.map((v, k) => [v, [k ? '' : 'axis scales']])) },
    { id: '3.2.3', name: ['Draw', 'Treasuries view'], a: 'draw-treasuries', out: {} },
    { id: '3.2.4', name: ['Draw', 'TIPS view'], a: 'draw-tips', out: { '3.2.7': ['drill request'] } },
    { id: '3.2.5', name: ['Draw', 'breakeven view'], a: 'draw-breakeven', out: {} },
    { id: '3.2.6', name: ['Draw', 'spread view'], a: 'draw-spreads', out: {} },
    { id: '3.2.7', name: ['Answer', 'drill request'], a: 'answer-a-drill', out: {} },
  ];
  const PR = 56, UX = 870, UW = 145, W = 1030, H = 980;
  const px = { '3.2.1': 300, '3.2.2': 300, '3.2.3': 640, '3.2.4': 640, '3.2.5': 640, '3.2.6': 640, '3.2.7': 380 };
  const py = { '3.2.1': 240, '3.2.2': 600, '3.2.3': 150, '3.2.4': 350, '3.2.5': 530, '3.2.6': 700, '3.2.7': 880 };
  const SM = sharedModules('yc-render');
  const OBS = [...procs.map(q => ({ x: px[q.id], y: py[q.id], r: PR })), ...SM.obstacles];
  const LBL = [];
  const [vx, vy, vw, vh] = SM.viewBox(W, H);
  const P = [`<svg viewBox="${vx} ${vy} ${vw} ${vh}" role="img" aria-label="Level 3: Yield Curves 3.2, one process per view drawn, plus the shared modules its processes call.">`, marker()];

  // The flows arriving from the rest of the app enter from the page edge, each at the
  // view that draws it, so no flow is drawn without showing which view consumes it.
  const arriving = [
    ['3.2.3', 'Treasury yields  ←  3.1'], ['3.2.3', 'spot yield curves  ←  3.1'], ['3.2.3', 'download date  ←  3.1'],
    ['3.2.4', 'SAO yields  ←  3.1'], ['3.2.4', 'spot yield curves  ←  3.1'], ['3.2.4', 'download date  ←  3.1'],
    ['3.2.3', 'CMT  ←  3.1'], ['3.2.4', 'R-CMT  ←  3.1'], ['3.2.5', 'breakeven inflation  ←  3.1'], ['3.2.6', 'bid and ask spreads  ←  3.1'],
  ];
  views.forEach(to => {
    const here = arriving.filter(([t]) => t === to);
    here.forEach(([, lab], k) => {
      const y = py[to] + (k - (here.length - 1) / 2) * 24;
      const [x2, y2] = toCircle(20, y, px[to], py[to], PR);
      P.push(flow(20, y, x2, y2, { obstacles: OBS.filter(o => !(o.x === px[to] && o.y === py[to])) }));
      P.push(labelAt(24, y - 6, lab));
    });
  });

  // The user, drawn once as a tall shape so each view reaches it without crossing another.
  P.push(flow(UX - 5, py['3.2.1'], px['3.2.1'] + PR + 3, py['3.2.1'], { obstacles: OBS.filter(o => o.x !== px['3.2.1']), placed: LBL, text: 'view selections' }));
  [...views, '3.2.7'].forEach(id => {
    P.push(flow(px[id] + PR + 3, py[id], UX - 5, py[id], { obstacles: OBS.filter(o => o.x !== px[id]) }));
  });
  P.push(labelAt((px['3.2.3'] + PR + UX) / 2, py['3.2.3'] - 14, 'charts and tables', 'middle'));
  P.push(labelAt((px['3.2.7'] + PR + UX) / 2, py['3.2.7'] - 14, 'drill popup', 'middle'));
  P.push(`  <g class="entity"><rect x="${UX}" y="90" width="${UW}" height="${H - 180}" rx="3"/><text class="e-name" x="${UX + UW / 2}" y="${H / 2}">User</text></g>`);
  P.push(internalFlows(procs, px, py, PR, OBS, LBL));
  SM.flows(P, px, py, PR, OBS);
  procs.forEach(pr => P.push(procShape(px[pr.id], py[pr.id], PR, V(S + '#' + pr.a), pr.id, pr.name)));
  SM.shapes(P);
  P.push('</svg>');

  return page({
    spec: V(S), specLabel: '3.2 Render charts and tables',
    title: 'Yield Curves 3.2 — Level 3', h1: 'Level 3 &mdash; Yield Curves 3.2 Render charts and tables', maxWidth: vw,
    up: 'DFD_LEVEL2_YIELDCURVES.html', upLabel: 'Level 2 — Yield Curves', svg: P.join(NL),
    notes: ['  Every process drills to its own section of <a href="viewer.html#/md/' + S + '">3.2 Render charts and tables</a>, the process spec.',
      '  <b>Nothing here calculates a yield.</b> Every figure drawn is produced upstream and passed in; a view showing a figure no other process produced is a defect in this stage.',
      '  The view selections from 3.2.1 reach every view, and the axis scales from 3.2.2 reach every chart; each fan is labelled once.',
      '  3.2.2 decides what is visible before anything is drawn. Its axis clipping moves the axis and never removes a security, so a table figure can fall outside what the chart shows.',
      SHARED_NOTE].join(NL)
  });
}

// ── Level 3: 1.1 Download FedInvest prices and calculate yields ────────────
function level3IngestFedInvest() {
  const J = ingestJob('1.1');
  const S = a => V('knowledge/' + J.file + (a ? '#' + a : ''));
  const procs = [
    { id: '1.1.1', name: ['Determine', 'settlement date'], href: S('determine-settlement-date'), out: { '1.1.3': ['settlement date'] } },
    { id: '1.1.2', name: ['Select', 'prices'], href: S('select-prices'), out: { '1.1.3': ['TIPS prices', 'Treasury prices'] } },
    { id: '1.1.3', name: ['Calculate', 'yields'], href: S('calculate-yields'), out: {} },
  ];
  const PR = 60, SW = 215, W = 1100, H = 660;
  const px = { '1.1.1': 380, '1.1.2': 380, '1.1.3': 700 };
  const py = { '1.1.1': 190, '1.1.2': 460, '1.1.3': 325 };
  const SM = sharedModules(ingestSharedKey(J));
  const OBS = [...procs.map(q => ({ x: px[q.id], y: py[q.id], r: PR })), ...SM.obstacles];
  const LBL = [];
  const [vx, vy, vw, vh] = SM.viewBox(W, H);
  const P = [`<svg viewBox="${vx} ${vy} ${vw} ${vh}" role="img" aria-label="Level 3: ${J.id} ${J.title}, three processes from the FedInvest price list to YieldsFromFedInvestPrices (S1) and FedInvestPriceYieldHistory (S26), plus the shared modules its processes call.">`, marker()];
  // The price list enters from the page edge at each process that reads it.
  ['1.1.1', '1.1.2'].forEach(id => {
    P.push(flow(8, py[id], px[id] - PR - 3, py[id], { obstacles: OBS.filter(o => o.y !== py[id]) }));
    P.push(labelAt(12, py[id] - 12, entityData(J, 'e1')));
  });
  // Bond holidays above 1.1.1 are read; YieldsFromFedInvestPrices (S1), right of 1.1.3, is written.
  const hol = { x: px['1.1.1'] - SW / 2, y: 50 }, s1 = { x: 860, y: py['1.1.3'] }, s26 = { x: 860, y: 470 };
  P.push(flow(px['1.1.1'], hol.y + 25, px['1.1.1'], py['1.1.1'] - PR - 3));
  P.push(flow(px['1.1.3'] + PR + 3, s1.y, s1.x - 5, s1.y));
  // FedInvestPriceYieldHistory (S26): 1.1.3 reads it and writes it.
  P.push(flow(748, 366, s26.x - 5, s26.y - 10));
  P.push(flow(s26.x - 5, s26.y + 10, 732, 381));
  P.push(internalFlows(procs, px, py, PR, OBS, LBL));
  P.push(ingestStore('hol', hol.x, hol.y, SW));
  P.push(ingestStore('fedinv', s1.x, s1.y, SW));
  P.push(ingestStore('fedhist', s26.x, s26.y, SW));
  SM.flows(P, px, py, PR, OBS);
  procs.forEach(p => P.push(procShape(px[p.id], py[p.id], PR, p.href, p.id, p.name)));
  SM.shapes(P);
  P.push('</svg>');

  return page({
    spec: S(), specLabel: J.id + ' ' + J.title,
    title: J.id + ' ' + J.title + ' — Level 3', h1: 'Level 3 &mdash; ' + J.id + ' ' + J.title, maxWidth: vw,
    up: 'DFD_LEVEL2_INGESTION.html', upLabel: 'Level 2 — 1 Acquire and derive reference data', svg: P.join(NL),
    notes: ['  Every process here drills to its own section of <a href="' + S() + '">' + J.id + ' ' + J.title + '</a>.',
      '  The flow entering from the edge is the FedInvest daily price list, drawn against its source on the <a href="DFD_LEVEL0.html">context diagram</a>. 1.1.1 reads the date it states, and 1.1.2 reads its rows.',
      '  On a Bond Holiday, or when the price list does not state prices for the run date, 1.1.1 produces no settlement date, and neither YieldsFromFedInvestPrices (S1) nor FedInvestPriceYieldHistory (S26) is written.',
      SHARED_NOTE].join(NL)
  });
}

// ── Level 3: one ingestion job that has no sub-processes (1.2 to 1.16) ───────
function level3Ingest(job) {
  const { PR, SW, EW, EH, PAIR, MR } = ING;
  const L = ingestLayout(job), { cx, cy, LR, RX } = L;
  const SM = sharedModules(ingestSharedKey(job));
  const px = { [job.id]: cx }, py = { [job.id]: cy };
  const OBS = [{ x: cx, y: cy, r: PR }, ...SM.obstacles];
  const [vx, vy, vw, vh] = SM.viewBox(L.W, L.H);
  const parts = [];
  if (job.entities.length) parts.push(job.entities.length > 1 ? 'the external entities it reads' : 'the external entity it reads');
  const storeNoun = new Set([...job.reads, ...job.writes]).size > 1 ? 'the data stores' : 'the data store';
  parts.push(job.reads.length ? storeNoun + ' it reads and writes' : storeNoun + ' it writes');
  if (job.modules) parts.push('the shared modules it calls');
  const P = [`<svg viewBox="${vx} ${vy} ${vw} ${vh}" role="img" aria-label="Level 3: ${job.id} ${esc(job.title)}, one process with ${andList(parts)}.">`, marker()];
  const segs = [], shapes = [{ id: 'the process', x: cx, y: cy, r: PR }], labels = [];
  const arrow = (id, x1, y1, x2, y2, a, b) => { P.push(flow(x1, y1, x2, y2, { bows: [0] })); segs.push({ id, x1, y1, x2, y2, a, b }); };
  const out = [];   // the shapes, drawn over the arrows

  // Down the left: the external entities, then the data stores the job only reads.
  L.left.forEach(it => {
    const x1 = LR + 5, y1 = it.y, [x2, y2] = toCircle(x1, y1, cx, cy, PR);
    if (it.kind === 'entity') {
      const e = INGEST_ENTITIES[it.key], name = entityText(e);
      shapes.push({ id: name, x: LR - EW, y: it.y - EH / 2, w: EW, h: EH });
      arrow('the flow from ' + name, x1, y1, x2, y2, name, 'the process');
      // The label sits above the start of a flow that descends to the process and below the start of one that rises to it.
      const ly = y1 > cy ? y1 + 18 : y1 - 8;
      const flowName = entityData(job, it.key);
      P.push(labelAt(x1 + 6, ly, flowName));
      labels.push({ id: flowName, x: x1 + 6, y: ly - 12, w: flowName.length * 6.4, h: 15 });
      out.push(entityShape(LR - EW, it.y, EW, EH, e.href, e.name));
    } else {
      const [name, href] = INGEST_STORES[it.key], id = name + idSuffix(href);
      shapes.push({ id, x: LR - SW, y: it.y - 20, w: SW, h: 40 });
      arrow('the flow from ' + id, x1, y1, x2, y2, id, 'the process');
      out.push(ingestStore(it.key, LR - SW, it.y, SW));
    }
  });

  // Down the right: the data stores the job writes. A store it also reads takes a second arrow, the
  // two set PAIR px either side of the line from the process to the store so both stay visible.
  L.right.forEach(it => {
    const [name, href] = INGEST_STORES[it.key], id = name + idSuffix(href), tx = RX - 5, ty = it.y;
    shapes.push({ id, x: RX, y: it.y - 20, w: SW, h: 40 });
    out.push(ingestStore(it.key, RX, it.y, SW));
    if (!it.also) {
      const [x1, y1] = fromCircle(cx, cy, PR, tx, ty);
      arrow('the flow to ' + id, x1, y1, tx, ty, 'the process', id);
      return;
    }
    const L0 = Math.hypot(tx - cx, ty - cy), ux = (tx - cx) / L0, uy = (ty - cy) / L0, nx = -uy, ny = ux;
    const edge = s => [cx + nx * s + ux * Math.sqrt(PR * PR - s * s), cy + ny * s + uy * Math.sqrt(PR * PR - s * s)];
    const [wx, wy] = edge(-PAIR), [rx, ry] = edge(PAIR);
    arrow('the flow to ' + id, wx, wy, tx - nx * PAIR, ty - ny * PAIR, 'the process', id);
    arrow('the flow from ' + id, tx + nx * PAIR, ty + ny * PAIR, rx, ry, id, 'the process');
  });

  // The shared modules, on straight arrows from the module toward the process that calls it.
  (job.modules || []).forEach(m => {
    const [mx, my] = L.at[m], [x1, y1] = fromCircle(mx, my, MR, cx, cy), [x2, y2] = toCircle(x1, y1, cx, cy, PR);
    shapes.push({ id: m.toUpperCase(), x: mx, y: my, r: MR });
    segs.push({ id: 'the flow from ' + m.toUpperCase(), x1, y1, x2, y2, a: m.toUpperCase(), b: 'the process' });
  });
  assertIngestClear(job, segs, shapes, labels);

  SM.flows(P, px, py, PR, OBS);
  out.forEach(s => P.push(s));
  P.push(procShape(cx, cy, PR, V('knowledge/' + job.file), job.id, job.name));
  SM.shapes(P);
  P.push('</svg>');

  const both = job.writes.filter(k => job.reads.includes(k));
  const sources = job.entities.reduce((s, k) => s + (INGEST_ENTITIES[k].sources || 1), 0);
  const notes = ['  The process drills to <a href="' + V('knowledge/' + job.file) + '">' + job.id + ' ' + esc(job.title) + '</a>, the process spec.'];
  if (job.entities.length) notes.push('  The flow entering from the left is ' + termLink(entityData(job, job.entities[job.entities.length - 1])) + ', drawn against ' + ({ 1: 'its source', 2: 'its two sources', 6: 'its six sources' }[sources]) + ' on the <a href="DFD_LEVEL0.html">context diagram</a>.');
  job.entities.map(k => [k, entityData(job, k)]).filter(([, name]) => name !== entityData(job, job.entities[job.entities.length - 1])).forEach(([k, name]) => notes.push('  ' + termLink(name) + ' enters from ' + esc(entityText(INGEST_ENTITIES[k])) + ', which feeds this job a second flow.'));
  both.forEach(k => notes.push('  ' + storeRef(k) + ' has an arrow each way: the run merges what it fetches into what the store already holds.'));
  if (job.stops) notes.push('  ' + job.stops.replace(/\{(\w+)\}/g, (_, k) => storeRef(k)));
  if (job.modules) notes.push(SHARED_NOTE);
  return page({
    spec: V('knowledge/' + job.file), specLabel: job.id + ' ' + job.title,
    title: job.id + ' ' + job.title + ' — Level 3', h1: 'Level 3 &mdash; ' + job.id + ' ' + esc(job.title), maxWidth: vw,
    up: 'DFD_LEVEL2_INGESTION.html', upLabel: 'Level 2 — 1 Acquire and derive reference data', svg: P.join(NL),
    notes: notes.join(NL)
  });
}

// ── Level 2: TipsLadderManager ──────────────────────────────────────────────
// Mapped onto the code: each process is what the code does, and each flow is what it passes.
// 4.5 explodes at Level 3; 4.1 to 4.4 explode at their own.
function level2TipsLadderManager() {
  const stores = [
    { id: 'explore', name: 'Explore price files', href: V('TipsLadderManager/knowledge/4.6_Explore_Past_Markets.md'), plain: true },
    { id: 'quotes', name: 'Market quotes', href: DS('s7') },
    { id: 'tipsref', name: 'TIPS reference data', href: DS('s2') },
    { id: 'refcpi', name: 'Ref CPI', href: DS('s3') },
    { id: 'yc', name: 'Yield curves', href: DS('s13') },
    { id: 'hol', name: 'Bond holidays', href: DS('s16') },
  ];
  const procs = [
    { id: '4.1', name: ['Load market', 'data'], href: 'DFD_LEVEL3_TLM_LOAD.html',
      out: { '4.3': ['TIPS market data'], '4.4': ['TIPS market data'], '4.5': ['TIPS market data', 'daily Ref CPI', 'bond holidays'], '4.6': ['TIPS market data', 'TIPS reference data'] } },
    { id: '4.2', name: ['Import holdings', 'and DARA plan'], href: 'DFD_LEVEL3_TLM_IMPORT.html',
      out: { '4.3': ['DARA plan'], '4.4': ['holdings', 'DARA plan'], '4.5': ['holdings'] } },
    { id: '4.3', name: ['Build', 'ladder'], href: 'DFD_LEVEL3_TLM_BUILD.html', out: { '4.5': ['build result'] } },
    { id: '4.4', name: ['Rebalance', 'ladder'], href: 'DFD_LEVEL3_TLM_REBALANCE.html', out: { '4.5': ['before-state preview', 'rebalance result'] } },
    { id: '4.5', name: ['Render', 'and export'], href: 'DFD_LEVEL3_TLM_RENDER.html', out: { '4.3': ['ladder parameters'], '4.4': ['ladder parameters'] } },
    { id: '4.6', name: ['Explore', 'past markets'], href: V('TipsLadderManager/knowledge/4.6_Explore_Past_Markets.md'), also: ['explore'],
      out: { '4.3': ['TIPS market data', 'ladder parameters'] } },
  ];
  const SX = 40, SW = 215, PR = 58, UX = 1240, UW = 145;
  const sy = i => 150 + i * 140;
  const px = { '4.1': 440, '4.2': 700, '4.3': 950, '4.4': 950, '4.5': 1010, '4.6': 700 };
  const py = { '4.1': 560, '4.2': 400, '4.3': 250, '4.4': 780, '4.5': 540, '4.6': 100 };
  const H = 1000, W = 1450;
  const SM = sharedModules('tlm');
  const OBS = [...procs.map(q => ({ x: px[q.id], y: py[q.id], r: PR })), ...SM.obstacles];
  const LBL = [];
  const [vx, vy, vw, vh] = SM.viewBox(W, H);
  const P = [`<svg viewBox="${vx} ${vy} ${vw} ${vh}" role="img" aria-label="Level 2 for TipsLadderManager: six processes reading five data stores and the Explore price files kept in the app, an imported file and typed parameters from the user. No process writes a data store. Amber circles are the shared modules its processes call.">`, marker()];
  const sIdx = Object.fromEntries(stores.map((s, i) => [s.id, i]));
  procs.forEach(p => readsOf(p.id, stores).concat(p.also || []).forEach(id => {
    const y = sy(sIdx[id]), [x2, y2] = toCircle(SX + SW + 5, y, px[p.id], py[p.id], PR);
    P.push(flow(SX + SW + 5, y, x2, y2, { obstacles: OBS }));
  }));
  P.push(internalFlows(procs, px, py, PR, OBS, LBL));
  // The user supplies a holdings file and a DARA plan file to 4.2, ladder parameters to 4.3 and 4.4,
  // a date to 4.6, and clicks in 4.5; 4.5 and 4.6 draw to the user.
  const others = id => OBS.filter(o => !(o.x === px[id] && o.y === py[id]));
  const flowToUser = (id, label, dy) => {
    const [x1] = fromCircle(px[id], py[id], PR, UX, py[id]);
    const yy = py[id] + dy;
    P.push(flow(x1, yy, UX - 5, yy, { obstacles: others(id) }));
    P.push(labelAt((x1 + UX) / 2, yy - 6, label, 'middle'));
  };
  const flowFromUser = (id, label, dy) => {
    const [x2] = toCircle(UX - 5, py[id], px[id], py[id], PR);
    const yy = py[id] + dy;
    P.push(flow(UX - 5, yy, x2, yy, { obstacles: others(id) }));
    P.push(labelAt((x2 + UX) / 2, yy + 14, label, 'middle'));
  };
  flowFromUser('4.2', 'Holdings File', 12);
  flowFromUser('4.2', 'DARA Plan File', -12);
  flowFromUser('4.3', 'ladder parameters', 0);
  flowFromUser('4.4', 'ladder parameters', 0);
  flowFromUser('4.6', 'view selections', 10);
  flowToUser('4.6', 'charts and tables', -10);
  flowFromUser('4.5', 'view selections', 52);
  flowToUser('4.5', 'ladder table', -36);
  flowToUser('4.5', 'trade ticket', -12);
  flowToUser('4.5', 'cash flow calendar', 12);
  flowToUser('4.5', 'ladder export', 36);
  P.push(`  <g class="entity"><rect x="${UX}" y="40" width="${UW}" height="${H - 80}" rx="3"/><text class="e-name" x="${UX + UW / 2}" y="${H / 2}">User</text></g>`);
  SM.flows(P, px, py, PR, OBS);
  stores.forEach((s, i) => P.push(storeShape(SX, sy(i), SW, s.href, s.name, s.plain)));
  procs.forEach(p => P.push(procShape(px[p.id], py[p.id], PR, p.href, p.id, p.name)));
  SM.shapes(P);
  P.push('</svg>');

  return page({
    title: 'TipsLadderManager — Level 2', h1: 'Level 2 &mdash; TipsLadderManager', maxWidth: vw,
    up: 'DFD_LEVEL1.html', upLabel: 'Level 1',
    svg: P.join(NL),
    notes: ['  <b>No process here writes a data store.</b> Every flow ends at the user and is gone when the page closes, except the files the Export menu writes.',
      '  4.1 reads Market quotes (S7), the live default; YieldsFromFedInvestPrices (S1) is the same module\'s dormant fallback and is not drawn.',
      '  The Explore price files are kept in the app and drawn on this diagram only: no job writes them. Explore builds with the interface and the output of Build, so 4.6 feeds 4.3.',
      '  Build and Rebalance are separate processes with separate interfaces; the code they share is in the <a href="viewer.html#/md/knowledge/SharedModules.md">shared modules</a>.',
      SHARED_NOTE].join(NL)
  });
}

// ── Level 3: TipsLadderManager 4.5 ──────────────────────────────────────────
function level3TipsLadderManagerRender() {
  const S = f => V('TipsLadderManager/knowledge/' + f);
  const procs = [
    { id: '4.5.1', name: ['Render', 'ladder table'], href: S('4.5.1_Render_Ladder_Table.md'), out: { '4.5.2': ['ladder table'] } },
    { id: '4.5.2', name: ['Show drill', 'popups'], href: S('4.5.2_Show_Drill_Popups.md'), out: {} },
    { id: '4.5.3', name: ['Show trade', 'ticket'], href: S('4.5.3_Show_Trade_Ticket.md'), out: {} },
    { id: '4.5.4', name: ['Show cash flow', 'calendar'], href: S('4.5.4_Show_Cash_Flow_Calendar.md'), out: {} },
    { id: '4.5.5', name: ['Export', 'ladder table'], href: S('4.5.5_Export_Ladder_Table.md'), out: {} },
    { id: '4.5.6', name: ['Export holdings', 'and DARA plan'], href: S('4.5.6_Export_Holdings_And_DARA_Plan.md'), out: {} },
  ];
  const PR = 56, W = 1500, H = 1060;
  const SM = sharedModules('tlm-render');
  const px = { '4.5.1': 420, '4.5.2': 1220, '4.5.3': 420, '4.5.4': 420, '4.5.5': 420, '4.5.6': 420 };
  const py = { '4.5.1': 150, '4.5.2': 150, '4.5.3': 400, '4.5.4': 650, '4.5.5': 800, '4.5.6': 940 };
  const OBS = [...Object.keys(px).map(id => ({ x: px[id], y: py[id], r: PR })), ...SM.obstacles];
  const LBL = [];
  const [vx, vy, vw, vh] = SM.viewBox(W, H);
  const P = [`<svg viewBox="${vx} ${vy} ${vw} ${vh}" role="img" aria-label="Level 3: TipsLadderManager 4.5, drawing the result of the mode on screen as a ladder table, popups, a trade ticket and a cash flow calendar, and writing it out, plus the shared modules its processes call.">`, marker()];
  const inFlow = (id, y, label) => {
    const [x2, y2] = toCircle(60, y, px[id], py[id], PR);
    P.push(flow(60, y, x2, y2, { obstacles: OBS.filter(o => !(o.x === px[id] && o.y === py[id])) }));
    P.push(labelAt(66, y - 6, label));
  };
  inFlow('4.5.1', 60, 'build result  ←  4.3');
  inFlow('4.5.1', 105, 'before-state preview  ←  4.4');
  inFlow('4.5.1', 150, 'rebalance result  ←  4.4');
  inFlow('4.5.1', 195, 'view selections  ←  User');
  inFlow('4.5.3', 340, 'build result  ←  4.3');
  inFlow('4.5.3', 385, 'rebalance result  ←  4.4');
  inFlow('4.5.3', 430, 'TIPS market data  ←  4.1');
  inFlow('4.5.4', 540, 'holdings  ←  4.2');
  inFlow('4.5.4', 585, 'rebalance result  ←  4.4');
  inFlow('4.5.4', 630, 'TIPS market data  ←  4.1');
  inFlow('4.5.4', 675, 'daily Ref CPI  ←  4.1');
  inFlow('4.5.4', 720, 'bond holidays  ←  4.1');
  inFlow('4.5.5', 765, 'build result  ←  4.3');
  inFlow('4.5.5', 805, 'rebalance result  ←  4.4');
  inFlow('4.5.6', 890, 'build result  ←  4.3');
  inFlow('4.5.6', 925, 'rebalance result  ←  4.4');
  inFlow('4.5.6', 960, 'per-year DARA  ←  4.2');
  inFlow('4.5.6', 995, 'construction parameters  ←  4.2');
  P.push(internalFlows(procs, px, py, PR, OBS, LBL));
  SM.flows(P, px, py, PR, OBS);
  const outFlow = (id, y, label) => {
    const [ox, oy] = fromCircle(px[id], py[id], PR, W - 12, y);
    P.push(flow(ox, oy, W - 12, y, { obstacles: OBS.filter(o => !(o.x === px[id] && o.y === py[id])) }));
    P.push(labelAt(W - 16, y - 6, label, 'end'));
  };
  outFlow('4.5.1', 130, 'ladder table  →  User');
  outFlow('4.5.1', 80, 'ladder parameters  →  4.3 and 4.4');
  outFlow('4.5.5', 800, 'ladder export  →  User');
  outFlow('4.5.6', 940, 'ladder export  →  User');
  outFlow('4.5.3', 400, 'trade ticket  →  User');
  outFlow('4.5.4', 650, 'cash flow calendar  →  User');
  procs.forEach(p => P.push(procShape(px[p.id], py[p.id], PR, p.href, p.id, p.name)));
  SM.shapes(P);
  P.push('</svg>');

  return page({
    title: 'TipsLadderManager 4.5 — Level 3', h1: 'Level 3 &mdash; TipsLadderManager 4.5 Render and export', maxWidth: vw,
    up: 'DFD_LEVEL2_TIPSLADDERMANAGER.html', upLabel: 'Level 2 — TipsLadderManager', svg: P.join(NL),
    notes: ['  4.5.2, 4.5.3 and 4.5.4 each show a popup or a modal, so each calls the shared modules drill.js, popup.js and modal.js.', SHARED_NOTE,
      '  The popups, the trade ticket and the cash flow calendar end at the user, as do the Ladder Table and the exports.'].join(NL)
  });
}

// ── Level 3: TipsLadderManager 4.1 ──────────────────────────────────────────
function level3TipsLadderManagerLoadMarketData() {
  const stores = [
    { id: 'quotes', name: 'Market quotes', href: DS('s7') },
    { id: 'tipsref', name: 'TIPS reference data', href: DS('s2') },
    { id: 'refcpi', name: 'Ref CPI', href: DS('s3') },
    { id: 'yc', name: 'Yield curves', href: DS('s13') },
    { id: 'hol', name: 'Bond holidays', href: DS('s16') },
  ];
  const S = a => V('TipsLadderManager/knowledge/4.1_Load_Market_Data.md' + (a ? '#' + a : ''));
  const procs = [
    { id: '4.1.1', name: ['Fetch and parse', 'market quotes'], href: S('fetch-and-parse-market-quotes'),
      out: { '4.1.4': ['TIPS yields'] } },
    { id: '4.1.3', name: ['Fetch auxiliary', 'TIPS data'], href: S('fetch-auxiliary-tips-data'),
      out: { '4.1.1': ['TIPS reference data', 'bond holidays'], '4.1.4': ['SA yields'] } },
    { id: '4.1.4', name: ['Build TIPS', 'market data'], href: S('build-tips-market-data'), calls: [], out: {} },
  ];
  const SX = 40, SW = 210, PR = 62, W = 1420, H = 760;
  const SM = sharedModules('tlm-load');
  const sy = i => 100 + i * 150;
  const px = { '4.1.3': 460, '4.1.1': 460, '4.1.4': 980 };
  const py = { '4.1.3': 500, '4.1.1': 200, '4.1.4': 350 };
  const OBS = [...procs.map(q => ({ x: px[q.id], y: py[q.id], r: PR })), ...SM.obstacles];
  const LBL = [];
  const [vx, vy, vw, vh] = SM.viewBox(W, H);
  const P = [`<svg viewBox="${vx} ${vy} ${vw} ${vh}" role="img" aria-label="Level 3: TipsLadderManager 4.1, fetching market quotes and the auxiliary TIPS data they need, then building TIPS market data, plus the shared modules each calls into.">`, marker()];
  const sIdx = Object.fromEntries(stores.map((s, i) => [s.id, i]));
  procs.forEach(p => readsOf(p.id, stores).concat(p.also || []).forEach(id => {
    const y = sy(sIdx[id]), [x2, y2] = toCircle(SX + SW + 5, y, px[p.id], py[p.id], PR);
    P.push(flow(SX + SW + 5, y, x2, y2, { obstacles: OBS }));
  }));
  P.push(internalFlows(procs, px, py, PR, OBS, LBL));
  SM.flows(P, px, py, PR, OBS);
  // 4.1's own output at Level 2: TIPS market data, leaving 4.1.4 for the rest of the app.
  const [ox, oy] = fromCircle(px['4.1.4'], py['4.1.4'], PR, W - 12, py['4.1.4']);
  P.push(flow(ox, oy, W - 12, py['4.1.4'], { obstacles: OBS.filter(o => !(o.x === px['4.1.4'] && o.y === py['4.1.4'])) }));
  P.push(labelAt(W - 16, py['4.1.4'] - 8, 'TIPS market data  →  4.2 through 4.4', 'end'));
  // Ref CPI and Bond Holidays pass through 4.1.3 to the rest of the app directly, for use
  // elsewhere in the app -- Ref CPI is read by nothing inside 4.1 itself.
  const [rx, ry] = fromCircle(px['4.1.3'], py['4.1.3'], PR, W - 12, py['4.1.3'] + 20);
  P.push(flow(rx, ry, W - 12, py['4.1.3'] + 20, { obstacles: OBS.filter(o => !(o.x === px['4.1.3'] && o.y === py['4.1.3'])) }));
  P.push(labelAt(W - 16, py['4.1.3'] + 12, 'Ref CPI  →  rest of app', 'end'));
  const [bx, by] = fromCircle(px['4.1.3'], py['4.1.3'], PR, W - 12, py['4.1.3'] + 60);
  P.push(flow(bx, by, W - 12, py['4.1.3'] + 60, { obstacles: OBS.filter(o => !(o.x === px['4.1.3'] && o.y === py['4.1.3'])) }));
  P.push(labelAt(W - 16, py['4.1.3'] + 52, 'bond holidays  →  rest of app', 'end'));
  stores.forEach((s, i) => P.push(storeShape(SX, sy(i), SW, s.href, s.name)));
  procs.forEach(p => P.push(procShape(px[p.id], py[p.id], PR, p.href, p.id, p.name)));
  SM.shapes(P);
  P.push('</svg>');

  return page({
    title: 'TipsLadderManager 4.1 — Level 3', h1: 'Level 3 &mdash; TipsLadderManager 4.1 Load market data', maxWidth: vw,
    up: 'DFD_LEVEL2_TIPSLADDERMANAGER.html', upLabel: 'Level 2 — TipsLadderManager', svg: P.join(NL),
    notes: ['  4.1.2 Fetch and parse FedInvest prices is specified but not drawn: a real, dormant code path, never selected in production, so it is not part of this diagram\'s active flow — see the spec\'s own note.',
      SHARED_NOTE,
      '  See <a href="viewer.html#/md/knowledge/DFD_Worklist.md">DFD_Worklist.md</a> item 27 for what this pass found and logged.'].join(NL)
  });
}

// ── Level 3: TipsLadderManager 4.2 ──────────────────────────────────────────
function level3TipsLadderManagerImport() {
  const S = a => V('TipsLadderManager/knowledge/4.2_Import_Holdings_And_DARA_Plan.md' + (a ? '#' + a : ''));
  const procs = [
    { id: '4.2.1', name: ['Detect and parse', 'holdings file'], href: S('detect-and-parse-holdings-file'), out: {} },
    { id: '4.2.2', name: ['Parse DARA plan', 'and parameters'], href: S('parse-dara-plan-and-parameters'), out: {} },
  ];
  const PR = 62, UX = 60, UW = 145, W = 1180, H = 560;
  const px = { '4.2.1': 480, '4.2.2': 480 };
  const py = { '4.2.1': 190, '4.2.2': 400 };
  const OBS = procs.map(q => ({ x: px[q.id], y: py[q.id], r: PR }));
  const P = [`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Level 3: TipsLadderManager 4.2, two independent processes -- one for a Holdings File's CUSIP rows, one for a DARA Plan File or a trailing DARA block.">`, marker()];

  // TIPS market data arrives from 4.1, drawn against its own diagram, the same edge-arrival
  // convention 3.7's Level 3 uses for input produced by a sibling process.
  const [tx, ty] = toCircle(UX + UW + 60, 90, px['4.2.1'], py['4.2.1'], PR);
  P.push(flow(UX + UW + 60, 90, tx, ty, { obstacles: OBS.filter(o => !(o.x === px['4.2.1'] && o.y === py['4.2.1'])) }));
  P.push(labelAt(UX + UW + 64, 74, 'TIPS market data  ←  4.1'));

  // Two distinct uploads, from two distinct Import-menu items, not one undifferentiated file:
  // a Holdings File (the **Holdings** item) is always read by 4.2.1, and by 4.2.2 too when it's
  // one this app exported (trailing #fundedYear,dara block); a DARA Plan File (the **DARA Plan**
  // item) is a standalone upload 4.2.1 never sees. 4.2.2 reads from whichever the user picked.
  const [h1x, h1y] = toCircle(UX + UW + 5, py['4.2.1'] + 10, px['4.2.1'], py['4.2.1'], PR);
  P.push(flow(UX + UW + 5, py['4.2.1'] + 10, h1x, h1y, { obstacles: OBS.filter(o => !(o.x === px['4.2.1'] && o.y === py['4.2.1'])) }));
  P.push(labelAt(UX + UW + 12, py['4.2.1'] + 24, 'Holdings File'));
  const [h2x, h2y] = toCircle(UX + UW + 5, py['4.2.2'] - 15, px['4.2.2'], py['4.2.2'], PR);
  P.push(flow(UX + UW + 5, py['4.2.2'] - 15, h2x, h2y, { obstacles: OBS.filter(o => !(o.x === px['4.2.2'] && o.y === py['4.2.2'])) }));
  P.push(labelAt(UX + UW + 12, py['4.2.2'] - 24, 'Holdings File'));
  const [d2x, d2y] = toCircle(UX + UW + 5, py['4.2.2'] + 20, px['4.2.2'], py['4.2.2'], PR);
  P.push(flow(UX + UW + 5, py['4.2.2'] + 20, d2x, d2y, { obstacles: OBS.filter(o => !(o.x === px['4.2.2'] && o.y === py['4.2.2'])) }));
  P.push(labelAt(UX + UW + 12, py['4.2.2'] + 34, 'DARA Plan File'));
  const midY = (py['4.2.1'] + py['4.2.2']) / 2;
  P.push(`  <g class="entity"><rect x="${UX}" y="${midY - 130}" width="${UW}" height="260" rx="3"/><text class="e-name" x="${UX + UW / 2}" y="${midY + 5}">User</text></g>`);

  // Each process's own output leaves at the right edge for whichever Level 2 sibling
  // consumes it, the same convention 3.1's Level 3 uses for its own four outputs.
  const out1 = fromCircle(px['4.2.1'], py['4.2.1'], PR, W - 12, py['4.2.1']);
  P.push(flow(out1[0], out1[1], W - 12, py['4.2.1'], { obstacles: OBS.filter(o => !(o.x === px['4.2.1'] && o.y === py['4.2.1'])) }));
  P.push(labelAt(W - 16, py['4.2.1'] - 8, 'holdings  →  4.4', 'end'));
  const out2 = fromCircle(px['4.2.2'], py['4.2.2'], PR, W - 12, py['4.2.2']);
  P.push(flow(out2[0], out2[1], W - 12, py['4.2.2'], { obstacles: OBS.filter(o => !(o.x === px['4.2.2'] && o.y === py['4.2.2'])) }));
  P.push(labelAt(W - 16, py['4.2.2'] - 8, 'DARA plan  →  4.3 and 4.4', 'end'));

  procs.forEach(p => P.push(procShape(px[p.id], py[p.id], PR, p.href, p.id, p.name)));
  P.push('</svg>');

  return page({
    title: 'TipsLadderManager 4.2 — Level 3', h1: 'Level 3 &mdash; TipsLadderManager 4.2 Import holdings and DARA plan', maxWidth: W,
    up: 'DFD_LEVEL2_TIPSLADDERMANAGER.html', upLabel: 'Level 2 — TipsLadderManager', svg: P.join(NL),
    notes: ['  Renamed from the Level 2 draft\'s "Import holdings": two distinct uploads (Holdings File, DARA Plan File), not one undifferentiated file.',
      '  See <a href="viewer.html#/md/knowledge/DFD_Worklist.md">DFD_Worklist.md</a> item 27 for what this pass found and logged, including a real code duplicate.'].join(NL)
  });
}

// ── Level 3: TipsLadderManager 4.3 ──────────────────────────────────────────
function level3TipsLadderManagerBuild() {
  const S = a => V('TipsLadderManager/knowledge/4.3_Build_Ladder.md' + (a ? '#' + a : ''));
  const M = a => V('knowledge/SharedModules.md' + (a ? '#' + a : ''));
  const procs = [
    { id: '4.3.1', name: ['Resolve per-', 'year DARA'], href: S('resolve-per-year-dara'), out: { '4.3.2': ['per-year DARA'] } },
    { id: '4.3.2', name: ['Build the', 'ladder'], href: S('build-the-ladder'), out: {} },
  ];
  const PR = 62, UX = 60, UW = 145, W = 1180, H = 480;
  const SM = sharedModules('tlm-build');
  const px = { '4.3.1': 420, '4.3.2': 420 };
  const py = { '4.3.1': 190, '4.3.2': 360 };
  const OBS = [...Object.keys(px).map(id => ({ x: px[id], y: py[id], r: PR })), ...SM.obstacles];
  const LBL = [];
  const [vx, vy, vw, vh] = SM.viewBox(W, H);
  const P = [`<svg viewBox="${vx} ${vy} ${vw} ${vh}" role="img" aria-label="Level 3: TipsLadderManager 4.3, resolving the ladder's per-year DARA then building it against the shared sizing engine, plus the shared modules each process calls.">`, marker()];

  const [tx, ty] = toCircle(UX + UW + 60, 80, px['4.3.1'], py['4.3.1'], PR);
  P.push(flow(UX + UW + 60, 80, tx, ty, { obstacles: OBS.filter(o => !(o.x === px['4.3.1'] && o.y === py['4.3.1'])) }));
  P.push(labelAt(UX + UW + 64, 64, 'TIPS market data  ←  4.1'));
  const [dx, dy] = toCircle(UX + UW + 60, 120, px['4.3.1'], py['4.3.1'], PR);
  P.push(flow(UX + UW + 60, 120, dx, dy, { obstacles: OBS.filter(o => !(o.x === px['4.3.1'] && o.y === py['4.3.1'])) }));
  P.push(labelAt(UX + UW + 64, 136, 'DARA plan  ←  4.2'));

  const [ux1, uy1] = toCircle(UX + UW + 5, py['4.3.1'], px['4.3.1'], py['4.3.1'], PR);
  P.push(flow(UX + UW + 5, py['4.3.1'], ux1, uy1, { obstacles: OBS.filter(o => !(o.x === px['4.3.1'] && o.y === py['4.3.1'])) }));
  P.push(labelAt(UX + UW + 12, py['4.3.1'] - 8, 'ladder parameters'));
  P.push(`  <g class="entity"><rect x="${UX}" y="${py['4.3.1'] - 90}" width="${UW}" height="180" rx="3"/><text class="e-name" x="${UX + UW / 2}" y="${py['4.3.1'] + 95}">User</text></g>`);

  P.push(internalFlows(procs, px, py, PR, OBS, LBL));
  SM.flows(P, px, py, PR, OBS);

  const [ox, oy] = fromCircle(px['4.3.2'], py['4.3.2'], PR, W - 12, py['4.3.2']);
  P.push(flow(ox, oy, W - 12, py['4.3.2'], { obstacles: OBS.filter(o => !(o.x === px['4.3.2'] && o.y === py['4.3.2'])) }));
  P.push(labelAt(W - 16, py['4.3.2'] - 8, 'build result  →  4.5', 'end'));

  procs.forEach(p => P.push(procShape(px[p.id], py[p.id], PR, p.href, p.id, p.name)));
  SM.shapes(P);
  P.push('</svg>');

  return page({
    title: 'TipsLadderManager 4.3 — Level 3', h1: 'Level 3 &mdash; TipsLadderManager 4.3 Build ladder', maxWidth: vw,
    up: 'DFD_LEVEL2_TIPSLADDERMANAGER.html', upLabel: 'Level 2 — TipsLadderManager', svg: P.join(NL),
    notes: ['  M5 (ladder-core.js) is specified in <a href="' + M('m5') + '">SharedModules.md</a>, and the rules it applies in 2.0 TIPS Ladders.',
      '  Built in tandem with 4.4 Rebalance ladder, since both call the same shared sizing engine (ladder-core.js, M5) rather than each carrying its own copy.',
      SHARED_NOTE].join(NL)
  });
}

// ── Level 3: TipsLadderManager 4.4 ──────────────────────────────────────────
function level3TipsLadderManagerRebalance() {
  const S = a => V('TipsLadderManager/knowledge/4.4_Rebalance_Ladder.md' + (a ? '#' + a : ''));
  const procs = [
    { id: '4.4.1', name: ['Derive per-year', 'DARA from', 'holdings or', 'DARA plan'], href: S('derive-per-year-dara-from-holdings-or-dara-plan'), out: { '4.4.3': ['per-year DARA'] } },
    { id: '4.4.2', name: ['Preview before-', 'state'], href: S('preview-before-state'), out: {} },
    { id: '4.4.3', name: ['Rebalance the', 'ladder'], href: S('rebalance-the-ladder'), out: {} },
  ];
  const PR = 62, UX = 60, UW = 145, W = 1180, H = 820;
  const SM = sharedModules('tlm-rebalance');
  const px = { '4.4.1': 400, '4.4.2': 680, '4.4.3': 400 };
  const py = { '4.4.1': 150, '4.4.2': 330, '4.4.3': 500 };
  const OBS = [...Object.keys(px).map(id => ({ x: px[id], y: py[id], r: PR })), ...SM.obstacles];
  const LBL = [];
  const [vx, vy, vw, vh] = SM.viewBox(W, H);
  const P = [`<svg viewBox="${vx} ${vy} ${vw} ${vh}" role="img" aria-label="Level 3: TipsLadderManager 4.4, deriving per-year DARA and a before-state preview from holdings, then rebalancing against the shared sizing engine, plus the shared modules each process calls.">`, marker()];

  const [tx, ty] = toCircle(UX + UW + 60, 60, px['4.4.1'], py['4.4.1'], PR);
  P.push(flow(UX + UW + 60, 60, tx, ty, { obstacles: OBS.filter(o => !(o.x === px['4.4.1'] && o.y === py['4.4.1'])) }));
  P.push(labelAt(UX + UW + 64, 44, 'TIPS market data  ←  4.1'));

  const [hx, hy] = toCircle(UX + UW + 5, py['4.4.1'] + 20, px['4.4.1'], py['4.4.1'], PR);
  P.push(flow(UX + UW + 5, py['4.4.1'] + 20, hx, hy, { obstacles: OBS.filter(o => !(o.x === px['4.4.1'] && o.y === py['4.4.1'])) }));
  P.push(labelAt(UX + UW + 12, py['4.4.1'] + 48, 'holdings  ←  4.2'));
  const [d1x, d1y] = toCircle(UX + UW + 5, py['4.4.1'] - 15, px['4.4.1'], py['4.4.1'], PR);
  P.push(flow(UX + UW + 5, py['4.4.1'] - 15, d1x, d1y, { obstacles: OBS.filter(o => !(o.x === px['4.4.1'] && o.y === py['4.4.1'])) }));
  P.push(labelAt(UX + UW + 12, py['4.4.1'] - 22, 'DARA plan  ←  4.2'));
  const [h2x, h2y] = toCircle(UX + UW + 5, py['4.4.2'], px['4.4.2'], py['4.4.2'], PR);
  P.push(flow(UX + UW + 5, py['4.4.2'], h2x, h2y, { obstacles: OBS.filter(o => !(o.x === px['4.4.2'] && o.y === py['4.4.2'])) }));
  P.push(labelAt(UX + UW + 12, py['4.4.2'] - 8, 'holdings  ←  4.2'));

  const [ux3, uy3] = toCircle(UX + UW + 5, py['4.4.3'], px['4.4.3'], py['4.4.3'], PR);
  P.push(flow(UX + UW + 5, py['4.4.3'], ux3, uy3, { obstacles: OBS.filter(o => !(o.x === px['4.4.3'] && o.y === py['4.4.3'])) }));
  P.push(labelAt(UX + UW + 12, py['4.4.3'] - 8, 'ladder parameters'));
  P.push(`  <g class="entity"><rect x="${UX}" y="${py['4.4.1'] - 90}" width="${UW}" height="${py['4.4.3'] - py['4.4.1'] + 180}" rx="3"/><text class="e-name" x="${UX + UW / 2}" y="${(py['4.4.1'] + py['4.4.3']) / 2 + 5}">User</text></g>`);

  P.push(internalFlows(procs, px, py, PR, OBS, LBL));
  SM.flows(P, px, py, PR, OBS);

  const [ox, oy] = fromCircle(px['4.4.3'], py['4.4.3'], PR, W - 12, py['4.4.3']);
  P.push(flow(ox, oy, W - 12, py['4.4.3'], { obstacles: OBS.filter(o => !(o.x === px['4.4.3'] && o.y === py['4.4.3'])) }));
  P.push(labelAt(W - 16, py['4.4.3'] - 8, 'rebalance result  →  4.5', 'end'));
  const [o2x, o2y] = fromCircle(px['4.4.2'], py['4.4.2'], PR, W - 12, py['4.4.2']);
  P.push(flow(o2x, o2y, W - 12, py['4.4.2'], { obstacles: OBS.filter(o => !(o.x === px['4.4.2'] && o.y === py['4.4.2'])) }));
  P.push(labelAt(W - 16, py['4.4.2'] - 8, 'before-state preview  →  4.5', 'end'));

  procs.forEach(p => P.push(procShape(px[p.id], py[p.id], PR, p.href, p.id, p.name)));
  SM.shapes(P);
  P.push('</svg>');

  return page({
    title: 'TipsLadderManager 4.4 — Level 3', h1: 'Level 3 &mdash; TipsLadderManager 4.4 Rebalance ladder', maxWidth: vw,
    up: 'DFD_LEVEL2_TIPSLADDERMANAGER.html', upLabel: 'Level 2 — TipsLadderManager', svg: P.join(NL),
    notes: ['  4.4.1 and 4.4.2 both run at file-load time, independently of each other and of Run; 4.4.3 runs only on Rebalance Ladder.',
      '  Built in tandem with 4.3 Build ladder, since both call the same shared sizing engine (ladder-core.js, M5) rather than each carrying its own copy.',
      SHARED_NOTE].join(NL)
  });
}

// ── emit ────────────────────────────────────────────────────────────────────
// ── Level 2: Treasury Auctions ──────────────────────────────────────────────
const KTA = 'TreasuryAuctions/knowledge/';
function level2TreasuryAuctions() {
  const stores = [
    { id: 'auctions', name: 'Auction results', href: DS('s5') },
    { id: 'fiscal', entity: true, name: ['FiscalData'], href: DD + 'e3' },
    { id: 'tent', name: 'Tentative auction schedule', href: DS('s9') },
  ];
  const procs = [
    { id: '5.1', name: ['Load', 'auction data'], href: V(KTA + '5.1_Load_Auction_Data.md'),
      out: { '5.2': ['auction results'], '5.3': ['upcoming auctions', 'auction results', 'tentative auction schedule'], '5.4': ['tentative auction schedule'] } },
    { id: '5.2', name: ['Render', 'Historical', 'Auctions'], href: V(KTA + '5.2_Render_Historical_Auctions.md'), out: {} },
    { id: '5.3', name: ['Render', 'Upcoming', 'Auctions'], href: V(KTA + '5.3_Render_Upcoming_Auctions.md'), out: {} },
    { id: '5.4', name: ['Render', 'Tentative', 'Schedule'], href: V(KTA + '5.4_Render_Tentative_Schedule.md'), out: {} },
  ];
  const SX = 40, SW = 215, EH = 52, PR = 58, UX = 1190, UW = 145;
  const sy = i => 170 + i * 145;
  const px = { '5.1': 520, '5.2': 920, '5.3': 920, '5.4': 920 };
  const py = { '5.1': 315, '5.2': 170, '5.3': 400, '5.4': 630 };
  const H = 800, W = 1360;
  const SM = sharedModules('auctions');
  const OBS = [...procs.map(q => ({ x: px[q.id], y: py[q.id], r: PR })), ...SM.obstacles];
  const LBL = [];
  const [vx, vy, vw, vh] = SM.viewBox(W, H);
  const P = [`<svg viewBox="${vx} ${vy} ${vw} ${vh}" role="img" aria-label="Level 2 for Treasury Auctions: four processes reading two data stores and one external entity directly. No process writes a data store. Amber circles are the shared modules its processes call.">`, marker()];
  const sIdx = Object.fromEntries(stores.map((s, i) => [s.id, i]));
  procs.forEach(p => readsOf(p.id, stores).concat(p.also || []).forEach(id => {
    const y = sy(sIdx[id]), [x2, y2] = toCircle(SX + SW + 5, y, px[p.id], py[p.id], PR);
    P.push(flow(SX + SW + 5, y, x2, y2, { obstacles: OBS }));
  }));
  // FiscalData is drawn as a box, in the column of the stores, as Yields Monitor draws CNBC:
  // no acquisition job stands between it and the app. See DFD_Worklist.md §4.0.
  const fy = sy(sIdx.fiscal);
  const [f2, f3] = toCircle(SX + SW + 5, fy, px['5.1'], py['5.1'], PR);
  P.push(flow(SX + SW + 5, fy, f2, f3, { obstacles: OBS.filter(o => !(o.x === px['5.1'] && o.y === py['5.1'])) }));
  P.push(labelAt(SX + SW + 40, fy - 10, 'upcoming auctions'));
  P.push(internalFlows(procs, px, py, PR, OBS, LBL));
  ['5.2', '5.3', '5.4'].forEach(id => {
    P.push(flow(px[id] + PR + 3, py[id], UX - 5, py[id], { obstacles: OBS.filter(o => !(o.x === px[id] && o.y === py[id])) }));
  });
  P.push(labelAt((px['5.2'] + PR + UX) / 2, py['5.2'] - 14, 'charts and tables', 'middle'));
  ['5.2', '5.4'].forEach(id => {
    P.push(flow(UX - 5, py[id] + 34, px[id] + PR + 3, py[id] + 20, { obstacles: OBS.filter(o => !(o.x === px[id] && o.y === py[id])) }));
    P.push(labelAt((px[id] + PR + UX) / 2, py[id] + 52, 'view selections', 'middle'));
  });
  P.push(`  <g class="entity"><rect x="${UX}" y="100" width="${UW}" height="${H - 180}" rx="3"/><text class="e-name" x="${UX + UW / 2}" y="${H / 2}">User</text></g>`);
  SM.flows(P, px, py, PR, OBS);
  stores.forEach((s, i) => P.push(s.entity ? entityShape(SX, sy(i), SW, EH, s.href, s.name) : storeShape(SX, sy(i), SW, s.href, s.name)));
  procs.forEach(p => P.push(procShape(px[p.id], py[p.id], PR, p.href, p.id, p.name)));
  SM.shapes(P);
  P.push('</svg>');

  return page({
    title: 'Treasury Auctions — Level 2', h1: 'Level 2 &mdash; Treasury Auctions', maxWidth: vw,
    up: 'DFD_LEVEL1.html', upLabel: 'Level 1',
    svg: P.join(NL),
    notes: ['  <b>No process here writes a data store.</b> Every flow ends at 5.2, 5.3 or 5.4 and is gone when the page closes.',
      '  <a href="viewer.html#/md/knowledge/DATA_DICTIONARY.md#e3">FiscalData (E3)</a> is drawn as a box, in the store column: the app reads its <a href="viewer.html#/md/knowledge/DATA_DICTIONARY.md#upcoming-auctions">upcoming auctions</a> live, with no acquisition job between (see <a href="viewer.html#/md/knowledge/DFD_Worklist.md">DFD_Worklist.md</a> &sect;4.0).',
      '  5.3 reads the auction results and the tentative auction schedule from 5.1 to flag an upcoming auction as a TIPS auction.',
      '  5.4 applies the typed filters and the sort that <a href="viewer.html#/md/TreasuryAuctions/knowledge/5.2_Render_Historical_Auctions.md">5.2 Render Historical Auctions</a> specifies.',
      SHARED_NOTE].join(NL)
  });
}

// ── Level 2: Fund Holdings ──────────────────────────────────────────────────
const KFH = 'FundHoldings/knowledge/';
function level2FundHoldings() {
  const stores = [{ id: 'funds', name: 'Fund holdings', href: DS('s11') }];
  const procs = [
    { id: '9.1', name: ['Load fund', 'holdings'], href: V(KFH + '9.1_Load_Fund_Holdings.md'), out: { '9.2': ['fund holdings'] } },
    { id: '9.2', name: ['Render fund', 'holdings'], href: V(KFH + '9.2_Render_Fund_Holdings.md'), out: {} },
  ];
  const SX = 40, SW = 215, PR = 58, UX = 1190, UW = 145;
  const sy = () => 400;
  const px = { '9.1': 520, '9.2': 920 };
  const py = { '9.1': 400, '9.2': 400 };
  const H = 800, W = 1360;
  const SM = sharedModules('fund');
  const OBS = [...procs.map(q => ({ x: px[q.id], y: py[q.id], r: PR })), ...SM.obstacles];
  const LBL = [];
  const [vx, vy, vw, vh] = SM.viewBox(W, H);
  const P = [`<svg viewBox="${vx} ${vy} ${vw} ${vh}" role="img" aria-label="Level 2 for Fund Holdings: two processes reading one data store. No process writes a data store. Amber circles are the shared modules its processes call.">`, marker()];
  procs.forEach(p => readsOf(p.id, stores).forEach(() => {
    const [x2, y2] = toCircle(SX + SW + 5, sy(), px[p.id], py[p.id], PR);
    P.push(flow(SX + SW + 5, sy(), x2, y2, { obstacles: OBS }));
  }));
  P.push(internalFlows(procs, px, py, PR, OBS, LBL));
  const others = id => OBS.filter(o => !(o.x === px[id] && o.y === py[id]));
  P.push(flow(px['9.2'] + PR + 3, py['9.2'], UX - 5, py['9.2'], { obstacles: others('9.2') }));
  P.push(labelAt((px['9.2'] + PR + UX) / 2, py['9.2'] - 14, 'charts and tables', 'middle'));
  P.push(flow(px['9.1'] + 40, py['9.1'] - PR + 6, UX - 5, 210, { obstacles: others('9.1') }));
  P.push(labelAt(820, 232, 'charts and tables', 'middle'));
  P.push(flow(UX - 5, py['9.2'] + 40, px['9.2'] + PR + 3, py['9.2'] + 20, { obstacles: others('9.2') }));
  P.push(labelAt((px['9.2'] + PR + UX) / 2, py['9.2'] + 62, 'view selections', 'middle'));
  P.push(flow(UX - 5, 640, px['9.1'] + 30, py['9.1'] + PR - 6, { obstacles: others('9.1') }));
  P.push(labelAt(820, 600, 'view selections', 'middle'));
  P.push(`  <g class="entity"><rect x="${UX}" y="100" width="${UW}" height="${H - 180}" rx="3"/><text class="e-name" x="${UX + UW / 2}" y="${H / 2}">User</text></g>`);
  SM.flows(P, px, py, PR, OBS);
  stores.forEach(s => P.push(storeShape(SX, sy(), SW, s.href, s.name)));
  procs.forEach(p => P.push(procShape(px[p.id], py[p.id], PR, p.href, p.id, p.name)));
  SM.shapes(P);
  P.push('</svg>');

  return page({
    title: 'Fund Holdings — Level 2', h1: 'Level 2 &mdash; Fund Holdings', maxWidth: vw,
    up: 'DFD_LEVEL1.html', upLabel: 'Level 1',
    svg: P.join(NL),
    notes: ['  <b>No process here writes a data store.</b> Every flow ends at the user and is gone when the page closes.',
      '  <a href="viewer.html#/md/knowledge/1.14_Enrich_Fund_Holdings.md">1.14</a> writes <a href="viewer.html#/md/knowledge/DATA_DICTIONARY.md#s11">Fund holdings (S11)</a>; no process of this app reads an external source.',
      '  9.1 states the fund above the table, so it also sends <a href="viewer.html#/md/knowledge/DATA_DICTIONARY.md#charts-and-tables">charts and tables</a> to the user.',
      SHARED_NOTE].join(NL)
  });
}

// ── Level 2: CPI Explorer ───────────────────────────────────────────────────
const KCE = 'CpiExplorer/knowledge/';
function level2CpiExplorer() {
  const stores = [
    { id: 'cpihist', name: 'CPI', href: DS('s8') },
    { id: 'refcpi', name: 'Ref CPI', href: DS('s3') },
  ];
  const procs = [
    { id: '7.1', name: ['Load CPI', 'data'], href: V(KCE + '7.1_Load_CPI_Data.md'),
      out: { '7.2': ['monthly CPI-U', 'daily Ref CPI'], '7.3': ['monthly CPI-U', 'daily Ref CPI'] } },
    { id: '7.2', name: ['Calculate', 'CPI series'], href: V(KCE + '7.2_Calculate_CPI_Series.md'), out: { '7.3': ['CPI series'] } },
    { id: '7.3', name: ['Render CPI', 'chart'], href: V(KCE + '7.3_Render_CPI_Chart.md'), out: {} },
  ];
  const SX = 40, SW = 215, PR = 58, UX = 1190, UW = 145;
  const sy = i => 250 + i * 130;
  const px = { '7.1': 440, '7.2': 720, '7.3': 970 };
  const py = { '7.1': 315, '7.2': 520, '7.3': 315 };
  const H = 700, W = 1360;
  const SM = sharedModules('cpi');
  const OBS = [...procs.map(q => ({ x: px[q.id], y: py[q.id], r: PR })), ...SM.obstacles];
  const LBL = [];
  const [vx, vy, vw, vh] = SM.viewBox(W, H);
  const P = [`<svg viewBox="${vx} ${vy} ${vw} ${vh}" role="img" aria-label="Level 2 for CPI Explorer: three processes reading two data stores. No process writes a data store. Amber circles are the shared modules its processes call.">`, marker()];
  const sIdx = Object.fromEntries(stores.map((s, i) => [s.id, i]));
  procs.forEach(p => readsOf(p.id, stores).concat(p.also || []).forEach(id => {
    const y = sy(sIdx[id]), [x2, y2] = toCircle(SX + SW + 5, y, px[p.id], py[p.id], PR);
    P.push(flow(SX + SW + 5, y, x2, y2, { obstacles: OBS }));
  }));
  P.push(internalFlows(procs, px, py, PR, OBS, LBL));
  const others = id => OBS.filter(o => !(o.x === px[id] && o.y === py[id]));
  P.push(flow(px['7.3'] + PR + 3, py['7.3'], UX - 5, py['7.3'], { obstacles: others('7.3') }));
  P.push(labelAt((px['7.3'] + PR + UX) / 2, py['7.3'] - 14, 'charts and tables', 'middle'));
  P.push(flow(UX - 5, py['7.3'] + 70, px['7.3'] + PR - 6, py['7.3'] + 40, { obstacles: others('7.3') }));
  P.push(labelAt((px['7.3'] + PR + UX) / 2, py['7.3'] + 82, 'view selections', 'middle'));
  P.push(flow(UX - 5, py['7.2'], px['7.2'] + PR + 3, py['7.2'], { obstacles: others('7.2') }));
  P.push(labelAt((px['7.2'] + PR + UX) / 2, py['7.2'] - 12, 'view selections', 'middle'));
  P.push(flow(px['7.1'] + 20, py['7.1'] - PR + 4, UX - 5, 170, { obstacles: others('7.1') }));
  P.push(labelAt(800, 205, 'charts and tables', 'middle'));
  P.push(`  <g class="entity"><rect x="${UX}" y="100" width="${UW}" height="${H - 180}" rx="3"/><text class="e-name" x="${UX + UW / 2}" y="${H / 2}">User</text></g>`);
  SM.flows(P, px, py, PR, OBS);
  stores.forEach((s, i) => P.push(storeShape(SX, sy(i), SW, s.href, s.name)));
  procs.forEach(p => P.push(procShape(px[p.id], py[p.id], PR, p.href, p.id, p.name)));
  SM.shapes(P);
  P.push('</svg>');

  return page({
    title: 'CPI Explorer — Level 2', h1: 'Level 2 &mdash; CPI Explorer', maxWidth: vw,
    up: 'DFD_LEVEL1.html', upLabel: 'Level 1',
    svg: P.join(NL),
    notes: ['  <b>No process here writes a data store.</b> Every flow ends at the user and is gone when the page closes.',
      '  7.1 sends its rows to 7.3 as well as to 7.2: 7.3 bounds the date range by the extent of all three series. 7.1 also states the data status, as <a href="viewer.html#/md/knowledge/DATA_DICTIONARY.md#charts-and-tables">charts and tables</a>, to the user.',
      '  <a href="viewer.html#/md/knowledge/DATA_DICTIONARY.md#cpi-series">CPI series</a> is defined in the Data Dictionary &sect;6.6.',
      SHARED_NOTE].join(NL)
  });
}

// ── Level 2: TIPS Reference ─────────────────────────────────────────────────
const KTR = 'TipsReference/knowledge/';
function level2TipsReference() {
  const stores = [
    { id: 'tipsref', name: 'TIPS reference data', href: DS('s2') },
    { id: 'quotes', name: 'Market quotes', href: DS('s7') },
    { id: 'refcpi', name: 'Ref CPI', href: DS('s3') },
    { id: 'hol', name: 'Bond holidays', href: DS('s16') },
    { id: 'yc13', name: 'Yield curves', href: DS('s13') },
  ];
  const procs = [
    { id: '6.1', name: ['Load', 'TIPS data'], href: V(KTR + '6.1_Load_TIPS_Data.md'),
      out: { '6.2': ['TIPS reference rows', 'daily Ref CPI', 'bond holidays', 'settlement date'], '6.3': ['download date', 'settlement date'] } },
    { id: '6.2', name: ['Calculate', 'index ratios', 'and coupons'], href: V(KTR + '6.2_Calculate_Index_Ratios_And_Coupons.md'),
      out: { '6.3': ['TIPS reference rows'] } },
    { id: '6.3', name: ['Render', 'TIPS table'], href: V(KTR + '6.3_Render_TIPS_Table.md'), out: { '6.4': ['TIPS reference rows'] } },
    { id: '6.4', name: ['Export', 'TIPS table'], href: V(KTR + '6.4_Export_TIPS_Table.md'), out: {} },
  ];
  const SX = 40, SW = 215, PR = 58, UX = 1190, UW = 145;
  const sy = i => 160 + i * 130;
  const px = { '6.1': 450, '6.2': 740, '6.3': 960, '6.4': 960 };
  const py = { '6.1': 400, '6.2': 190, '6.3': 400, '6.4': 650 };
  const H = 800, W = 1360;
  const SM = sharedModules('tipsref');
  const OBS = [...procs.map(q => ({ x: px[q.id], y: py[q.id], r: PR })), ...SM.obstacles];
  const LBL = [];
  const [vx, vy, vw, vh] = SM.viewBox(W, H);
  const P = [`<svg viewBox="${vx} ${vy} ${vw} ${vh}" role="img" aria-label="Level 2 for TIPS Reference: four processes reading five data stores. No process writes a data store. Amber circles are the shared modules its processes call.">`, marker()];
  const sIdx = Object.fromEntries(stores.map((s, i) => [s.id, i]));
  procs.forEach(p => readsOf(p.id, stores).concat(p.also || []).forEach(id => {
    const y = sy(sIdx[id]), [x2, y2] = toCircle(SX + SW + 5, y, px[p.id], py[p.id], PR);
    P.push(flow(SX + SW + 5, y, x2, y2, { obstacles: OBS }));
  }));
  P.push(internalFlows(procs, px, py, PR, OBS, LBL));
  const others = id => OBS.filter(o => !(o.x === px[id] && o.y === py[id]));
  P.push(flow(UX - 5, py['6.2'] - 20, px['6.2'] + PR + 3, py['6.2'] - 20, { obstacles: others('6.2') }));
  P.push(labelAt((px['6.2'] + PR + UX) / 2, py['6.2'] - 28, 'view selections', 'middle'));
  P.push(flow(px['6.2'] + PR + 3, py['6.2'] + 22, UX - 5, py['6.2'] + 22, { obstacles: others('6.2') }));
  P.push(labelAt((px['6.2'] + PR + UX) / 2, py['6.2'] + 42, 'charts and tables', 'middle'));
  P.push(flow(px['6.3'] + PR + 3, py['6.3'] - 10, UX - 5, py['6.3'] - 10, { obstacles: others('6.3') }));
  P.push(labelAt((px['6.3'] + PR + UX) / 2, py['6.3'] - 24, 'charts and tables', 'middle'));
  P.push(flow(UX - 5, py['6.3'] + 36, px['6.3'] + PR + 3, py['6.3'] + 20, { obstacles: others('6.3') }));
  P.push(labelAt((px['6.3'] + PR + UX) / 2, py['6.3'] + 58, 'view selections', 'middle'));
  P.push(flow(px['6.4'] + PR + 3, py['6.4'], UX - 5, py['6.4'], { obstacles: others('6.4') }));
  P.push(labelAt((px['6.4'] + PR + UX) / 2, py['6.4'] - 14, 'TIPS reference rows', 'middle'));
  P.push(`  <g class="entity"><rect x="${UX}" y="100" width="${UW}" height="${H - 180}" rx="3"/><text class="e-name" x="${UX + UW / 2}" y="${H / 2}">User</text></g>`);
  SM.flows(P, px, py, PR, OBS);
  stores.forEach((s, i) => P.push(storeShape(SX, sy(i), SW, s.href, s.name)));
  procs.forEach(p => P.push(procShape(px[p.id], py[p.id], PR, p.href, p.id, p.name)));
  SM.shapes(P);
  P.push('</svg>');

  return page({
    title: 'TIPS Reference — Level 2', h1: 'Level 2 &mdash; TIPS Reference', maxWidth: vw,
    up: 'DFD_LEVEL1.html', upLabel: 'Level 1',
    svg: P.join(NL),
    notes: ['  <b>No process here writes a data store.</b> Every flow ends at the user and is gone when the page closes.',
      '  6.1 calls the function that <a href="DFD_LEVEL2_TIPSLADDERMANAGER.html">Ladder Manager</a> also calls to read market data, and reads the SA Yield of each TIPS from <a href="viewer.html#/md/knowledge/DATA_DICTIONARY.md#s13">Yield curves (S13)</a>.',
      '  6.4 writes the rows of the table to a csv file the user saves.',
      '  <a href="viewer.html#/md/knowledge/DATA_DICTIONARY.md#tips-reference-rows">TIPS reference rows</a> is defined in the Data Dictionary &sect;6.7.',
      SHARED_NOTE].join(NL)
  });
}

// ── Level 2: Portal Primer ──────────────────────────────────────────────────
const KPR = 'Primer/knowledge/';
function level2Primer() {
  const stores = [
    { id: 'deck', name: 'Deck content', href: DS('s21') },
    { id: 'fedinv', name: 'YieldsFromFedInvestPrices', href: DS('s1') },
    { id: 'tipsref', name: 'TIPS reference data', href: DS('s2') },
    { id: 'refcpi', name: 'Ref CPI', href: DS('s3') },
  ];
  const procs = [
    { id: '10.1', name: ['Load', 'deck'], href: V(KPR + '10.1_Load_Deck.md'), out: { '10.4': ['deck pages'] } },
    { id: '10.2', name: ['Load', 'market data'], href: V(KPR + '10.2_Load_Market_Data.md'),
      out: { '10.3': ['TIPS prices', 'Treasury prices', 'daily Ref CPI', 'TIPS reference data', 'settlement date'] } },
    { id: '10.3', name: ['Run', 'calculators'], href: V(KPR + '10.3_Run_Calculators.md'), out: {} },
    { id: '10.4', name: ['Render', 'deck pages'], href: V(KPR + '10.4_Render_Deck_Pages.md'), out: {} },
  ];
  const SX = 40, SW = 215, PR = 58, UX = 1190, UW = 145;
  const sy = i => [190, 380, 510, 640][i];
  const px = { '10.1': 460, '10.2': 460, '10.3': 920, '10.4': 920 };
  const py = { '10.1': 190, '10.2': 510, '10.3': 520, '10.4': 230 };
  const H = 800, W = 1360;
  const SM = sharedModules('primer');
  const OBS = [...procs.map(q => ({ x: px[q.id], y: py[q.id], r: PR })), ...SM.obstacles];
  const LBL = [];
  const [vx, vy, vw, vh] = SM.viewBox(W, H);
  const P = [`<svg viewBox="${vx} ${vy} ${vw} ${vh}" role="img" aria-label="Level 2 for Portal Primer: four processes reading three data stores and the deck content kept in the app. No process writes a data store. Amber circles are the shared modules its processes call.">`, marker()];
  const sIdx = Object.fromEntries(stores.map((s, i) => [s.id, i]));
  procs.forEach(p => readsOf(p.id, stores).concat(p.also || []).forEach(id => {
    const y = sy(sIdx[id]), [x2, y2] = toCircle(SX + SW + 5, y, px[p.id], py[p.id], PR);
    P.push(flow(SX + SW + 5, y, x2, y2, { obstacles: OBS }));
  }));
  P.push(internalFlows(procs, px, py, PR, OBS, LBL));
  const others = id => OBS.filter(o => !(o.x === px[id] && o.y === py[id]));
  ['10.3', '10.4'].forEach(id => {
    P.push(flow(px[id] + PR + 3, py[id] - 8, UX - 5, py[id] - 8, { obstacles: others(id) }));
    P.push(labelAt((px[id] + PR + UX) / 2, py[id] - 22, 'charts and tables', 'middle'));
    P.push(flow(UX - 5, py[id] + 34, px[id] + PR + 3, py[id] + 20, { obstacles: others(id) }));
    P.push(labelAt((px[id] + PR + UX) / 2, py[id] + 54, 'view selections', 'middle'));
  });
  P.push(flow(px['10.2'] + 40, py['10.2'] + PR - 6, UX - 5, 700, { obstacles: others('10.2') }));
  P.push(labelAt(820, 690, 'charts and tables', 'middle'));
  P.push(`  <g class="entity"><rect x="${UX}" y="100" width="${UW}" height="${H - 180}" rx="3"/><text class="e-name" x="${UX + UW / 2}" y="${H / 2}">User</text></g>`);
  SM.flows(P, px, py, PR, OBS);
  stores.forEach((s, i) => P.push(storeShape(SX, sy(i), SW, s.href, s.name)));
  procs.forEach(p => P.push(procShape(px[p.id], py[p.id], PR, p.href, p.id, p.name)));
  SM.shapes(P);
  P.push('</svg>');

  return page({
    title: 'Portal Primer — Level 2', h1: 'Level 2 &mdash; Portal Primer', maxWidth: vw,
    up: 'DFD_LEVEL1.html', upLabel: 'Level 1',
    svg: P.join(NL),
    notes: ['  <b>No process here writes a data store.</b> Every flow ends at the user and is gone when the page closes.',
      '  <a href="viewer.html#/md/knowledge/DATA_DICTIONARY.md#s21">Deck content (S21)</a> is a file held in the repository, not in R2; no job writes it.',
      '  10.2 also states its source line, as <a href="viewer.html#/md/knowledge/DATA_DICTIONARY.md#charts-and-tables">charts and tables</a>, to the user.',
      SHARED_NOTE].join(NL)
  });
}

// ── Level 2: Seasonal Adjustments ───────────────────────────────────────────
const KSA = 'SeasonalAdjustments/knowledge/';
function level2SeasonalAdjustments() {
  // The two snapshot files are held in the repository: no job writes them.
  const stores = [
    { id: 'ycsnap', name: 'Yield curves snapshot', href: DS('s22') },
    { id: 'rcpi', name: 'Ref CPI NSA and SA snapshot', href: DS('s23') },
  ];
  const procs = [
    { id: '11.1', name: ['Load', 'snapshot'], href: V(KSA + '11.1_Load_Snapshot.md'), out: { '11.2': ['SAO yields', 'SA factors'] } },
    { id: '11.2', name: ['Render', 'pages'], href: V(KSA + '11.2_Render_Pages.md'), out: {} },
  ];
  const SX = 40, SW = 215, PR = 58, UX = 1190, UW = 145;
  const sy = i => 290 + i * 130;
  const px = { '11.1': 460, '11.2': 920 };
  const py = { '11.1': 355, '11.2': 355 };
  const H = 700, W = 1360;
  const SM = sharedModules('sa');
  const OBS = [...procs.map(q => ({ x: px[q.id], y: py[q.id], r: PR })), ...SM.obstacles];
  const LBL = [];
  const [vx, vy, vw, vh] = SM.viewBox(W, H);
  const P = [`<svg viewBox="${vx} ${vy} ${vw} ${vh}" role="img" aria-label="Level 2 for Seasonal Adjustments: two processes reading two snapshot files held in the repository. No process writes a data store. Amber circles are the shared modules its processes call.">`, marker()];
  const sIdx = Object.fromEntries(stores.map((s, i) => [s.id, i]));
  procs.forEach(p => readsOf(p.id, stores).concat(p.also || []).forEach(id => {
    const y = sy(sIdx[id]), [x2, y2] = toCircle(SX + SW + 5, y, px[p.id], py[p.id], PR);
    P.push(flow(SX + SW + 5, y, x2, y2, { obstacles: OBS }));
  }));
  P.push(internalFlows(procs, px, py, PR, OBS, LBL));
  const others = id => OBS.filter(o => !(o.x === px[id] && o.y === py[id]));
  P.push(flow(px['11.2'] + PR + 3, py['11.2'] - 8, UX - 5, py['11.2'] - 8, { obstacles: others('11.2') }));
  P.push(labelAt((px['11.2'] + PR + UX) / 2, py['11.2'] - 22, 'charts and tables', 'middle'));
  P.push(flow(UX - 5, py['11.2'] + 34, px['11.2'] + PR + 3, py['11.2'] + 20, { obstacles: others('11.2') }));
  P.push(labelAt((px['11.2'] + PR + UX) / 2, py['11.2'] + 54, 'view selections', 'middle'));
  P.push(flow(px['11.1'] + 30, py['11.1'] + PR - 6, UX - 5, 560, { obstacles: others('11.1') }));
  P.push(labelAt(800, 540, 'charts and tables', 'middle'));
  P.push(`  <g class="entity"><rect x="${UX}" y="100" width="${UW}" height="${H - 180}" rx="3"/><text class="e-name" x="${UX + UW / 2}" y="${H / 2}">User</text></g>`);
  SM.flows(P, px, py, PR, OBS);
  stores.forEach((s, i) => P.push(storeShape(SX, sy(i), SW, s.href, s.name, true)));
  procs.forEach(p => P.push(procShape(px[p.id], py[p.id], PR, p.href, p.id, p.name)));
  SM.shapes(P);
  P.push('</svg>');

  return page({
    title: 'Seasonal Adjustments — Level 2', h1: 'Level 2 &mdash; Seasonal Adjustments', maxWidth: vw,
    up: 'DFD_LEVEL1.html', upLabel: 'Level 1',
    svg: P.join(NL),
    notes: ['  <b>No process here writes a data store.</b> Every flow ends at the user and is gone when the page closes.',
      '  The two snapshot files, <a href="viewer.html#/md/knowledge/DATA_DICTIONARY.md#s22">Yield curves snapshot (S22)</a> and <a href="viewer.html#/md/knowledge/DATA_DICTIONARY.md#s23">Ref CPI NSA and SA snapshot (S23)</a>, are held in the repository, not in R2. No job writes them, and the app reads no R2 store.',
      '  11.1 also states the footer, as <a href="viewer.html#/md/knowledge/DATA_DICTIONARY.md#charts-and-tables">charts and tables</a>, to the user.',
      SHARED_NOTE].join(NL)
  });
}

// ── Level 2: Taxation of Treasuries ─────────────────────────────────────────
const KTX = 'TaxationOfTreasuries/knowledge/';
function level2TaxationOfTreasuries() {
  const stores = [
    { id: 'tipsref', name: 'TIPS reference data', href: DS('s2') },
    { id: 'refcpi', name: 'Ref CPI', href: DS('s3') },
    { id: 'cpihist', name: 'CPI', href: DS('s8') },
    { id: 'taxdocs', name: 'Taxation documents', href: DS('s20') },
  ];
  const procs = [
    { id: '8.1', name: ['Load OID', 'inputs'], href: V(KTX + '8.1_Load_Oid_Inputs.md'),
      out: { '8.2': ['TIPS reference rows', 'daily Ref CPI', 'monthly CPI-U'], '8.3': ['TIPS reference rows', 'daily Ref CPI'] } },
    { id: '8.2', name: ['Calculate', 'TIPS OID'], href: V(KTX + '8.2_Calculate_Tips_Oid.md'), out: { '8.3': ['OID'] } },
    { id: '8.3', name: ['Render OID', 'calculator'], href: V(KTX + '8.3_Render_Oid_Calculator.md'), out: { '8.2': ['OID Calculator User Selections'] } },
    { id: '8.4', name: ['Load', 'documents'], href: V(KTX + '8.4_Load_Documents.md'), out: { '8.5': ['Document Text'] } },
    { id: '8.5', name: ['Render', 'documents'], href: V(KTX + '8.5_Render_Documents.md'), out: {} },
  ];
  const SX = 40, SW = 215, PR = 58, UX = 1190, UW = 145;
  const sy = i => [250, 380, 510, 740][i];
  const px = { '8.1': 440, '8.2': 700, '8.3': 970, '8.4': 970, '8.5': 970 };
  const py = { '8.1': 315, '8.2': 610, '8.3': 315, '8.4': 740, '8.5': 930 };
  const H = 1060, W = 1360;
  const SM = sharedModules('tx');
  const OBS = [...procs.map(q => ({ x: px[q.id], y: py[q.id], r: PR })), ...SM.obstacles];
  const LBL = [];
  const [vx, vy, vw, vh] = SM.viewBox(W, H);
  const P = [`<svg viewBox="${vx} ${vy} ${vw} ${vh}" role="img" aria-label="Level 2 for Taxation of Treasuries: five processes reading four data stores. No process writes a data store. Amber circles are the shared modules its processes call.">`, marker()];
  const sIdx = Object.fromEntries(stores.map((s, i) => [s.id, i]));
  procs.forEach(p => readsOf(p.id, stores).concat(p.also || []).forEach(id => {
    const y = sy(sIdx[id]), [x2, y2] = toCircle(SX + SW + 5, y, px[p.id], py[p.id], PR);
    P.push(flow(SX + SW + 5, y, x2, y2, { obstacles: OBS }));
  }));
  P.push(internalFlows(procs, px, py, PR, OBS, LBL));
  const others = id => OBS.filter(o => !(o.x === px[id] && o.y === py[id]));
  const MX = (id) => (px[id] + PR + UX) / 2;
  // Out to the user, and in from the user, beside a process.
  const toUser = (id, dy, label, ly) => {
    P.push(flow(px[id] + PR + 3, py[id] + dy, UX - 5, py[id] + dy, { obstacles: others(id) }));
    P.push(labelAt(MX(id), py[id] + dy + (ly ?? -14), label, 'middle'));
  };
  const fromUser = (id, y, label, ly, anchor) => {
    const [x2, y2] = toCircle(UX - 5, y, px[id], py[id], PR);
    P.push(flow(UX - 5, y, x2, y2, { obstacles: others(id) }));
    P.push(anchor ? labelAt(UX - 12, y + ly, label, anchor) : labelAt(UX - 80, y + ly, label, 'middle'));
  };
  toUser('8.3', 0, 'charts and tables');
  fromUser('8.3', py['8.3'] + 90, 'OID Calculator User Selections', -8, 'end');
  P.push(flow(px['8.1'] + 20, py['8.1'] - PR + 4, UX - 5, 170, { obstacles: others('8.1') }));
  P.push(labelAt(800, 205, 'charts and tables', 'middle'));
  fromUser('8.4', py['8.4'], 'Document Selection', -14);
  toUser('8.5', 0, 'charts and tables');
  P.push(`  <g class="entity"><rect x="${UX}" y="100" width="${UW}" height="${H - 180}" rx="3"/><text class="e-name" x="${UX + UW / 2}" y="${H / 2}">User</text></g>`);
  SM.flows(P, px, py, PR, OBS);
  stores.forEach((s, i) => P.push(storeShape(SX, sy(i), SW, s.href, s.name)));
  procs.forEach(p => P.push(procShape(px[p.id], py[p.id], PR, p.href, p.id, p.name)));
  SM.shapes(P);
  P.push('</svg>');

  return page({
    title: 'Taxation of Treasuries — Level 2', h1: 'Level 2 &mdash; Taxation of Treasuries', maxWidth: vw,
    up: 'DFD_LEVEL1.html', upLabel: 'Level 1',
    svg: P.join(NL),
    notes: ['  <b>No process here writes a data store.</b> Every flow ends at the user and is gone when the page closes.',
      '  8.1 to 8.3 are the OID Calculator and 8.4 and 8.5 are the reference documents beside it. <a href="viewer.html#/md/knowledge/DATA_DICTIONARY.md#s20">Taxation documents (S20)</a> is held in the repository, not in R2.',
      '  8.1 sends its rows to 8.3 as well as to 8.2: 8.3 lists the CUSIPs of the TIPS reference rows and states the first and last dates of the daily Ref CPI. 8.1 also states that status, or the load error, as <a href="viewer.html#/md/knowledge/DATA_DICTIONARY.md#charts-and-tables">charts and tables</a>, to the user.',
      '  8.3 takes the <a href="viewer.html#/md/knowledge/DATA_DICTIONARY.md#oid-calculator-user-selections">OID Calculator User Selections</a> from the user and sends them to 8.2. 8.2 sends 8.3 the <a href="viewer.html#/md/knowledge/DATA_DICTIONARY.md#oid">OID</a> with its working, or in its place the reason the inputs have no result.',
      SHARED_NOTE].join(NL)
  });
}

const outputs = [
  ['knowledge/DFD_LEVEL1.html', level1()],
  ['knowledge/DFD_LEVEL2_INGESTION.html', level2Ingestion()],
  ['knowledge/' + ingestPageName(ingestJob('1.1')), level3IngestFedInvest()],
  ['knowledge/' + ingestPageName(ingestJob('1.3')), level3IngestYieldCurveData()],
  ['knowledge/DFD_LEVEL4_INGEST_YIELDCURVEDATA_PARSE.html', level4IngestYieldCurveDataParse()],
  ...INGEST_JOBS.filter(j => j.id !== '1.1' && j.id !== '1.3').map(j => ['knowledge/' + ingestPageName(j), level3Ingest(j)]),
  ['knowledge/DFD_LEVEL2_YIELDCURVES.html', level2YieldCurves()],
  ['knowledge/DFD_LEVEL3_YC_RENDER.html', level3YieldCurvesRender()],
  ['knowledge/DFD_LEVEL2_YIELDSMONITOR.html', level2YieldsMonitor()],
  ['knowledge/DFD_LEVEL3_YM_ASSEMBLE.html', level3YieldsMonitorAssemble()],
  ['knowledge/DFD_LEVEL2_TIPSLADDERMANAGER.html', level2TipsLadderManager()],
  ['knowledge/DFD_LEVEL3_TLM_LOAD.html', level3TipsLadderManagerLoadMarketData()],
  ['knowledge/DFD_LEVEL3_TLM_IMPORT.html', level3TipsLadderManagerImport()],
  ['knowledge/DFD_LEVEL3_TLM_BUILD.html', level3TipsLadderManagerBuild()],
  ['knowledge/DFD_LEVEL3_TLM_REBALANCE.html', level3TipsLadderManagerRebalance()],
  ['knowledge/DFD_LEVEL3_TLM_RENDER.html', level3TipsLadderManagerRender()],
  ['knowledge/DFD_LEVEL2_TREASURYAUCTIONS.html', level2TreasuryAuctions()],
  ['knowledge/DFD_LEVEL2_FUNDHOLDINGS.html', level2FundHoldings()],
  ['knowledge/DFD_LEVEL2_CPIEXPLORER.html', level2CpiExplorer()],
  ['knowledge/DFD_LEVEL2_TIPSREFERENCE.html', level2TipsReference()],
  ['knowledge/DFD_LEVEL2_PRIMER.html', level2Primer()],
  ['knowledge/DFD_LEVEL2_SEASONALADJUSTMENTS.html', level2SeasonalAdjustments()],
  ['knowledge/DFD_LEVEL2_TAXATIONOFTREASURIES.html', level2TaxationOfTreasuries()],
];
// ── store views ─────────────────────────────────────────────────────────────
// One page per data store: the processes that write it on the left and the processes that read it on
// the right. A store on any other diagram opens its view; the store on its view opens its definition.
const DICT = fs.readFileSync(path.join(ROOT, 'knowledge/DATA_DICTIONARY.md'), 'utf8');
const titleOf = id => {
  const m = new RegExp(`<a id="${id.toLowerCase()}"></a>[^\\n]*?\\*\\*(.+?) \\(${id}\\)\\*\\*`).exec(DICT);
  if (!m) { console.error(`${id} has no entry in DATA_DICTIONARY.md`); process.exit(1); }
  return m[1];
};
// Each process as the lowest diagram that draws it names it.
const drawn = {};
const depth = rel => Number(/DFD_LEVEL(\d)/.exec(rel)[1]);
for (const [rel, html] of outputs) {
  for (const m of html.matchAll(/<a class="process" href="[^"]*">[\s\S]*?<\/a>/g)) {
    const id = /class="p-id"[^>]*>([^<]+)</.exec(m[0])[1];
    const lines = [...m[0].matchAll(/class="p-name"[^>]*>([^<]*)</g)].map(x => x[1]);
    if (!drawn[id] || depth(rel) > depth(drawn[id].rel)) drawn[id] = { rel, lines };
  }
}
for (const id of Object.keys(CONN.processes)) if (!drawn[id]) { console.error(`process ${id} is in connections.json and on no diagram`); process.exit(1); }

function storeView(sid) {
  const name = titleOf(sid), label = `${name} (${sid})`;
  const ids = kind => Object.keys(CONN.processes).filter(p => (CONN.processes[p][kind] || []).includes(sid));
  const writers = ids('writes').map(id => ({ id }));
  const readers = ids('reads').map(id => ({ id }));
  if (CONN.userDownloads.includes(sid)) readers.push({ user: true });
  const PR = 56, ROW = 132, SW = 260, W = 1100;
  const rows = Math.max(writers.length, readers.length, 1), H = rows * ROW + 80;
  const cy = H / 2, LX = 140, RX = W - 140, SX = W / 2 - SW / 2;
  const y = (i, n) => cy + (i - (n - 1) / 2) * ROW + 10;
  const P = [`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}: the processes that write it and the processes that read it.">`, marker()];
  writers.forEach((p, i) => P.push(flow(LX + PR + 3, y(i, writers.length), SX - 5, cy, { bows: [0] })));
  readers.forEach((p, i) => P.push(flow(SX + SW + 5, cy, p.user ? RX - 85 : RX - PR - 3, y(i, readers.length), { bows: [0] })));
  P.push(`  <text class="flow-label" x="${LX}" y="30" text-anchor="middle">${writers.length ? 'written by' : 'no process writes it'}</text>`);
  P.push(`  <text class="flow-label" x="${RX}" y="30" text-anchor="middle">${readers.length ? 'read by' : 'no process reads it'}</text>`);
  P.push(storeShape(SX, cy, SW, DS(sid.toLowerCase()), name));
  const proc = (p, x, py) => p.user
    ? `  <g class="entity"><rect x="${x - 80}" y="${py - 26}" width="160" height="52" rx="3"/><text class="e-name" x="${x}" y="${py + 5}">User download</text></g>`
    : procShape(x, py, PR, path.basename(drawn[p.id].rel), p.id, drawn[p.id].lines);
  writers.forEach((p, i) => P.push(proc(p, LX, y(i, writers.length))));
  readers.forEach((p, i) => P.push(proc(p, RX, y(i, readers.length))));
  P.push('</svg>');
  return page({
    title: label, h1: esc(label), maxWidth: W, up: 'javascript:history.back()', upLabel: 'Back', svg: P.join(NL),
    notes: ['  The store opens <a href="' + DS(sid.toLowerCase()) + '">its Data Dictionary entry</a>. A process opens the diagram that draws it.'].join(NL)
  });
}
const STORE_IDS = [...new Set(Object.values(CONN.processes).flatMap(p => [...(p.reads || []), ...(p.writes || [])]))]
  .sort((a, b) => a.slice(1) - b.slice(1));
const toView = html => html.replace(/(<a class="store" href=")viewer\.html#\/md\/knowledge\/DATA_DICTIONARY\.md#s(\d+)"/g,
  (m, a, n) => STORE_IDS.includes('S' + n) ? `${a}DFD_STORE_S${n}.html"` : m);
outputs.forEach(o => { o[1] = toView(o[1]); });
STORE_IDS.forEach(sid => outputs.push([`knowledge/DFD_STORE_${sid}.html`, storeView(sid)]));

// Level 0 is hand-written, so the build fails when it lacks a flow an external entity sends.
for (const [id, p] of Object.entries(CONN.processes)) {
  for (const [eid, flows] of Object.entries(p.from || {})) {
    titleOf(eid);
    for (const f of flows) if (!mapHtml.includes(`>${f}</tspan>`)) { console.error(`Level 0 has no "${f}" flow (${eid} to ${id})`); process.exit(1); }
  }
}

if (unlinked.size) {
  console.log(String.fromCharCode(10) + "flow labels with no Data Dictionary entry:");
  [...unlinked].sort().forEach(u => console.log('  ' + u));
}
for (const [rel, html] of outputs) {
  fs.writeFileSync(path.join(ROOT, rel), html);
  console.log('wrote ' + rel);
}
