// src/ui/gateNav.js
// VOHS Terminal SVG floorplan + animated shortest-path route highlight.

const NODE_W = 62;
const NODE_H = 26;
const PAD = 24;

function edgesOf(nav) {
  return Array.isArray(nav.edges) ? nav.edges : [];
}

function findPath(nav, from, to) {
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

function escapeXml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function renderGateNav(state, els) {
  const nav = state.gateNav || { from: null, to: null, nodes: [], edges: [] };
  const nodes = nav.nodes || [];

  if (nodes.length === 0) {
    els.gateNav.innerHTML = `<div class="faint mono" style="padding:8px">Select a DEEP flight to view VOHS terminal walking map</div>`;
    els.gateRouteLabel.textContent = "--";
    return;
  }

  const path = findPath(nav, nav.from, nav.to);
  const pathSet = new Set();
  for (let i = 0; i < path.length - 1; i++) {
    const a = path[i], b = path[i + 1];
    pathSet.add(a < b ? `${a}|${b}` : `${b}|${a}`);
  }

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

  const parts = [];
  parts.push(
    `<svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}" ` +
    `preserveAspectRatio="xMinYMin meet" font-family="var(--font-mono)" style="max-height:240px">`
  );

  // Background grid lines
  parts.push(`
    <defs>
      <pattern id="termGrid" width="24" height="24" patternUnits="userSpaceOnUse">
        <path d="M 24 0 L 0 0 0 24" fill="none" stroke="rgba(120,165,255,0.06)" stroke-width="1"/>
      </pattern>
    </defs>
    <rect width="${w}" height="${h}" fill="url(#termGrid)" rx="8"/>
  `);

  // Edges
  for (const [a, b] of edgesOf(nav)) {
    const pa = pos.get(a), pb = pos.get(b);
    if (!pa || !pb) continue;
    const key = a < b ? `${a}|${b}` : `${b}|${a}`;
    const isRoute = pathSet.has(key);
    const x1 = pa.x + NODE_W / 2;
    const y1 = pa.y + NODE_H / 2;
    const x2 = pb.x + NODE_W / 2;
    const y2 = pb.y + NODE_H / 2;

    if (isRoute) {
      parts.push(
        `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" ` +
        `stroke="rgba(56,189,248,0.22)" stroke-width="6" stroke-linecap="round"/>` +
        `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" ` +
        `stroke="var(--accent)" stroke-width="2.5" stroke-dasharray="6 5" stroke-linecap="round" ` +
        `class="gate-route-line"/>`
      );
    } else {
      parts.push(
        `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" ` +
        `stroke="rgba(120,165,255,0.18)" stroke-width="1.5"/>`
      );
    }
  }

  // Nodes
  for (const n of nodes) {
    const p = pos.get(n.id);
    const isFrom = n.id === nav.from;
    const isTo = n.id === nav.to;
    const fill = isTo ? "rgba(56,189,248,0.22)" :
      isFrom ? "rgba(16,185,129,0.18)" : "rgba(18,29,51,0.9)";
    const stroke = isTo ? "var(--accent)" :
      isFrom ? "var(--ok)" : "rgba(120,165,255,0.3)";

    parts.push(
      `<rect x="${p.x}" y="${p.y}" width="${NODE_W}" height="${NODE_H}" ` +
      `rx="6" fill="${fill}" stroke="${stroke}" stroke-width="${isTo || isFrom ? 2 : 1}"/>`
    );
    parts.push(
      `<text x="${p.x + NODE_W / 2}" y="${p.y + NODE_H / 2 + 4}" ` +
      `text-anchor="middle" font-size="10" font-weight="${isTo ? 700 : 500}" fill="var(--text)">` +
      `${escapeXml(n.label || n.id)}</text>`
    );
  }

  parts.push("</svg>");
  els.gateNav.innerHTML = parts.join("");

  if (path.length >= 2) {
    els.gateRouteLabel.textContent =
      `${nav.from} → ${nav.to} · ${nav.minutes ?? 6} min walk · ${path.length - 1} stops`;
  } else {
    els.gateRouteLabel.textContent = "no route";
  }
}