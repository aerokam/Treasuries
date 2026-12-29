#!/usr/bin/env node
// Builds every data flow diagram under knowledge/. Run: node scripts/build-dfd.cjs
//
// knowledge/connections.json says how the processes connect: the arrows come from it.
// knowledge/diagrams.json says which processes each diagram shows, and the names of the shapes.
// scripts/dfd-layout.cjs places the shapes, arrows and labels and draws the symbols.
// No position is typed by hand, and no generated page is edited.
//
// Naming: below Level 1 a process is named by a verb phrase stating what it does, with no
// article; at Level 1 an app is named as the portal names it. A data flow is named by one
// noun for the structure it holds, defined in knowledge/DATA_DICTIONARY.md §6.0 or as a
// term there. Two structures passing between the same two processes are two flows, drawn as
// one arrow with both names.
const fs = require('fs');
const path = require('path');
const { draw } = require('./dfd-layout.cjs');

const ROOT = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const V = p => 'viewer.html#/md/' + p;
const DD = V('knowledge/DATA_DICTIONARY.md#');
const fail = msg => { console.error(msg); process.exit(1); };

const CONN = JSON.parse(read('knowledge/connections.json'));
const { names: NAMES, pages: PAGES } = JSON.parse(read('knowledge/diagrams.json'));
const DICT = read('knowledge/DATA_DICTIONARY.md');
const STYLE = '<style>\n' + read('scripts/dfd-style.css') + '</style>';

const uniq = a => [...new Set(a)];
const within = (x, root) => x === root || x.startsWith(root + '.');
const under = id => Object.entries(CONN.processes).filter(([p]) => within(p, id));
const gather = (id, f) => uniq(under(id).flatMap(([, p]) => f(p)));
const storesOf = (id, kind = 'reads') => gather(id, p => p[kind] || []);
const byNumber = (a, b) => a.localeCompare(b, 'en', { numeric: true });

const FUND_PROVIDERS = ['E7', 'E8', 'E9', 'E10', 'E11', 'E12'];
// Files held in the repository, not in R2: no job writes them.
const REPO_STORES = ['S20', 'S21', 'S22', 'S23'];
const STORE_IDS = uniq(Object.values(CONN.processes).flatMap(p => [...(p.reads || []), ...(p.writes || [])])).sort(byNumber);
const R2_STORES = STORE_IDS.filter(s => !REPO_STORES.includes(s));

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
function label(text) {
  if (text.includes(',')) fail(`flow label lists more than one term: "${text}"`);
  const a = TERMS[text];
  if (!a) { unlinked.add(text); return { text, markup: esc(text) }; }
  return { text, markup: `<a href="${DD}${a}"><tspan class="lk">${esc(text)}</tspan></a>` };
}

// ── shapes ──────────────────────────────────────────────────────────────────
const nameOf = id => { if (!NAMES[id]) fail(`${id} has no name in knowledge/diagrams.json`); return NAMES[id].lines; };
const withId = (lines, id) => [...lines.slice(0, -1), `${lines[lines.length - 1]} (${id})`];
const storeHref = id => STORE_IDS.includes(id) ? `DFD_STORE_${id}.html` : DD + id.toLowerCase();
const storeNode = id => ({ key: id, kind: 'store', lines: withId(nameOf(id), id), href: storeHref(id) });
const groupStore = (key, lines) => ({ key, kind: 'store', lines, href: 'DFD_STORES.html' });
const sourceNode = id => ({ key: id, kind: 'entity', lines: withId(nameOf(id), id), href: DD + id.toLowerCase(), side: 'FIRST' });
// The six fund providers are one box, which opens a diagram of them one by one.
const entityNode = id => FUND_PROVIDERS.includes(id)
  ? { key: 'fund', kind: 'entity', lines: ['Fund providers', '(E7-E12)'], href: 'DFD_FUND_PROVIDERS.html', side: 'FIRST' }
  : sourceNode(id);
const moduleNode = id => ({ key: id, kind: 'module', id: id.toUpperCase(), lines: nameOf(id.toUpperCase()), href: V('knowledge/SharedModules.md#' + id) });
const processNode = p => ({ key: p.id, kind: 'process', id: p.id, lines: p.lines, href: p.href });
const userNode = () => ({ key: 'user', kind: 'entity', lines: ['User'], side: 'LAST' });
const offNode = (key, text) => ({ key, kind: 'off', lines: [text] });

