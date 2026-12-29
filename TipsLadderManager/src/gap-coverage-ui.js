// The Settings and Gap coverage controls of Rebalance.
import { runGapApproach, compareApproaches } from './gap-coverage.js';

const GROUPS = [
  ['Gap years', ['field-bracket-mode']],
  ['Which TIPS to buy', ['field-build-maturity', 'field-build-coupon', 'field-alloc-policy']],
  ['Coupons and cash counted', ['field-pre-ladder']],
];

let chosen = 'match', resultsBox = null, resultsToggle = null;

// A new holdings file starts at Duration matching, with no comparison shown.
export function resetGapCoverage() {
  chosen = 'match';
  if (!resultsBox) return;
  resultsBox.innerHTML = '';
  resultsBox.hidden = false;
  resultsToggle.hidden = true;
  resultsToggle.textContent = 'Gap coverage ▴';
}

export function rebalanceForApproach(args) {
  const result = runGapApproach(chosen, args);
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
    ['Average duration of gap years', c => years(c.gapCost ? c.gapDuration : null)],
  ];
  resultsBox.innerHTML = '<table class="gap-compare"><thead><tr><th>Gap coverage</th>'
    + columns.map(c => `<th data-approach="${c.key}" class="${c.key === chosen ? 'on' : ''}">${c.label}</th>`).join('')
    + '</tr></thead><tbody>'
    + rows.map(([name, value]) => '<tr><td>' + name + '</td>'
      + columns.map(c => `<td class="${c.key === chosen ? 'on' : ''}">${c.error ? '–' : value(c)}</td>`).join('') + '</tr>').join('')
    + '</tbody></table>';
  resultsToggle.hidden = false;
}

function setUp() {
  const card = document.querySelector('.form-card');
  const runRow = document.getElementById('run-btn').parentElement;

  const style = document.createElement('style');
  style.textContent = `
    #gap-settings { display:flex; flex-wrap:wrap; gap:10px; margin-top:8px; }
    #gap-settings[hidden], #gap-results[hidden], #gap-results-btn[hidden] { display:none; }
    #gap-settings-btn, #gap-results-btn { align-self:flex-end; }
    #gap-settings fieldset { border:1px solid var(--tab-inactive-bg); border-radius:6px; margin:0; padding:4px 10px 8px; display:flex; flex-wrap:wrap; gap:8px 16px; }
    #gap-settings fieldset:not(:has(> .field:not([style*="display: none"]))) { display:none; }
    #gap-settings legend { font-size:10px; font-weight:800; text-transform:uppercase; letter-spacing:.08em; padding:0 4px; }
    .gap-compare { border-collapse:collapse; background:#fff; color:var(--portal-text-main); font-size:12px; margin-top:8px; }
    .gap-compare th { background:var(--portal-text-main); color:var(--portal-text-on-dark); padding:5px 12px; cursor:pointer; }
    .gap-compare th[data-approach]:hover { text-decoration:underline; }
    .gap-compare th.on { background:var(--tab-active-bg); }
    .gap-compare td { padding:4px 12px; border-bottom:1px solid #eee; text-align:right; }
    .gap-compare td:first-child { text-align:left; }
    .gap-compare td.on { background:#e2f3f3; font-weight:700; }`;
  document.head.appendChild(style);

  const panel = document.createElement('div');
  panel.id = 'gap-settings';
  panel.hidden = true;
  for (const [title, ids] of GROUPS) {
    const group = document.createElement('fieldset');
    group.innerHTML = `<legend>${title}</legend>`;
    for (const id of ids) {
      const el = document.getElementById(id);
      if (el) group.appendChild(el);
    }
    panel.appendChild(group);
  }

  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.id = 'gap-settings-btn';
  toggle.className = 'menu-select';
  toggle.textContent = 'Settings ▾';
  toggle.addEventListener('click', () => {
    panel.hidden = !panel.hidden;
    toggle.textContent = 'Settings ' + (panel.hidden ? '▾' : '▴');
  });
  resultsToggle = document.createElement('button');
  resultsToggle.type = 'button';
  resultsToggle.id = 'gap-results-btn';
  resultsToggle.className = 'menu-select';
  resultsToggle.textContent = 'Gap coverage ▴';
  resultsToggle.hidden = true;
  resultsBox = document.createElement('div');
  resultsBox.id = 'gap-results';
  resultsToggle.addEventListener('click', () => {
    resultsBox.hidden = !resultsBox.hidden;
    resultsToggle.textContent = 'Gap coverage ' + (resultsBox.hidden ? '▾' : '▴');
  });

  // Both buttons sit beside Run, ahead of the buttons a run adds, so that neither moves; what they open is below the row.
  document.getElementById('run-btn').after(toggle, resultsToggle);
  runRow.after(panel, resultsBox);
  resultsBox.addEventListener('click', e => {
    const key = e.target.dataset.approach;
    const btn = document.getElementById('run-btn');
    if (key && !btn.disabled) { chosen = key; btn.click(); }
  });
}

setUp();
