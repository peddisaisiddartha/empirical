// src/ui/gateNav.js
// SVG terminal floorplan + route highlight between two nodes.

const NODE_W = 56;
const NODE_H = 26;
const PAD = 24;

function edgesOf(nav) {
  return Array.isArray(nav.edges) ? nav.edges : [];
}

function findPath(nav, from, to) {
  // Simple BFS over the node graph.
  const adj = new Map();
  for (const n of nav.nodes || []) adj.set(n.id, []);
  for (const [a, b] of edgesOf(nav)) {
    if (!adj.has(a) || !adj.has(b)) continue;
    adj.get(a).push(b);
    adj.get(b).push(a);
  }
  const q = [from];
  const prev = new Map([[from, null]]);
  while (q.length) {
    const cur = q.shift();
    if (cur === to) break;
    for (const nxt of adj.get(cur) || []) {
      if (!prev.has(nxt)) {
        prev.set(nxt, cur);
        q.push(nxt);
      }
    }
  }
  if (!prev.has(to)) return [];
  const path = [];
  let cur = to;
  while (cur != null) {
    path.unshift(cur);
    cur = prev.get(cur);
  }
  return path;
}

export function renderGateNav(state, els) {
  const nav = state.gateNav || { from: null, to: null, nodes: [], edges: [] };
  const nodes = nav.nodes || [];

  if (nodes.length === 0) {
    els.gateNav.innerHTML =
      `<span class="faint mono">no terminal data</span>`;
    els.gateRouteLabel.textContent = "--";
    return;
  }

  // route
  const path = findPath(nav, nav.from, nav.to);
  const pathSet = new Set();
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i], b = path[i + 1];
    pathSet.add(a < b ? `${a}|${b}` : `${b}|${a}`);
  }

  // layout bounds
  const xs = nodes.map((n) => n.x);
  const ys = nodes.map((n) => n.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  const w = maxX - minX + NODE_W + PAD * 2;
  const h = maxY - minY + NODE_H + PAD * 2;
  const ox = -minX + PAD;
  const oy = -minY + PAD;

  const pos = new Map();
  for (const n of nodes) pos.set(n.id, { x: n.x + ox, y: n.y + oy });

  // build SVG
  const parts = [];
  parts.push(
    `<svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}" ` +
    `preserveAspectRatio="xMinYMin meet" font-family="var(--font-mono)">`
  );

  // edges
  for (const [a, b] of edgesOf(nav)) {
    const pa = pos.get(a), pb = pos.get(b);
    if (!pa || !pb) continue;
    const key = a < b ? `${a}|${b}` : `${b}|${a}`;
    const isRoute = pathSet.has(key);
    parts.push(
      `<line x1="${pa.x + NODE_W / 2}" y1="${pa.y + NODE_H / 2}" ` +
      `x2="${pb.x + NODE_W / 2}" y2="${pb.y + NODE_H / 2}" ` +
      `stroke="${isRoute ? "var(--accent)" : "var(--hairline)"}" ` +
      `stroke-width="${isRoute ? 2 : 1}" ` +
      `${isRoute ? 'stroke-dasharray="4 3"' : ""} />`
    );
  }

  // nodes
  for (const n of nodes) {
    const p = pos.get(n.id);
    const isFrom = n.id === nav.from;
    const isTo = n.id === nav.to;
    const fill = isTo ? "var(--info-soft)" :
                 isFrom ? "var(--panel-3)" : "var(--panel-2)";
    const stroke = isTo ? "var(--accent)" :
                   isFrom ? "var(--info)" : "var(--hairline)";
    parts.push(
      `<rect x="${p.x}" y="${p.y}" width="${NODE_W}" height="${NODE_H}" ` +
      `rx="4" fill="${fill}" stroke="${stroke}" />`
    );
    parts.push(
      `<text x="${p.x + NODE_W / 2}" y="${p.y + NODE_H / 2 + 4}" ` +
      `text-anchor="middle" font-size="10" fill="var(--text)">` +
      `${escapeXml(n.label || n.id)}</text>`
    );
  }

  parts.push("</svg>");
  els.gateNav.innerHTML = parts.join("");

  // route label
  if (path.length >= 2) {
    els.gateRouteLabel.textContent =
      `${nav.from} → ${nav.to} · ${nav.minutes ?? "?"} min · ${path.length - 1} hops`;
  } else {
    els.gateRouteLabel.textContent = "no route";
  }
}

function escapeXml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}