// The shapes and arrows of one diagram. The flows from one shape to another are one arrow with
// every flow name.
function diagram() {
  const nodes = new Map(), edges = new Map();
  const add = n => { if (!nodes.has(n.key)) nodes.set(n.key, n); return n.key; };
  const link = (from, to, flows = []) => {
    const k = from + '>' + to;
    if (!edges.has(k)) edges.set(k, { from, to, flows: [] });
    const e = edges.get(k);
    e.flows = uniq([...e.flows, ...flows]);
  };
  return { add, link, nodes, edges };
}

function levelDiagram(page) {
  const d = diagram(), ids = page.processes.map(p => p.id);
  const onPage = x => ids.find(i => within(x, i));
  // The processes of this diagram that send flow f, which the receiver names as sent by from: a
  // flow of a parent process belongs to the sub-processes whose "sends" lists it.
  const senders = (from, f) => onPage(from) ? [onPage(from)]
    : ids.filter(i => within(i, from) && under(i).some(([, p]) => (p.sends || []).includes(f)));
  // Level 2 of process 1 draws the data stores as one shape.
  const oneStore = ids.length > 1 && ids.every(i => /^1\.\d+$/.test(i));
  for (const p of page.processes) d.add(processNode(p));
  for (const p of page.processes) {
    for (const kind of ['reads', 'writes']) {
      for (const s of storesOf(p.id, kind)) {
        const key = d.add(oneStore ? groupStore('stores', ['Data Stores']) : storeNode(s));
        if (kind === 'reads') d.link(key, p.id); else d.link(p.id, key);
      }
    }
    for (const [, q] of under(p.id)) for (const [e, flows] of Object.entries(q.from || {})) d.link(d.add(entityNode(e)), p.id, flows);
    const fromUser = gather(p.id, q => (q.in || {}).user || []), toUser = gather(p.id, q => q.toUser || []);
    if (fromUser.length) d.link(d.add(userNode()), p.id, fromUser);
    if (toUser.length) d.link(p.id, d.add(userNode()), toUser);
    // Only a process with no diagram of its own shows the modules it calls.
    if (!p.href.startsWith('DFD_')) for (const m of Object.keys((CONN.processes[p.id] || {}).calls || {})) d.link(d.add(moduleNode(m)), p.id);
  }
  // Flows between processes, including those that enter or leave this diagram.
  const arriving = {}, leaving = {};
  const note = (bag, key, f, other) => { bag[key] ||= {}; bag[key][f] = uniq([...(bag[key][f] || []), other]); };
  for (const [to, q] of Object.entries(CONN.processes)) {
    for (const [from, flows] of Object.entries(q.in || {})) {
      if (from === 'user') continue;
      const target = onPage(to);
      for (const f of flows) {
        const sources = senders(from, f);
        if (target) {
          if (sources.length) { for (const s of sources) if (s !== target) d.link(s, target, [f]); }
          else {
            if (ids.some(i => within(i, from))) fail(`no sub-process of ${from} has "${f}" in its "sends"`);
            note(arriving, target, f, from);
          }
        } else for (const s of sources) note(leaving, s, f, to);
      }
    }
  }
  const others = flows => uniq(Object.values(flows).flat()).sort(byNumber).join(', ');
  for (const [target, flows] of Object.entries(arriving)) d.link(d.add(offNode('in-' + target, 'from ' + others(flows))), target, Object.keys(flows));
  for (const [source, flows] of Object.entries(leaving)) d.link(source, d.add(offNode('out-' + source, 'to ' + others(flows))), Object.keys(flows));
  for (const x of page.extra || []) d.link(d.add({ key: x.key, kind: 'store', lines: x.lines, href: x.href }), x.to);
  return d;
}

