// src/api/backend.js
// Client for Empirical backend features on Render:
// terminal routing, boarding-pass parsing, ripple cascade, health/metrics/history.

const API_BASE = "https://empirical-api-fjhg.onrender.com";

async function fetchJson(url, options = {}, timeoutMs = 12000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchBackendTerminalRoute({
  origin = "CURB_W",
  gate = "29",
  mode = "fastest",
  securitySurge = 0,
} = {}) {
  return fetchJson(`${API_BASE}/api/terminal/route`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      origin,
      gate,
      mode,
      security_surge: Number(securitySurge) || 0,
    }),
  });
}

export async function fetchBackendBoardingPass(text = "") {
  return fetchJson(`${API_BASE}/api/boarding-pass/parse`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text: String(text || "") }),
  });
}

export async function fetchBackendRipple({
  flight = "EY353",
  delayMin = 0,
  securitySurgeMin = 0,
  notamReroute = false,
} = {}) {
  const qs = new URLSearchParams({
    flight,
    delay_min: String(Number(delayMin) || 0),
    security_surge_min: String(Number(securitySurgeMin) || 0),
    notam_reroute: String(Boolean(notamReroute)),
  });
  return fetchJson(`${API_BASE}/api/ripple/simulate?${qs.toString()}`);
}

export async function fetchBackendHealthBundle() {
  const safe = (p) => p.catch(() => null);
  const [metrics, providers, vohsStatus, vohsHistory] = await Promise.all([
    safe(fetchJson(`${API_BASE}/api/metrics`, {}, 8000)),
    safe(fetchJson(`${API_BASE}/api/providers/status`, {}, 8000)),
    safe(fetchJson(`${API_BASE}/api/vohs/status`, {}, 8000)),
    safe(fetchJson(`${API_BASE}/api/vohs/history`, {}, 8000)),
  ]);
  return { metrics, providers, vohsStatus, vohsHistory };
}