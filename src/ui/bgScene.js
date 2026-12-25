// src/ui/bgScene.js
// Interactive 3D Aviation Motion Scene (Canvas 2D, zero deps).
// Touch & mouse reactive 3D camera, 3D commercial airliners with nav strobes,
// contrails, runway approach lights, volumetric cloud layers & radar sweep.

let canvas, ctx;
let width = 0, height = 0, dpr = 1;
let rafId = null;
let running = false;
let mood = "nominal";
let time = 0;
let lastTs = 0;

// Interactive camera state (mouse / touch reactive)
let targetYaw = 0, targetPitch = 0;
let yaw = 0, pitch = 0;
let pointerX = 0, pointerY = 0;
let isDragging = false;
let lastDragX = 0, lastDragY = 0;

// Tap / click radar pings
const pings = [];

const FOV = 520;
const CY_RATIO = 0.44;

// Background cloud/sky photo layer (real aviation atmosphere, graceful fallback)
const skyImg = new Image();
skyImg.crossOrigin = "anonymous";
skyImg.src = "https://images.unsplash.com/photo-1504150558240-0b4fd8946624?auto=format&fit=crop&w=1800&q=80";

// 3D Commercial Airliners flying in airspace
const planes = [
  { x: -520, y: -110, z: 260, vx: 78, vy: 6,   vz: -18, bank: 0.18, scale: 1.0,  color: [56, 189, 248],  livery: "cyan",   phase: 0.1 },
  { x: 480,  y: 120,  z: 320, vx: -72, vy: -8, vz: -14, bank: -0.16, scale: 1.15, color: [16, 185, 129],  livery: "emerald",phase: 1.4 },
  { x: -360, y: 160,  z: 440, vx: 64,  vy: -5, vz: -12, bank: 0.12, scale: 0.9,  color: [129, 140, 248], livery: "violet", phase: 2.2 },
  { x: 420,  y: -170, z: 360, vx: -68, vy: 7,  vz: -15, bank: -0.2, scale: 1.25, color: [245, 158, 11],  livery: "gold",   phase: 3.1 },
  { x: -120, y: 220,  z: 520, vx: 60,  vy: -6, vz: -16, bank: 0.08, scale: 0.85, color: [56, 189, 248],  livery: "cyan",   phase: 4.0 },
  { x: 240,  y: -60,  z: 210, vx: -55, vy: 4,  vz: -10, bank: -0.14, scale: 1.35, color: [244, 63, 94],  livery: "crimson",phase: 5.2 },
];

// Volumetric clouds / mist banks
const clouds = [];
for (let i = 0; i < 14; i++) {
  clouds.push({
    x: (Math.random() - 0.5) * 1600,
    y: 40 + Math.random() * 260,
    z: 200 + Math.random() * 950,
    r: 90 + Math.random() * 140,
  });
}

// 3D runway approach strobe lights along horizon
const approachLights = [];
for (let i = 0; i < 16; i++) {
  approachLights.push({ z: 120 + i * 78 });
}