// Level 1 lumps the stores into two shapes, and names a flow that repeats on every app once.
function level1Diagram(page) {
  const d = diagram(), said = new Set();
  const once = flows => flows.filter(f => !said.has(f) && said.add(f));
  // Listed in the order of the flow, the apps in the order of the portal index.
  const live = p => (page.outside || {})[p.id] || p.id === '1' ? [] : under(p.id).flatMap(([, q]) => Object.entries(q.from || {}));
  d.add(offNode('sources', 'external entities'));
  d.add(processNode(page.processes.find(p => p.id === '1')));
  d.add(groupStore('r2', ['R2 data stores', `${R2_STORES.length} files`]));
  d.add(groupStore('repo', ['Repository data stores', `${REPO_STORES.length} files`]));
  for (const p of page.processes) for (const [e] of live(p)) d.add(offNode('from-' + e, `${nameOf(e).join(' ')} (${e})`));
  for (const p of page.processes) if (p.id !== '1') d.add({ ...processNode(p), category: page.categories.find(c => c.ids.includes(p.id)) });
  const user = d.add(userNode());
  const r2 = 'r2', repo = 'repo';
  for (const p of page.processes) {
    const outside = (page.outside || {})[p.id];
    if (p.id === '1') {
      d.link('sources', p.id, ['source data']);
      d.link(p.id, r2, ['reference data']);
      d.link(r2, p.id);
      said.add('reference data');
      continue;
    }
    // A process maintained outside this repository has no entry in connections.json.
    const reads = outside ? [] : storesOf(p.id);
    if (reads.some(s => R2_STORES.includes(s))) d.link(r2, p.id);
    if (reads.some(s => REPO_STORES.includes(s))) d.link(repo, p.id);
    for (const [e, flows] of live(p)) d.link('from-' + e, p.id, flows);
    if (outside || gather(p.id, q => (q.in || {}).user || []).length) d.link(user, p.id, once(['app inputs']));
    if (outside || gather(p.id, q => q.toUser || []).length) d.link(p.id, user, once(['app outputs']));
  }
  if (CONN.userDownloads.length) d.link(r2, user, ['downloaded data sets']);
  return d;
}

function contextDiagram() {
  const d = diagram(), user = d.add(userNode());
  const zero = d.add({ key: '0', kind: 'process', id: '0', lines: ['Treasury Investors', 'Portal'], href: 'DFD_LEVEL1.html' });
  for (const p of Object.values(CONN.processes)) for (const [e, flows] of Object.entries(p.from || {})) d.link(d.add(entityNode(e)), zero, flows);
  d.link(user, zero, ['app inputs']);
  d.link(zero, user, ['app outputs', 'downloaded data sets']);
  return d;
}

function fundDiagram() {
  const d = diagram(), job = PAGES['DFD_LEVEL2_INGESTION.html'].processes.find(p => p.id === '1.14');
  const key = d.add(processNode(job));
  for (const e of FUND_PROVIDERS) d.link(d.add(sourceNode(e)), key, gather(job.id, q => (q.from || {})[e] || []));
  return d;
}

// ── page shell ──────────────────────────────────────────────────────────────
const SCALE = 1.3; // drawn size of one diagram unit, in CSS pixels
const sized = svg => svg.replace(/<svg viewBox="0 0 (\d+) (\d+)"/, (m, w, h) => `<svg width="${Math.round(w * SCALE)}" height="${Math.round(h * SCALE)}" viewBox="0 0 ${w} ${h}"`);
function shell({ title, h1, up, spec, svg, notes = [] }) {
  return ['<!DOCTYPE html>', '<html lang="en">', '<head>', '<meta charset="UTF-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${title}</title>`, STYLE, '</head>', '<body>', '',
    '<div class="nav-header">', '  <a href="../" class="portal-link">&#8592; Portal</a>',
    ...(up ? [`  <a href="${up[0]}">&#8593; ${up[1]}</a>`] : []),
    ...(spec ? [`  <a href="${spec[0]}" class="spec-link">&#9776; ${spec[1]}</a>`] : []),
    '</div>', '', `<h1>${h1}</h1>`, '', '<div class="diagram">', sized(svg), '</div>', '',
    '<p class="notes">', ...notes.map(n => '  ' + n), '</p>', '', '</body>', '</html>', ''].join('\n').replace(/\r?\n/g, '\r\n');
}
const BACK = ['javascript:history.back()', 'Back'];

