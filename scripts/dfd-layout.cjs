// Draws one data flow diagram from a list of shapes and arrows. elkjs places the shapes, routes
// the arrows and places the labels; this file draws the symbols: processes and modules as circles,
// data stores as two parallel lines, external entities as rectangles.
const ELK = require('elkjs');

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const LINE = 15, CHAR = 6.4;
const RADIUS = { process: 58, module: 46 };

const sizeOf = n => RADIUS[n.kind] ? [2 * RADIUS[n.kind], 2 * RADIUS[n.kind]]
  : n.kind === 'store' ? [Math.max(170, n.lines.join(' ').length * 7.2 + 24), 40]
  : n.kind === 'off' ? [Math.max(60, n.lines[0].length * 7 + 10), 22]
  : [Math.max(130, Math.max(...n.lines.map(l => l.length)) * 7.2 + 28), 24 + 17 * n.lines.length];

function shape(n, x, y, w, h) {
  const cx = x + w / 2, cy = y + h / 2;
  const open = (cls, body) => n.href ? [`  <a class="${cls}" href="${n.href}">`, ...body, '  </a>'].join('\n') : [`  <g class="${cls}">`, ...body, '  </g>'].join('\n');
  const text = (cls, tx, ty, t) => `    <text class="${cls}" x="${tx}" y="${ty}">${esc(t)}</text>`;
  if (RADIUS[n.kind]) {
    const top = cy - 14 - (n.lines.length - 1) * 8, step = n.kind === 'module' ? 14 : 16;
    const c = n.category;
    return open(n.kind, [`    <circle cx="${cx}" cy="${cy}" r="${w / 2}"${c ? ` style="stroke:${c.color}"` : ''}/>`,
      ...(c ? [`    <text class="p-app" x="${cx}" y="${cy + w / 2 - 11}" style="fill:${c.color}">${esc(c.label)}</text>`] : []), text('p-id', cx, top, n.id),
      ...n.lines.map((l, k) => text(n.kind === 'module' ? 'm-name' : 'p-name', cx, top + 19 + k * step, l))]);
  }
  if (n.kind === 'off') return `  <text class="off-page" x="${cx}" y="${cy + 4}">${esc(n.lines[0])}</text>`;
  if (n.kind === 'store') return open('store', [`    <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="transparent" stroke="none"/>`,
    `    <line x1="${x}" y1="${y}" x2="${x + w}" y2="${y}"/>`, `    <line x1="${x}" y1="${y + h}" x2="${x + w}" y2="${y + h}"/>`,
    text('s-name', cx, cy + 5, n.lines.join(' '))]);
  return open('entity', [`    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3"/>`,
    ...n.lines.map((l, k) => text('e-name', cx, cy + (k - (n.lines.length - 1) / 2) * 17 + 5, l))]);
}

// elkjs sees a circle as its bounding square, so an arrow end is carried in from the square to the circle.
function touch(p, q, c) {
  const dx = p.x - q.x, dy = p.y - q.y, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
  const fx = p.x - c.x, fy = p.y - c.y, b = fx * ux + fy * uy, d = b * b - (fx * fx + fy * fy - c.r * c.r);
  if (d < 0) return p;
  const t = -b - Math.sqrt(d);
  return t > 0 ? { x: p.x + ux * t, y: p.y + uy * t } : p;
}

// nodes: { key, kind, id, lines, href, side }. edges: { from, to, labels: [markup with plain text] }.
// ordered: the shapes of a column keep the order they are listed in.
async function draw({ nodes, edges, aria, ordered }) {
  const graph = {
    id: 'root',
    layoutOptions: {
      'elk.algorithm': 'layered', 'elk.direction': 'RIGHT', 'elk.edgeRouting': 'ORTHOGONAL',
      'elk.layered.spacing.nodeNodeBetweenLayers': '70', 'elk.spacing.nodeNode': '36', 'elk.spacing.edgeNode': '24',
      'elk.spacing.edgeEdge': '16', 'elk.spacing.edgeLabel': '4', 'elk.padding': '[top=20,left=20,bottom=20,right=20]',
      'elk.layered.crossingMinimization.strategy': 'LAYER_SWEEP', 'elk.layered.thoroughness': '40',
      'elk.layered.nodePlacement.strategy': 'NETWORK_SIMPLEX',
      ...(ordered ? { 'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES', 'elk.layered.cycleBreaking.strategy': 'MODEL_ORDER', 'elk.layered.crossingMinimization.forceNodeModelOrder': 'true' } : {}),
    },
    children: nodes.map(n => {
      let [width, height] = sizeOf(n);
      // A box grows with its arrows, so their heads do not pile up.
      if (n.kind === 'entity' || n.kind === 'store') height = Math.max(height, 18 * Math.max(edges.filter(e => e.from === n.key).length, edges.filter(e => e.to === n.key).length));
      return { id: n.key, width, height, layoutOptions: n.side ? { 'elk.layered.layering.layerConstraint': n.side } : {} };
    }),
    edges: edges.map((e, i) => ({
      id: 'e' + i, sources: [e.from], targets: [e.to],
      labels: e.labels.length ? [{ text: 'l' + i, width: Math.max(...e.labels.map(l => l.text.length)) * CHAR, height: e.labels.length * LINE }] : [],
    })),
  };
  const out = await new ELK().layout(graph);
  const at = Object.fromEntries(out.children.map(c => [c.id, c]));
  const kind = Object.fromEntries(nodes.map(n => [n.key, n.kind]));
  const circle = key => RADIUS[kind[key]] ? { x: at[key].x + at[key].width / 2, y: at[key].y + at[key].height / 2, r: at[key].width / 2 } : null;
  const P = [`<svg viewBox="0 0 ${Math.ceil(out.width)} ${Math.ceil(out.height)}" role="img" aria-label="${esc(aria)}">`,
    '  <defs><marker id="a1" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto"><path d="M 0 0 L 10 5 L 0 10 z" fill="#55558c"/></marker></defs>'];
  const labels = [];
  out.edges.forEach((le, i) => {
    const e = edges[i];
    for (const s of le.sections) {
      const pts = [s.startPoint, ...(s.bendPoints || []), s.endPoint];
      const from = circle(e.from), to = circle(e.to);
      if (from) pts[0] = touch(pts[0], pts[1], from);
      if (to) pts[pts.length - 1] = touch(pts[pts.length - 1], pts[pts.length - 2], to);
      P.push(`  <path class="flow" d="M ${pts.map(p => p.x.toFixed(1) + ' ' + p.y.toFixed(1)).join(' L ')}" marker-end="url(#a1)"/>`);
    }
    for (const l of le.labels || []) e.labels.forEach((t, k) => labels.push(`  <text class="flow-label" x="${Math.round(l.x + l.width / 2)}" y="${Math.round(l.y + 11 + k * LINE)}" text-anchor="middle">${t.markup}</text>`));
  });
  nodes.forEach(n => { const c = at[n.key]; P.push(shape(n, c.x, c.y, c.width, c.height)); });
  P.push(...labels, '</svg>');
  return { svg: P.join('\n'), width: Math.ceil(out.width) };
}
module.exports = { draw };
