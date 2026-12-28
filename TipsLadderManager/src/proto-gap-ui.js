// PROTOTYPE, not yet specified. Does nothing unless the page address carries ?proto=gap.
import { runFundedRebalance } from './rebalance-lib.js';
import { APPROACHES, runGapApproach, compareApproaches } from './proto-gap-approach.js';

const active = new URLSearchParams(globalThis.location?.search ?? '').get('proto') === 'gap';

const GROUPS = [
  ['Gap years', ['field-proto-approach', 'field-bracket-mode']],
  ['Which TIPS to buy', ['field-build-maturity', 'field-build-coupon', 'field-alloc-policy']],
  ['Coupons and cash counted', ['field-pre-ladder']],
];

let approachSelect = null, resultsBox = null;

// The holdings file (with its DARA Plan) the page loads at start in place of the sample files.
export const everyExcessYear = active;
export const startupHoldingsFile = active ? 'ProtoGapHoldings.csv' : null;

export function rebalanceForApproach(args) {
  if (!active) return runFundedRebalance(args);
  const result = runGapApproach(approachSelect.value, args);
  showComparison(args);
  return result;
}

const money = v => (v < 0 ? '−$' : '$') + Math.abs(Math.round(v)).toLocaleString('en-US');
const years = v => v ? v.toFixed(2) : '–';

function showComparison(args) {
  const columns = compareApproaches(args);
  const rows = [
    ['TIPS sold', c => c.sold], ['TIPS bought', c => c.bought], ['Net Cash', c => money(c.netCash)],
    ['Cost of Excess TIPS', c => money(c.excessCost)], ['Gap total cost', c => money(c.gapCost)],
    ['Average modified duration of Excess TIPS', c => years(c.excessDuration)],
    ['Average duration of gap years', c => years(c.gapDuration)],
  ];
  const chosen = approachSelect.value;
  resultsBox.innerHTML = '<table class="proto-compare"><thead><tr><th>Results</th>'
    + columns.map(c => `<th data-approach="${c.key}" class="${c.key === chosen ? 'on' : ''}">${c.label}</th>`).join('')
    + '</tr></thead><tbody>'
    + rows.map(([name, value]) => '<tr><td>' + name + '</td>'
      + columns.map(c => `<td class="${c.key === chosen ? 'on' : ''}">${c.error ? '–' : value(c)}</td>`).join('') + '</tr>').join('')
    + '</tbody></table>';
}

function setUp() {
  const card = document.querySelector('.form-card');
  const runRow = document.getElementById('run-btn').parentElement;

  const style = document.createElement('style');
  style.textContent = `
    #proto-settings { display:flex; flex-wrap:wrap; gap:10px; margin-top:8px; }
    #proto-settings[hidden] { display:none; }
    #proto-settings fieldset { border:1px solid var(--tab-inactive-bg); border-radius:6px; margin:0; padding:4px 10px 8px; display:flex; flex-wrap:wrap; gap:8px 16px; }
    #proto-settings legend { font-size:10px; font-weight:800; text-transform:uppercase; letter-spacing:.08em; padding:0 4px; }
    .proto-compare { border-collapse:collapse; background:#fff; color:var(--portal-text-main); font-size:12px; margin-top:8px; }
    .proto-compare th { background:var(--portal-text-main); color:var(--portal-text-on-dark); padding:5px 12px; cursor:pointer; }
    .proto-compare th.on { background:var(--tab-active-bg); }
    .proto-compare td { padding:4px 12px; border-bottom:1px solid #eee; text-align:right; }
    .proto-compare td:first-child { text-align:left; }
    .proto-compare td.on { background:#e2f3f3; font-weight:700; }`;
  document.head.appendChild(style);

  const field = document.createElement('div');
  field.className = 'field';
  field.id = 'field-proto-approach';
  field.innerHTML = '<label for="proto-approach">Approach</label><select id="proto-approach">'
    + APPROACHES.map(([key, label]) => `<option value="${key}">${label}</option>`).join('') + '</select>';
  approachSelect = field.querySelector('select');

  const panel = document.createElement('div');
  panel.id = 'proto-settings';
  panel.hidden = true;
  for (const [title, ids] of GROUPS) {
    const group = document.createElement('fieldset');
    group.innerHTML = `<legend>${title}</legend>`;
    for (const id of ids) {
      const el = id === field.id ? field : document.getElementById(id);
      if (el) group.appendChild(el);
    }
    panel.appendChild(group);
  }

  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.id = 'proto-settings-btn';
  toggle.className = 'menu-select';
  toggle.textContent = 'Settings ▾';
  toggle.addEventListener('click', () => {
    panel.hidden = !panel.hidden;
    toggle.textContent = 'Settings ' + (panel.hidden ? '▾' : '▴');
  });
  runRow.appendChild(toggle);
  card.insertBefore(panel, runRow);

  resultsBox = document.createElement('div');
  resultsBox.id = 'proto-results';
  card.insertBefore(resultsBox, runRow.nextSibling);
  const run = () => { const btn = document.getElementById('run-btn'); if (!btn.disabled) btn.click(); };
  resultsBox.addEventListener('click', e => {
    const key = e.target.dataset.approach;
    if (key) { approachSelect.value = key; run(); }
  });
  approachSelect.addEventListener('change', run);
}

if (active) setUp();