// ── store and module views ──────────────────────────────────────────────────
const titleOf = id => {
  const m = new RegExp(`<a id="${id.toLowerCase()}"></a>[^\\n]*?\\*\\*(.+?) \\(${id}\\)\\*\\*`).exec(DICT);
  if (!m) fail(`${id} has no entry in DATA_DICTIONARY.md`);
  return m[1];
};
// Each process as the lowest diagram that shows it names it.
const DRAWN = {};
const levelOf = file => Number(/DFD_LEVEL(\d)/.exec(file)[1]);
for (const [file, page] of Object.entries(PAGES)) {
  for (const p of page.processes) if (!DRAWN[p.id] || levelOf(file) > levelOf(DRAWN[p.id].file)) DRAWN[p.id] = { file, lines: p.lines };
}

// The processes that write a data store on the left and those that read it on the right.
function storeView(sid) {
  const d = diagram(), store = d.add({ ...storeNode(sid), href: DD + sid.toLowerCase() });
  const ids = kind => Object.keys(CONN.processes).filter(p => (CONN.processes[p][kind] || []).includes(sid));
  const proc = (side, id) => d.add({ key: side + id, kind: 'process', id, lines: DRAWN[id].lines, href: DRAWN[id].file });
  for (const id of ids('writes')) d.link(proc('w', id), store);
  for (const id of ids('reads')) d.link(store, proc('r', id));
  if (CONN.userDownloads.includes(sid)) d.link(store, d.add({ key: 'download', kind: 'entity', lines: ['User download'] }));
  return d;
}

// Every data store, for finding one without knowing which processes use it.
function storeList() {
  const W = 300, ROW = 62, COLS = 3;
  const all = uniq([...STORE_IDS, ...Object.keys(NAMES).filter(k => k.startsWith('S'))]).sort(byNumber);
  const rows = Math.ceil(all.length / COLS);
  const cells = all.map((sid, i) => {
    const x = 20 + Math.floor(i / rows) * (W + 30), y = 20 + (i % rows) * ROW;
    return [`  <a class="store" href="${storeHref(sid)}">`, `    <rect x="${x}" y="${y}" width="${W}" height="40" fill="transparent" stroke="none"/>`,
      `    <line x1="${x}" y1="${y}" x2="${x + W}" y2="${y}"/>`, `    <line x1="${x}" y1="${y + 40}" x2="${x + W}" y2="${y + 40}"/>`,
      `    <text class="s-name" x="${x + W / 2}" y="${y + 25}">${esc(titleOf(sid))} (${sid})</text>`, '  </a>'].join('\n');
  });
  const width = 40 + COLS * W + (COLS - 1) * 30;
  return { width, svg: [`<svg viewBox="0 0 ${width} ${20 + rows * ROW}" role="img" aria-label="Every data store.">`, ...cells, '</svg>'].join('\n') };
}

// The processes that call each shared module, with the functions each one calls.
const MODULES_MD = read('knowledge/SharedModules.md');
const callersOf = mod => [...Object.entries(CONN.processes).map(([id, p]) => [id, { ...p.calls, ...p.listed }]), ...Object.entries(CONN.otherCallers)]
  .filter(([, calls]) => calls[mod] !== undefined).map(([id, calls]) => ({ id, note: calls[mod] }))
  .sort((a, b) => byNumber(a.id, b.id));