function resize() {
  if (!canvas) return;
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  width = window.innerWidth;
  height = window.innerHeight;
  canvas.width = Math.floor(width * dpr);
  canvas.height = Math.floor(height * dpr);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function palette() {
  if (mood === "rerouted") return { a: [244, 63, 94], b: [129, 140, 248] };
  if (mood === "delayed" || mood === "congested") return { a: [245, 158, 11], b: [56, 189, 248] };
  return { a: [56, 189, 248], b: [16, 185, 129] };
}

// 3D projection with interactive camera pitch/yaw
function project(x, y, z) {
  const zz = Math.max(45, z);
  const s = FOV / zz;
  const cx = width * 0.5;
  const cy = height * CY_RATIO;

  // Parallax offset from camera yaw & pitch
  const px = x + yaw * 420;
  const py = y + pitch * 300;

  return {
    x: cx + px * s,
    y: cy + py * s,
    s,
    z: zz,
  };
}

function drawCockpitFrame(cx, cy) {
  // Subtle HUD horizon pitch ladder & compass tick marks
  ctx.save();
  ctx.strokeStyle = "rgba(120, 190, 255, 0.16)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx - 80, cy);
  ctx.lineTo(cx - 25, cy);
  ctx.moveTo(cx + 25, cy);
  ctx.lineTo(cx + 80, cy);
  ctx.stroke();

  // Pitch ticks
  const pitchShift = pitch * 260;
  for (const off of [-120, -60, 60, 120]) {
    const y = cy + off + pitchShift;
    if (y < 70 || y > height - 70) continue;
    const w = Math.abs(off) === 60 ? 28 : 42;
    ctx.beginPath();
    ctx.moveTo(cx - w, y);
    ctx.lineTo(cx - 10, y);
    ctx.moveTo(cx + 10, y);
    ctx.lineTo(cx + w, y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawRunwayApproach(dt) {
  const pal = palette();
  const [ar, ag, ab] = pal.a;
  const [br, bg, bb] = pal.b;

  // Perspective runway corridor extending from horizon toward camera
  for (const l of approachLights) {
    l.z -= 110 * dt * 0.016;
    if (l.z < 90) l.z += 16 * 78;

    const fade = Math.max(0, 1 - l.z / 1300);
    const blink = 0.55 + 0.45 * Math.sin(time * 8 - l.z * 0.02);
    const alpha = fade * blink * 0.85;
    if (alpha < 0.04) continue;

    // Centerline sequenced flashers (white/gold)
    const pCenter = project(0, 255, l.z);
    ctx.fillStyle = `rgba(255, 245, 210, ${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(pCenter.x, pCenter.y, Math.max(1.2, 4.5 * pCenter.s), 0, Math.PI * 2);
    ctx.fill();

    // Runway edge lights (left green/cyan, right amber/blue)
    const pLeft = project(-150, 255, l.z);
    const pRight = project(150, 255, l.z);
    ctx.fillStyle = `rgba(${br},${bg},${bb},${(alpha * 0.75).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(pLeft.x, pLeft.y, Math.max(1, 2.8 * pLeft.s), 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = `rgba(${ar},${ag},${ab},${(alpha * 0.75).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(pRight.x, pRight.y, Math.max(1, 2.8 * pRight.s), 0, Math.PI * 2);
    ctx.fill();
  }
}

// Draw a detailed 3D airliner silhouette (fuselage, swept wings, tail, engines, nav strobes)
function drawAirliner(p, dt) {
  const pos = project(p.x, p.y, p.z);
  if (pos.x < -180 || pos.x > width + 180 || pos.y < -140 || pos.y > height + 140) return;

  const s = pos.s * p.scale;
  if (s < 0.12) return;

  const heading = Math.atan2(p.vy, p.vx);
  const size = 68 * s;

  // Contrail / jet wash behind aircraft
  const trailLen = 220 * s;
  const backX = pos.x - Math.cos(heading) * trailLen;
  const backY = pos.y - Math.sin(heading) * trailLen;
  const grad = ctx.createLinearGradient(pos.x, pos.y, backX, backY);
  grad.addColorStop(0, `rgba(${p.color[0]},${p.color[1]},${p.color[2]},0.55)`);
  grad.addColorStop(0.4, `rgba(${p.color[0]},${p.color[1]},${p.color[2]},0.18)`);
  grad.addColorStop(1, "rgba(0,0,0,0)");
  ctx.strokeStyle = grad;
  ctx.lineWidth = Math.max(1.5, 9 * s);
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(pos.x, pos.y);
  ctx.lineTo(backX, backY);
  ctx.stroke();

  // Soft engine/airframe glow halo
  const halo = ctx.createRadialGradient(pos.x, pos.y, 1, pos.x, pos.y, size * 1.4);
  halo.addColorStop(0, `rgba(${p.color[0]},${p.color[1]},${p.color[2]},0.38)`);
  halo.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(pos.x, pos.y, size * 1.4, 0, Math.PI * 2);
  ctx.fill();

  // Draw aircraft body in local coords
  ctx.save();
  ctx.translate(pos.x, pos.y);
  ctx.rotate(heading);
  ctx.scale(s, s);

  // Wing sweep (banked slightly with camera yaw)
  const bank = p.bank + yaw * 0.45;
  ctx.rotate(bank * 0.35);

  // Swept main wings
  ctx.fillStyle = "rgba(225, 238, 255, 0.92)";
  ctx.beginPath();
  ctx.moveTo(-8, 0);
  ctx.lineTo(-24, -56);
  ctx.lineTo(-14, -58);
  ctx.lineTo(14, -6);
  ctx.lineTo(10, 6);
  ctx.lineTo(-14, 58);
  ctx.lineTo(-24, 56);
  ctx.closePath();
  ctx.fill();

  // Horizontal stabilizer (tail wings)
  ctx.beginPath();
  ctx.moveTo(-38, 0);
  ctx.lineTo(-48, -22);
  ctx.lineTo(-42, -23);
  ctx.lineTo(-30, -4);
  ctx.lineTo(-30, 4);
  ctx.lineTo(-42, 23);
  ctx.lineTo(-48, 22);
  ctx.closePath();
  ctx.fill();

  // Fuselage
  ctx.fillStyle = "#f8fbff";
  ctx.beginPath();
  ctx.ellipse(4, 0, 42, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Tail fin (vertical stabilizer) offset for 3D perspective
  ctx.fillStyle = `rgba(${p.color[0]},${p.color[1]},${p.color[2]},0.95)`;
  ctx.beginPath();
  ctx.moveTo(-30, 0);
  ctx.lineTo(-44, -16);
  ctx.lineTo(-38, -18);
  ctx.lineTo(-22, 0);
  ctx.closePath();
  ctx.fill();

  // Twin turbofan engines under wings
  ctx.fillStyle = "#38bdf8";
  ctx.beginPath();
  ctx.ellipse(-4, -24, 6, 3.2, 0, 0, Math.PI * 2);
  ctx.ellipse(-4, 24, 6, 3.2, 0, 0, Math.PI * 2);
  ctx.fill();

  // Navigation lights: port RED, starboard GREEN, tail WHITE strobe
  const strobe = Math.sin(time * 12 + p.phase * 3) > 0.4;
  // Port wingtip (red)
  ctx.fillStyle = "#ff3b5c";
  ctx.beginPath();
  ctx.arc(-20, -56, strobe ? 4.5 : 2.5, 0, Math.PI * 2);
  ctx.fill();

  // Starboard wingtip (green)
  ctx.fillStyle = "#22c55e";
  ctx.beginPath();
  ctx.arc(-20, 56, strobe ? 4.5 : 2.5, 0, Math.PI * 2);
  ctx.fill();

  // Tail white anti-collision strobe
  if (strobe) {
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(-46, 0, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawClouds() {
  // Soft volumetric mist layers for aviation sky depth
  for (const c of clouds) {
    c.z -= 8 * 0.016;
    if (c.z < 90) c.z += 950;
    const p = project(c.x, c.y, c.z);
    const r = c.r * p.s;
    if (r < 4) continue;
    const g = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, r);
    g.addColorStop(0, "rgba(130, 175, 255, 0.065)");
    g.addColorStop(0.6, "rgba(80, 120, 210, 0.03)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPings(dt) {
  for (let i = pings.length - 1; i >= 0; i--) {
    const p = pings[i];
    p.r += 240 * (dt / 1000);
    p.alpha -= 1.4 * (dt / 1000);
    if (p.alpha <= 0) {
      pings.splice(i, 1);
      continue;
    }
    const pal = palette();
    ctx.strokeStyle = `rgba(${pal.a[0]},${pal.a[1]},${pal.a[2]},${p.alpha.toFixed(3)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawScene(dt) {
  const pal = palette();
  const [ar, ag, ab] = pal.a;

  // Smooth camera easing toward pointer / drag
  yaw += (targetYaw - yaw) * 0.08;
  pitch += (targetPitch - pitch) * 0.08;

  // 1. Deep twilight aviation sky
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, "#02040b");
  sky.addColorStop(0.42, "#071224");
  sky.addColorStop(0.62, "#0c1e38");
  sky.addColorStop(1, "#030611");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  // Optional real aviation sky photo overlay (if loaded)
  if (skyImg.complete && skyImg.naturalWidth > 0) {
    ctx.save();
    ctx.globalAlpha = 0.26;
    // Parallax shift with pointer
    const ox = -pointerX * 18;
    const oy = -pointerY * 12;
    ctx.drawImage(skyImg, ox - 30, oy - 20, width + 60, height + 40);
    ctx.restore();
  }

  // 2. Horizon glow
  const cx = width * 0.5;
  const cy = height * CY_RATIO;
  const glow = ctx.createRadialGradient(cx, cy, 10, cx, cy, Math.max(width, height) * 0.65);
  glow.addColorStop(0, `rgba(${ar},${ag},${ab},0.28)`);
  glow.addColorStop(0.4, "rgba(56, 189, 248, 0.10)");
  glow.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // 3. Clouds
  drawClouds();

  // 4. 3D runway approach lights
  drawRunwayApproach(dt);

  // 5. Cockpit HUD horizon ticks
  drawCockpitFrame(cx, cy);

  // 6. Sort planes by depth and draw 3D airliners
  const sorted = [...planes].sort((a, b) => b.z - a.z);
  for (const p of sorted) {
    p.x += p.vx * dt * 0.016;
    p.y += p.vy * dt * 0.016;
    p.z += p.vz * dt * 0.016;

    // Wrap around airspace
    if (p.x > 680) p.x = -680;
    if (p.x < -680) p.x = 680;
    if (p.z < 110) p.z = 680;

    drawAirliner(p, dt);
  }

  // 7. Interactive tap/click radar ripples
  drawPings(dt);

  // 8. Subtle vignette
  const vig = ctx.createRadialGradient(cx, cy, Math.min(width, height) * 0.3, cx, cy, Math.max(width, height) * 0.82);
  vig.addColorStop(0, "rgba(0,0,0,0)");
  vig.addColorStop(1, "rgba(2,4,10,0.56)");
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, width, height);
}

function loop(ts) {
  if (!running) return;
  const dt = Math.min(32, ts - lastTs || 16);
  lastTs = ts;
  time += dt * 0.001;
  drawScene(dt);
  rafId = requestAnimationFrame(loop);
}

export function setBgMood(nextMood) {
  mood = nextMood || "nominal";
}

export function initBackgroundScene() {
  canvas = document.getElementById("bgCanvas");
  if (!canvas) return;
  ctx = canvas.getContext("2d");
  resize();
  window.addEventListener("resize", resize);

  // -------- Touch & Mouse Reactive Camera + Tap Radar --------
  window.addEventListener("pointermove", (e) => {
    pointerX = (e.clientX / width - 0.5) * 2;
    pointerY = (e.clientY / height - 0.5) * 2;
    if (!isDragging) {
      targetYaw = pointerX * 0.55;
      targetPitch = pointerY * 0.35;
    }
  });

  window.addEventListener("pointerdown", (e) => {
    // Let buttons/inputs work normally; only trigger drag/ping on background or stage
    const tag = (e.target && e.target.tagName) || "";
    const isInteractive = ["BUTTON", "INPUT", "SELECT", "A", "TEXTAREA"].includes(tag);
    if (isInteractive) return;

    // Spawn radar ping at touch/click point
    pings.push({ x: e.clientX, y: e.clientY, r: 6, alpha: 0.85 });

    // Begin drag state
    isDragging = true;
    lastDragX = e.clientX;
    lastDragY = e.clientY;
  });

  window.addEventListener("pointermove", (e) => {
    if (!isDragging) return;
    const dx = e.clientX - lastDragX;
    const dy = e.clientY - lastDragY;
    lastDragX = e.clientX;
    lastDragY = e.clientY;

    targetYaw = Math.max(-1.1, Math.min(1.1, targetYaw + dx * 0.004));
    targetPitch = Math.max(-0.7, Math.min(0.7, targetPitch + dy * 0.003));
  });

  const endDrag = () => { isDragging = false; };
  window.addEventListener("pointerup", endDrag);
  window.addEventListener("pointercancel", endDrag);

  // Touch tilt support on mobile
  window.addEventListener("touchmove", (e) => {
    if (!e.touches || !e.touches[0]) return;
    const t = e.touches[0];
    pointerX = (t.clientX / width - 0.5) * 2;
    pointerY = (t.clientY / height - 0.5) * 2;
    if (!isDragging) {
      targetYaw = pointerX * 0.6;
      targetPitch = pointerY * 0.4;
    }
  }, { passive: true });

  const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduced) {
    drawScene(16);
    return;
  }

  running = true;
  lastTs = 0;
  rafId = requestAnimationFrame(loop);

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      running = false;
      if (rafId) cancelAnimationFrame(rafId);
    } else if (!running) {
      running = true;
      lastTs = 0;
      rafId = requestAnimationFrame(loop);
    }
  });
}