// A caller with no diagram of its own (a parent spec, or a process specified and not drawn) is named by its number.
const callerCell = id => DRAWN[id] ? `<a href="${DRAWN[id].file}">${id} ${esc(DRAWN[id].lines.join(' ').replace(/- /g, '-'))}</a>` : id;
const code = t => esc(t).replace(/`([^`]+)`/g, '<code>$1</code>');

// ── checks ──────────────────────────────────────────────────────────────────
function check() {
  for (const id of Object.keys(CONN.processes)) if (!DRAWN[id]) fail(`process ${id} is in connections.json and on no diagram`);
  // The stores a process spec names in its opening "Read ..." sentence are connected to that process.
  const specs = ['knowledge', 'CpiExplorer/knowledge', 'FundHoldings/knowledge', 'Primer/knowledge', 'SeasonalAdjustments/knowledge', 'TaxationOfTreasuries/knowledge',
    'TipsLadderManager/knowledge', 'TipsReference/knowledge', 'TreasuryAuctions/knowledge', 'YieldCurves/knowledge', 'YieldsMonitor/knowledge'];
  for (const dir of specs) {
    for (const f of fs.readdirSync(path.join(ROOT, dir))) {
      const m = /^(\d+\.\d+(\.\d+)*)_.*\.md$/.exec(f);
      if (!m || !Object.keys(CONN.processes).some(p => within(p, m[1]))) continue;
      const opening = /^Read .*$/m.exec(read(`${dir}/${f}`));
      if (!opening) continue;
      const connected = [...storesOf(m[1]), ...storesOf(m[1], 'writes')];
      for (const [, sid] of opening[0].matchAll(/\((S\d+)\)/g)) if (!connected.includes(sid)) fail(`${dir}/${f} opens by naming ${sid}, which connections.json does not connect to ${m[1]}`);
    }
  }
}

async function main() {
  check();
  const outputs = [];
  const emit = async (file, d, spec) => {
    const edges = [...d.edges.values()].map(e => ({ from: e.from, to: e.to, labels: e.flows.map(label) }));
    const { svg, width } = await draw({ nodes: [...d.nodes.values()], edges, aria: spec.aria, ordered: file === 'DFD_LEVEL1.html' });
    outputs.push([file, shell({ ...spec, svg, width })]);
  };
  await emit('DFD_LEVEL0.html', contextDiagram(), {
    title: 'Treasury Investors Portal — Context Diagram', h1: 'Context Diagram',
    aria: 'Context diagram: the external data sources and the user exchange data flows with the Treasury Investors Portal.',
    notes: ['Process 0 is the whole system. Its data stores are inside it, so they are drawn where they are first shared rather than here.',
      'The six fund providers are one box, which opens them one by one.',
      `Click a flow name for its definition in <a href="${DD}6.0-data-flows">Data Dictionary &sect;6.0</a>.`],
  });
  for (const [file, page] of Object.entries(PAGES)) await emit(file, file === 'DFD_LEVEL1.html' ? level1Diagram(page) : levelDiagram(page), page);
  await emit('DFD_FUND_PROVIDERS.html', fundDiagram(), {
    title: 'Fund providers', h1: 'Fund providers (E7-E12)', up: BACK, aria: 'The six fund providers and the job that reads their holdings.',
    notes: ['Each provider opens its Data Dictionary entry.'],
  });
  for (const sid of STORE_IDS) {
    const name = `${titleOf(sid)} (${sid})`;
    await emit(`DFD_STORE_${sid}.html`, storeView(sid), {
      title: name, h1: esc(name), up: BACK, aria: `${name}: the processes that write it and the processes that read it.`,
      notes: [`Arrows into the store come from the processes that write it; arrows out of it go to the processes that read it. The store opens <a href="${DD}${sid.toLowerCase()}">its Data Dictionary entry</a>, and a process opens the diagram that shows it.`],
    });
  }
  outputs.push(['DFD_STORES.html', shell({ title: 'Data stores', h1: 'Data stores', up: BACK, ...storeList(),
    notes: ['Each store opens the processes that write it and read it.'] })]);
  for (const [, mod, title] of MODULES_MD.matchAll(/^## <a id="(m\d+)"><\/a>(.+?)\s*$/gm)) {
    const rows = callersOf(mod).map(c => `  <tr><td>${callerCell(c.id)}</td><td>${code(c.note)}</td></tr>`);
    if (!rows.length) continue;
    outputs.push([`DFD_MODULE_${mod.toUpperCase()}.html`, shell({
      title: title + ' callers', h1: esc(title) + ' &mdash; called by', width: 1100, up: BACK,
      svg: ['<style> table { border-collapse: collapse; width: 100%; } td, th { border-bottom: 1px solid #33335a; padding: 6px 12px; text-align: left; vertical-align: top; } </style>',
        '<table>', '  <tr><th>Process</th><th>Functions and use</th></tr>', ...rows, '</table>'].join('\n'),
      notes: [`The module is specified in <a href="${V('knowledge/SharedModules.md#' + mod)}">SharedModules.md</a>.`],
    })]);
  }
  if (unlinked.size) console.log('\nflow labels with no Data Dictionary entry:\n  ' + [...unlinked].sort().join('\n  '));
  for (const [file, html] of outputs) fs.writeFileSync(path.join(ROOT, 'knowledge', file), html);
  console.log(`wrote ${outputs.length} pages`);
}
main().catch(e => fail(e.stack));
