// src/ui/bgScene.js
// Realistic WebGL/Three.js 3D aviation background for Empirical (VOHS / RGIA):
// PBR metallic 3D airliners, wet reflective runway, sequenced approach strobes,
// PAPI lights, 3D ATC tower & terminal, volumetric fog, camera parallax,
// takeoff/landing/cruise loops, mood-reactive lighting. Zero backend cost.

import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js";

let canvas, renderer, scene, camera;
let width = 0, height = 0;
let rafId = null;
let running = false;
let lastTs = 0;
let elapsed = 0;

let currentMood = "nominal";
let targetColors = {
  skyTop: new THREE.Color(0x02040b),
  skyHorizon: new THREE.Color(0x0b203c),
  fog: new THREE.Color(0x040914),
  accentA: new THREE.Color(0x38bdf8),
  accentB: new THREE.Color(0x10b981),
  keyLight: new THREE.Color(0x6bb8ff),
};

let targetYaw = 0, targetPitch = 0;
let yaw = 0, pitch = 0;
let dragX = null, dragStartYaw = 0;

let skyMat, fog;
let runwayEdgeLights = [];
let approachStrobes = [];
let papiLights = [];
let terminalWindows = [];
let towerBeacon;
let aircraftList = [];
let towerRadar;
let glowTex, starPoints;
let moonSprite;
let strobeTimer = 0;

function makeGlowTexture() {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const g = c.getContext("2d");
  const grad = g.createRadialGradient(64, 64, 2, 64, 64, 64);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.25, "rgba(255,255,255,0.75)");
  grad.addColorStop(0.55, "rgba(255,255,255,0.22)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeAsphaltTexture() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const g = c.getContext("2d");
  g.fillStyle = "#080b12";
  g.fillRect(0, 0, 512, 512);

  // subtle asphalt grain & wet streaks
  for (let i = 0; i < 9000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 10 + Math.floor(Math.random() * 22);
    g.fillStyle = `rgba(${v},${v + 4},${v + 12},0.35)`;
    g.fillRect(x, y, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }
  // faint tire/wet reflection streaks
  for (let i = 0; i < 24; i++) {
    const x = Math.random() * 512;
    const grad = g.createLinearGradient(x, 0, x + 30, 512);
    grad.addColorStop(0, "rgba(120,180,255,0.04)");
    grad.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = grad;
    g.fillRect(x, 0, 10 + Math.random() * 25, 512);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 10);
  return tex;
}

function makeEnvTexture() {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 512;
  const g = c.getContext("2d");
  const grad = g.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, "#01030a");
  grad.addColorStop(0.45, "#071428");
  grad.addColorStop(0.56, "#14355a");
  grad.addColorStop(0.62, "#0a1a30");
  grad.addColorStop(1, "#02040a");
  g.fillStyle = grad;
  g.fillRect(0, 0, 1024, 512);

  // glow reflections around horizon
  for (let i = 0; i < 8; i++) {
    const x = (i / 8) * 1024 + 40;
    const rg = g.createRadialGradient(x, 280, 2, x, 280, 120);
    rg.addColorStop(0, i % 2 ? "rgba(56,189,248,0.35)" : "rgba(245,158,11,0.22)");
    rg.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = rg;
    g.fillRect(x - 140, 140, 280, 280);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function glowSprite(color, scale = 3, opacity = 1) {
  const mat = new THREE.SpriteMaterial({
    map: glowTex,
    color,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(scale, scale, 1);
  return sp;
}

function createSkyDome() {
  skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTop: { value: targetColors.skyTop.clone() },
      uHorizon: { value: targetColors.skyHorizon.clone() },
      uAccent: { value: targetColors.accentA.clone() },
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying vec3 vWorldPos;
      uniform vec3 uTop;
      uniform vec3 uHorizon;
      uniform vec3 uAccent;
      uniform float uTime;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
        float horizonBand = smoothstep(0.0, 0.62, h) * (1.0 - smoothstep(0.45, 0.95, h));
        vec3 col = mix(uTop, uHorizon, pow(1.0 - abs(dir.y), 4.0));
        col += uAccent * horizonBand * 0.22;

        // subtle high-altitude milky haze
        float band = exp(-pow((dir.y - 0.28) * 6.0, 2.0));
        col += vec3(0.04, 0.08, 0.16) * band;

        // faint star dust
        vec2 uv = dir.xz / max(0.2, abs(dir.y) + 0.35) * 34.0;
        float star = step(0.9975, hash(floor(uv))) * smoothstep(0.08, 0.45, dir.y);
        col += vec3(0.75, 0.88, 1.0) * star * 0.7;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1800, 32, 20), skyMat);
  scene.add(dome);
}

function createStars() {
  const count = 1100;
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const r = 900 + Math.random() * 700;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.random() * Math.PI * 0.42; // upper hemisphere
    pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    pos[i * 3 + 1] = r * Math.cos(phi) * 0.75 + 80;
    pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    color: 0xcfe6ff,
    size: 1.7,
    map: glowTex,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  starPoints = new THREE.Points(geo, mat);
  scene.add(starPoints);

  // Soft moon / distant city glow
  moonSprite = glowSprite(0xbfe3ff, 130, 0.5);
  moonSprite.position.set(-520, 360, -1150);
  scene.add(moonSprite);
}

function createGroundAndRunway() {
  const asphalt = makeAsphaltTexture();

  // Apron / ground plane
  const groundMat = new THREE.MeshStandardMaterial({
    map: asphalt,
    color: 0x111827,
    roughness: 0.3,
    metalness: 0.62,
    envMapIntensity: 1.35,
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(2600, 2600), groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.02;
  scene.add(ground);

  // Main Runway 09/27 strip
  const rwyMat = new THREE.MeshStandardMaterial({
    map: asphalt,
    color: 0x0b0f18,
    roughness: 0.22,
    metalness: 0.72,
    envMapIntensity: 1.7,
  });
  const runway = new THREE.Mesh(new THREE.PlaneGeometry(48, 1650), rwyMat);
  runway.rotation.x = -Math.PI / 2;
  runway.position.set(0, 0.02, -620);
  scene.add(runway);

  // Centerline dashed lights
  const dashGeo = new THREE.BoxGeometry(0.7, 0.06, 16);
  const dashMat = new THREE.MeshStandardMaterial({
    color: 0xdbeafe,
    emissive: 0x7dd3fc,
    emissiveIntensity: 1.8,
    roughness: 0.4,
  });
  for (let z = 150; z > -1350; z -= 42) {
    const dash = new THREE.Mesh(dashGeo, dashMat);
    dash.position.set(0, 0.06, z);
    scene.add(dash);
  }

  // Threshold piano keys near z=-220
  for (let i = -4; i <= 4; i++) {
    if (i === 0) continue;
    const key = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 0.06, 20),
      dashMat
    );
    key.position.set(i * 4.4, 0.055, -235);
    scene.add(key);
  }

  // Runway edge lights along both edges
  const edgeGeo = new THREE.SphereGeometry(0.55, 10, 10);
  const colors = [0x38bdf8, 0x10b981, 0xf59e0b];
  for (let z = 180; z > -1400; z -= 46) {
    for (const side of [-23.5, 23.5]) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: side < 0 ? 0x38bdf8 : 0xf59e0b,
        emissiveIntensity: 2.4,
      });
      const bulb = new THREE.Mesh(edgeGeo, mat);
      bulb.position.set(side, 0.35, z);
      scene.add(bulb);
      const gl = glowSprite(side < 0 ? 0x38bdf8 : 0xf59e0b, 3.6, 0.72);
      gl.position.set(side, 0.45, z);
      scene.add(gl);
      runwayEdgeLights.push({ bulb, glow: gl, baseZ: z });
    }
  }

  // Sequenced approach lighting system (ALS "rabbit" strobes)
  const strobeGeo = new THREE.SphereGeometry(0.5, 8, 8);
  for (let i = 0; i < 22; i++) {
    const z = -180 - i * 48;
    const mat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xffffff,
      emissiveIntensity: 0.2,
    });
    const bulb = new THREE.Mesh(strobeGeo, mat);
    bulb.position.set(0, 2.8, z);
    scene.add(bulb);

    const glow = glowSprite(0xffffff, 5.5, 0.05);
    glow.position.set(0, 2.8, z);
    scene.add(glow);

    approachStrobes.push({ bulb, glow, index: i, mat });
  }

  // PAPI lights (left side of runway, 4 lights: red/white)
  const papiConfig = [
    { color: 0xff3b5c, z: -120 },
    { color: 0xff3b5c, z: -120 },
    { color: 0xffffff, z: -120 },
    { color: 0xffffff, z: -120 },
  ];
  papiConfig.forEach((p, idx) => {
    const m = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: p.color,
      emissiveIntensity: 3,
    });
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.55, 8, 8), m);
    b.position.set(-34, 1.1, p.z + idx * 2.4);
    scene.add(b);
    const g = glowSprite(p.color, 4.2, 0.75);
    g.position.copy(b.position);
    scene.add(g);
    papiLights.push({ b, g });
  });
}

function buildTerminalAndTower() {
  const terminalGroup = new THREE.Group();

  // T4 inspired curved terminal building
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x0b1324,
    roughness: 0.42,
    metalness: 0.55,
    envMapIntensity: 1.2,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0f2848,
    emissive: 0x1b5f91,
    emissiveIntensity: 0.7,
    roughness: 0.15,
    metalness: 0.8,
  });

  const main = new THREE.Mesh(new THREE.BoxGeometry(360, 24, 54), bodyMat);
  main.position.set(-160, 12, -520);
  terminalGroup.add(main);

  // curved roof
  const roof = new THREE.Mesh(
    new THREE.CylinderGeometry(40, 40, 210, 24, 1, false, 0, Math.PI),
    bodyMat
  );
  roof.rotation.z = Math.PI / 2;
  roof.position.set(-160, 34, -520);
  terminalGroup.add(roof);

  // Pier B/C fingers
  const pier1 = new THREE.Mesh(new THREE.BoxGeometry(110, 18, 130), bodyMat);
  pier1.position.set(90, 9, -540);
  terminalGroup.add(pier1);

  const pier2 = new THREE.Mesh(new THREE.BoxGeometry(110, 18, 130), bodyMat);
  pier2.position.set(-380, 9, -470);
  terminalGroup.add(pier2);

  // Glass facade strips + lit cabin windows (emissive rows)
  for (let i = 0; i < 26; i++) {
    const wx = -315 + i * 12.2;
    const winMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: i % 5 === 0 ? 0xf59e0b : 0x38bdf8,
      emissiveIntensity: 1.6,
    });
    const w = new THREE.Mesh(new THREE.BoxGeometry(5.8, 3.2, 0.6), winMat);
    w.position.set(wx, 15, -492.6);
    terminalGroup.add(w);
    terminalWindows.push({ mesh: w, mat: winMat, phase: Math.random() * 6 });
  }

  // Jet bridges (simple 3D corridors)
  for (const offset of [-260, -140, -20, 70, 170]) {
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(10, 5.5, 34), bodyMat);
    bridge.position.set(offset, 6.5, -470);
    bridge.rotation.y = 0.22;
    terminalGroup.add(bridge);
  }

  // ATC Control Tower (tall realistic silhouette + glass cab + radar + red beacon)
  const towerMat = new THREE.MeshStandardMaterial({
    color: 0x111c33,
    roughness: 0.38,
    metalness: 0.65,
  });
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(4.2, 7.5, 96, 16),
    towerMat
  );
  shaft.position.set(-60, 48, -430);
  terminalGroup.add(shaft);

  const cab = new THREE.Mesh(
    new THREE.CylinderGeometry(13, 10, 12, 16),
    glassMat
  );
  cab.position.set(-60, 102, -430);
  terminalGroup.add(cab);

  const cabRoof = new THREE.Mesh(
    new THREE.CylinderGeometry(14.5, 14.5, 2.4, 16),
    towerMat
  );
  cabRoof.position.set(-60, 109, -430);
  terminalGroup.add(cabRoof);

  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 22, 6), towerMat);
  mast.position.set(-60, 120, -430);
  terminalGroup.add(mast);

  // Rotating surveillance radar
  towerRadar = new THREE.Group();
  const radarBar = new THREE.Mesh(
    new THREE.BoxGeometry(12, 1.8, 1.4),
    new THREE.MeshStandardMaterial({
      color: 0x9fb4d8,
      metalness: 0.8,
      roughness: 0.25,
    })
  );
  towerRadar.add(radarBar);
  towerRadar.position.set(-60, 114, -430);
  terminalGroup.add(towerRadar);

  // Red tower beacon
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xff2a4a,
    emissiveIntensity: 4,
  });
  towerBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.95, 10, 10), beaconMat);
  towerBeacon.position.set(-60, 131.5, -430);
  terminalGroup.add(towerBeacon);
  const beaconGlow = glowSprite(0xff3b5c, 8, 0.85);
  beaconGlow.position.copy(towerBeacon.position);
  terminalGroup.add(beaconGlow);
  towerBeacon.userData.glow = beaconGlow;

  // Distant city / airport perimeter light poles
  for (let i = 0; i < 18; i++) {
    const px = -620 + i * 74;
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.2, 18, 6),
      towerMat
    );
    pole.position.set(px, 9, -680 - (i % 3) * 25);
    terminalGroup.add(pole);
    const lamp = glowSprite(i % 4 === 0 ? 0xf59e0b : 0x38bdf8, 3.2, 0.45);
    lamp.position.set(px, 19, -680 - (i % 3) * 25);
    terminalGroup.add(lamp);
  }

  // Secondary distant radar dome / ATC antenna
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(8, 16, 12),
    new THREE.MeshStandardMaterial({ color: 0xdbeafe, roughness: 0.35, metalness: 0.4 })
  );
  dome.position.set(-520, 18, -580);
  terminalGroup.add(dome);

  scene.add(terminalGroup);
}

// --- Procedural realistic 3D Airliner ---
function createAirliner({ scale = 1, isWidebody = false, tailColor = 0x38bdf8 } = {}) {
  const group = new THREE.Group();

  const fuselageMat = new THREE.MeshStandardMaterial({
    color: 0xeef5ff,
    metalness: 0.86,
    roughness: 0.22,
    envMapIntensity: 1.5,
  });
  const wingMat = new THREE.MeshStandardMaterial({
    color: 0xd8e3f5,
    metalness: 0.8,
    roughness: 0.28,
    envMapIntensity: 1.4,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x0b1220,
    metalness: 0.7,
    roughness: 0.3,
  });
  const engineMat = new THREE.MeshStandardMaterial({
    color: 0xb9c8e0,
    metalness: 0.85,
    roughness: 0.25,
  });

  const len = isWidebody ? 58 : 38;
  const radius = isWidebody ? 3.2 : 2.05;

  // Fuselage using LatheGeometry for realistic tapered nose & tail
  const pts = [];
  const segs = 26;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const x = (t - 0.5) * len;
    let r = radius;
    if (t < 0.18) {
      r = radius * Math.pow(t / 0.18, 0.55);
    } else if (t > 0.72) {
      const k = (t - 0.72) / 0.28;
      r = radius * (1 - 0.72 * k * k);
    }
    pts.push(new THREE.Vector2(Math.max(0.08, r), x));
  }
  const fuselage = new THREE.Mesh(new THREE.LatheGeometry(pts, 18), fuselageMat);
  fuselage.rotation.z = Math.PI / 2;
  group.add(fuselage);

  // Belly fairing
  const belly = new THREE.Mesh(
    new THREE.CapsuleGeometry(radius * 0.72, len * 0.42, 6, 10),
    fuselageMat
  );
  belly.rotation.z = Math.PI / 2;
  belly.position.y = -radius * 0.35;
  belly.scale.set(1, 1, 0.72);
  group.add(belly);

  // Cockpit windshield (dark glossy band near nose)
  const cockpit = new THREE.Mesh(
    new THREE.SphereGeometry(radius * 0.48, 12, 8),
    darkMat
  );
  cockpit.scale.set(1.35, 0.42, 0.85);
  cockpit.position.set(len * 0.4, radius * 0.22, 0);
  group.add(cockpit);

  // Cabin window strip (small emissive dots along sides)
  const winMat = new THREE.MeshStandardMaterial({
    color: 0xfff4d6,
    emissive: 0xffdf9e,
    emissiveIntensity: 1.2,
    roughness: 0.3,
  });
  const winCount = isWidebody ? 28 : 20;
  for (let i = 0; i < winCount; i++) {
    const wx = -len * 0.27 + (i / winCount) * len * 0.55;
    for (const side of [-1, 1]) {
      const w = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.06), winMat);
      w.position.set(wx, radius * 0.18, side * (radius * 0.98));
      group.add(w);
    }
  }

  // Swept main wings with dihedral & winglets
  const wingSpan = isWidebody ? 60 : 35;
  const wingShape = new THREE.Shape();
  wingShape.moveTo(0, 0);
  wingShape.lineTo(-wingSpan * 0.48, wingSpan * 0.16);
  wingShape.lineTo(-wingSpan * 0.5, wingSpan * 0.22);
  wingShape.lineTo(-wingSpan * 0.18, wingSpan * 0.25);
  wingShape.lineTo(wingSpan * 0.14, wingSpan * 0.04);
  wingShape.closePath();

  const wingExtrude = {
    depth: 0.42,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.08,
    bevelSegments: 2,
  };
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, wingExtrude);
  wingGeo.rotateX(Math.PI / 2);

  const leftWing = new THREE.Mesh(wingGeo, wingMat);
  leftWing.position.set(-2, 0.1, wingSpan * 0.06);
  leftWing.rotation.x = 0.09;
  leftWing.rotation.y = -0.12;
  group.add(leftWing);

  const rightWing = leftWing.clone();
  rightWing.scale.z = -1;
  rightWing.position.z = -wingSpan * 0.06;
  group.add(rightWing);

  // Winglets
  for (const side of [-1, 1]) {
    const wl = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 4.2, 0.25),
      wingMat
    );
    wl.position.set(-wingSpan * 0.44, 1.8, side * wingSpan * 0.48);
    wl.rotation.z = 0.25;
    wl.rotation.x = side * 0.25;
    group.add(wl);
  }

  // Twin turbofan engines under wings (bigger for widebody)
  const engPositions = isWidebody
    ? [
      { x: -2, z: 12.5 },
      { x: -2, z: -12.5 },
      { x: -11, z: 18.5 },
      { x: -11, z: -18.5 },
    ]
    : [
      { x: -1.5, z: 8.2 },
      { x: -1.5, z: -8.2 },
    ];

  const nacelleR = isWidebody ? 1.9 : 1.25;
  const nacelleL = isWidebody ? 7.2 : 4.8;

  for (const ep of engPositions) {
    const eng = new THREE.Group();
    const nacelle = new THREE.Mesh(
      new THREE.CylinderGeometry(nacelleR, nacelleR * 0.92, nacelleL, 14, 1, true),
      engineMat
    );
    nacelle.rotation.z = Math.PI / 2;
    eng.add(nacelle);

    const intake = new THREE.Mesh(
      new THREE.TorusGeometry(nacelleR, 0.22, 8, 14),
      darkMat
    );
    intake.rotation.y = Math.PI / 2;
    intake.position.x = nacelleL * 0.48;
    eng.add(intake);

    const core = new THREE.Mesh(
      new THREE.CylinderGeometry(nacelleR * 0.5, nacelleR * 0.35, nacelleL * 0.45, 10),
      darkMat
    );
    core.rotation.z = Math.PI / 2;
    core.position.x = -nacelleL * 0.55;
    eng.add(core);

    eng.position.set(ep.x, -nacelleR * 0.82, ep.z);
    group.add(eng);
  }

  // Horizontal stabilizers (tailplane)
  const hStabGeo = new THREE.BoxGeometry(7.5, 0.25, isWidebody ? 22 : 13);
  const hStab = new THREE.Mesh(hStabGeo, wingMat);
  hStab.position.set(-len * 0.43, 0.35, 0);
  hStab.rotation.y = isWidebody ? 0.18 : 0.14;
  group.add(hStab);

  // Vertical tail fin with airline tail color
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0);
  finShape.lineTo(-4.8, 0);
  finShape.lineTo(-7.4, isWidebody ? 9.8 : 7.2);
  finShape.lineTo(-4.4, isWidebody ? 10.2 : 7.5);
  finShape.closePath();
  const finGeo = new THREE.ExtrudeGeometry(finShape, { depth: 0.45, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 2 });
  finGeo.rotateY(Math.PI / 2);
  const finMat = new THREE.MeshStandardMaterial({
    color: 0x1a2742,
    metalness: 0.7,
    roughness: 0.25,
  });
  const fin = new THREE.Mesh(finGeo, finMat);
  fin.position.set(-len * 0.44, radius * 0.55, 0.22);
  group.add(fin);

  // Colored tail accent stripe
  const stripe = new THREE.Mesh(
    new THREE.BoxGeometry(1.2, (isWidebody ? 8.5 : 6.2), 0.5),
    new THREE.MeshStandardMaterial({
      color: tailColor,
      emissive: tailColor,
      emissiveIntensity: 0.25,
      metalness: 0.5,
      roughness: 0.3,
    })
  );
  stripe.position.set(-len * 0.46, radius * 0.95, 0.25);
  stripe.rotation.z = 0.22;
  group.add(stripe);

  // Navigation lights & glowing sprites: port RED, starboard GREEN, tail WHITE
  const navRedMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xff2444, emissiveIntensity: 4 });
  const navGreenMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x22ff66, emissiveIntensity: 4 });
  const navWhiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 3 });

  const portLight = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 8), navRedMat);
  portLight.position.set(-wingSpan * 0.45, 0.5, -wingSpan * 0.5);
  group.add(portLight);
  const portGlow = glowSprite(0xff2444, 4.2, 0.9);
  portGlow.position.copy(portLight.position);
  group.add(portGlow);

  const stbdLight = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 8), navGreenMat);
  stbdLight.position.set(-wingSpan * 0.45, 0.5, wingSpan * 0.5);
  group.add(stbdLight);
  const stbdGlow = glowSprite(0x22ff66, 4.2, 0.9);
  stbdGlow.position.copy(stbdLight.position);
  group.add(stbdGlow);

  const tailLight = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), navWhiteMat);
  tailLight.position.set(-len * 0.48, 0.6, 0);
  group.add(tailLight);
  const tailGlow = glowSprite(0xffffff, 3.6, 0.85);
  tailGlow.position.copy(tailLight.position);
  group.add(tailGlow);

  // Anti-collision red beacon on top & bottom (blinks)
  const beaconMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xff1f3d, emissiveIntensity: 4.5 });
  const topBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 8), beaconMat);
  topBeacon.position.set(0, radius + 0.25, 0);
  group.add(topBeacon);
  const topBeaconGlow = glowSprite(0xff1f3d, 5.2, 0.95);
  topBeaconGlow.position.copy(topBeacon.position);
  group.add(topBeaconGlow);

  const botBeacon = new THREE.Mesh(new THREE.SphereGeometry(0.25, 8, 8), beaconMat);
  botBeacon.position.set(0, -radius - 0.15, 0);
  group.add(botBeacon);
  const botBeaconGlow = glowSprite(0xff1f3d, 4.6, 0.9);
  botBeaconGlow.position.copy(botBeacon.position);
  group.add(botBeaconGlow);

  // Bright white wing strobes
  const strobeMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 5 });
  const strobeL = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), strobeMat);
  strobeL.position.set(-wingSpan * 0.35, 0.45, -wingSpan * 0.36);
  group.add(strobeL);
  const strobeLGlow = glowSprite(0xffffff, 5, 0.1);
  strobeLGlow.position.copy(strobeL.position);
  group.add(strobeLGlow);

  const strobeR = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), strobeMat);
  strobeR.position.set(-wingSpan * 0.35, 0.45, wingSpan * 0.36);
  group.add(strobeR);
  const strobeRGlow = glowSprite(0xffffff, 5, 0.1);
  strobeRGlow.position.copy(strobeR.position);
  group.add(strobeRGlow);

  // Nose/wing landing lights for approach/takeoff
  const landingMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2d0, emissiveIntensity: 6 });
  const land1 = new THREE.Mesh(new THREE.SphereGeometry(0.35, 8, 8), landingMat);
  land1.position.set(len * 0.33, -radius * 0.25, 0);
  group.add(land1);
  const landGlow = glowSprite(0xfff2d0, 12, 0.85);
  landGlow.position.copy(land1.position);
  group.add(landGlow);

  // Landing gear (optional visible when landing/taxiing)
  const gear = new THREE.Group();
  const gearMat = new THREE.MeshStandardMaterial({ color: 0x222a38, metalness: 0.7, roughness: 0.4 });
  const strutPositions = isWidebody
    ? [
      { x: len * 0.3, z: 0 },
      { x: -2, z: 6.8 },
      { x: -2, z: -6.8 },
      { x: -11, z: 12.4 },
      { x: -11, z: -12.4 },
    ]
    : [
      { x: len * 0.28, z: 0 },
      { x: -1, z: 4.6 },
      { x: -1, z: -4.6 },
    ];
  for (const gp of strutPositions) {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 2.1, 6), gearMat);
    strut.position.set(gp.x, -radius - 0.9, gp.z);
    gear.add(strut);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.32, 10), darkMat);
    wheel.rotation.x = Math.PI / 2;
    wheel.position.set(gp.x, -radius - 1.95, gp.z);
    gear.add(wheel);
  }
  gear.visible = false;
  group.add(gear);

  group.scale.setScalar(scale);

  group.userData = {
    strobeLGlow,
    strobeRGlow,
    topBeaconGlow,
    botBeaconGlow,
    landGlow,
    gear,
    tailColor,
  };

  return group;
}

function createContrail() {
  const geo = new THREE.BufferGeometry();
  const count = 46;
  const positions = new Float32Array(count * 3);
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));

  const mat = new THREE.PointsMaterial({
    color: 0xcfe6ff,
    size: 4.4,
    map: glowTex,
    transparent: true,
    opacity: 0.22,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const pts = new THREE.Points(geo, mat);
  pts.userData.count = count;
  pts.userData.history = [];
  scene.add(pts);
  return pts;
}

function setupAircraft() {
  // 1) High-altitude cruise airliners crossing sky
  const cruise1 = createAirliner({ scale: 1.65, isWidebody: true, tailColor: 0xc59b27 });
  const contrail1 = createContrail();
  scene.add(cruise1);
  aircraftList.push({
    mesh: cruise1,
    contrail: contrail1,
    type: "cruise",
    x: -650, y: 190, z: -460,
    vx: 32, vy: 1.5, vz: -4,
    phase: 0,
  });

  const cruise2 = createAirliner({ scale: 1.35, isWidebody: false, tailColor: 0xd71921 });
  const contrail2 = createContrail();
  scene.add(cruise2);
  aircraftList.push({
    mesh: cruise2,
    contrail: contrail2,
    type: "cruise",
    x: 560, y: 235, z: -620,
    vx: -28, vy: -1.2, vz: -3,
    phase: 2.4,
  });

  // 2) Final approach airliner coming down toward runway (landing lights ON, gear down)
  const landing = createAirliner({ scale: 1.28, isWidebody: true, tailColor: 0x0ea5e9 });
  landing.userData.gear.visible = true;
  landing.userData.landGlow.material.opacity = 0.95;
  scene.add(landing);
  aircraftList.push({
    mesh: landing,
    type: "landing",
    t: 0,
    duration: 34,
  });

  // 3) Takeoff roll & climb aircraft
  const takeoff = createAirliner({ scale: 1.18, isWidebody: false, tailColor: 0x4f46e5 });
  scene.add(takeoff);
  aircraftList.push({
    mesh: takeoff,
    type: "takeoff",
    t: 0,
    duration: 30,
  });

  // 4) Parked aircraft near terminal gate with blinking beacon
  const parked = createAirliner({ scale: 1.1, isWidebody: true, tailColor: 0x2e5c9a });
  parked.position.set(78, 5.6, -505);
  parked.rotation.y = 0.32;
  parked.userData.landGlow.material.opacity = 0.1;
  parked.userData.gear.visible = true;
  scene.add(parked);
  aircraftList.push({
    mesh: parked,
    type: "parked",
    phase: 1.1,
  });
}

function updateAircraft(dt, timeSec) {
  const blink = Math.sin(timeSec * 5.2) > 0.15;
  const doubleStrobe = (timeSec % 1.25) < 0.09 || ((timeSec % 1.25) > 0.16 && (timeSec % 1.25) < 0.25);

  for (const item of aircraftList) {
    const m = item.mesh;
    if (item.type === "cruise") {
      item.x += item.vx * dt;
      item.y += item.vy * dt;
      item.z += item.vz * dt;
      if (item.vx > 0 && item.x > 760) {
        item.x = -760;
        item.y = 160 + Math.random() * 110;
        item.z = -460 - Math.random() * 240;
        if (item.contrail) item.contrail.userData.history = [];
      }
      if (item.vx < 0 && item.x < -760) {
        item.x = 760;
        item.y = 180 + Math.random() * 110;
        item.z = -520 - Math.random() * 220;
        if (item.contrail) item.contrail.userData.history = [];
      }

      m.position.set(item.x, item.y, item.z);
      m.rotation.z = item.vx > 0 ? 0.08 : -0.08;
      m.rotation.y = item.vx > 0 ? 0.05 : Math.PI - 0.05;
      m.rotation.x = 0.02;

      // update contrail behind aircraft
      if (item.contrail) {
        const hist = item.contrail.userData.history;
        hist.unshift(new THREE.Vector3(item.x, item.y, item.z));
        if (hist.length > 46) hist.pop();
        const posAttr = item.contrail.geometry.attributes.position;
        for (let i = 0; i < 46; i++) {
          const p = hist[i] || hist[hist.length - 1] || new THREE.Vector3(item.x, item.y, item.z);
          posAttr.setXYZ(i, p.x - (item.vx > 0 ? 26 : -26), p.y - 1.5, p.z);
        }
        posAttr.needsUpdate = true;
      }
    }

    if (item.type === "landing") {
      item.t += dt;
      const t = (item.t % item.duration) / item.duration; // 0..1

      // Start high/far on final approach, descend along glide path, touch down, taxi
      const startZ = -1450;
      const endZ = 120;
      const z = startZ + (endZ - startZ) * Math.min(1, t * 1.25);

      let y, pitchAngle, gearVisible = true;
      if (t < 0.72) {
        // airborne glide path
        const k = t / 0.72;
        y = 150 * Math.pow(1 - k, 1.35) + 2.0;
        pitchAngle = -0.06 + 0.03 * Math.sin(timeSec * 1.4);
      } else {
        // rollout on runway
        const k = (t - 0.72) / 0.28;
        y = 2.0;
        pitchAngle = 0.0;
        gearVisible = true;
      }

      const fade = t > 0.95 ? (1 - t) / 0.05 : 1;
      m.visible = fade > 0.05;
      m.position.set(0, y, z);
      m.rotation.set(0, 0, pitchAngle);
      m.rotation.y = 0; // facing +Z toward camera
      m.userData.gear.visible = gearVisible;
      m.userData.landGlow.material.opacity = t < 0.75 ? 0.95 : 0.2;
      m.scale.setScalar(1.28 * (0.35 + 0.65 * Math.min(1, t * 5)));
    }

    if (item.type === "takeoff") {
      item.t += dt;
      const t = (item.t % item.duration) / item.duration;
      m.visible = true;

      if (t < 0.4) {
        // runway roll accelerating toward camera (+Z)
        const k = t / 0.4;
        const z = -520 + k * 520;
        m.position.set(0, 1.7, z);
        m.rotation.set(0, Math.PI, -0.04); // facing +Z away? let's face toward camera = rotation.y = Math.PI? Actually nose points +X in local, so rotate y = +Math.PI/2? Wait:
        // In createAirliner, nose is at +X. Runway direction is +Z (toward camera).
        // To point nose toward +Z, rotate Y by -Math.PI/2.
        m.rotation.set(0, -Math.PI / 2, 0.02);
        m.userData.gear.visible = true;
        m.userData.landGlow.material.opacity = 0.9;
      } else if (t < 0.75) {
        // climb out and bank left/right
        const k = (t - 0.4) / 0.35;
        const z = 0 + k * 420;
        const y = 2 + k * 190;
        m.position.set(k * -120, y, z);
        m.rotation.set(0.08 * k, -Math.PI / 2 - k * 0.45, 0.28 * k);
        m.userData.gear.visible = k < 0.35;
        m.userData.landGlow.material.opacity = 0.85 * (1 - k * 0.7);
      } else {
        // high climb exit
        const k = (t - 0.75) / 0.25;
        const y = 192 + k * 160;
        m.position.set(-120 - k * 340, y, 420 + k * 260);
        m.rotation.set(0.08, -Math.PI / 2 - 0.45 - k * 0.25, 0.28);
        m.userData.gear.visible = false;
        m.userData.landGlow.material.opacity = 0.1;
      }
    }

    if (item.type === "parked") {
      // gentle idle bob / beacon blink
      m.position.y = 5.6 + Math.sin(timeSec * 1.2 + item.phase) * 0.04;
    }

    // Global strobe & beacon animation for all aircraft
    if (m.userData) {
      if (m.userData.strobeLGlow) m.userData.strobeLGlow.material.opacity = doubleStrobe ? 1 : 0.04;
      if (m.userData.strobeRGlow) m.userData.strobeRGlow.material.opacity = doubleStrobe ? 1 : 0.04;
      if (m.userData.topBeaconGlow) m.userData.topBeaconGlow.material.opacity = blink ? 0.98 : 0.08;
      if (m.userData.botBeaconGlow) m.userData.botBeaconGlow.material.opacity = blink ? 0.9 : 0.08;
    }
  }
}

function applyMoodTargets(mood) {
  currentMood = mood || "nominal";
  if (currentMood === "rerouted") {
    targetColors.skyTop.setHex(0x07030e);
    targetColors.skyHorizon.setHex(0x2b0d26);
    targetColors.fog.setHex(0x10061a);
    targetColors.accentA.setHex(0xf43f5e);
    targetColors.accentB.setHex(0x818cf8);
    targetColors.keyLight.setHex(0xff6b8a);
  } else if (currentMood === "delayed" || currentMood === "congested") {
    targetColors.skyTop.setHex(0x08050b);
    targetColors.skyHorizon.setHex(0x26180d);
    targetColors.fog.setHex(0x120d08);
    targetColors.accentA.setHex(0xf59e0b);
    targetColors.accentB.setHex(0x38bdf8);
    targetColors.keyLight.setHex(0xffc066);
  } else {
    targetColors.skyTop.setHex(0x02040b);
    targetColors.skyHorizon.setHex(0x0b203c);
    targetColors.fog.setHex(0x040914);
    targetColors.accentA.setHex(0x38bdf8);
    targetColors.accentB.setHex(0x10b981);
    targetColors.keyLight.setHex(0x6bb8ff);
  }
}

function lerpColors(dt) {
  const k = Math.min(1, dt * 2.2);
  if (skyMat) {
    skyMat.uniforms.uTop.value.lerp(targetColors.skyTop, k);
    skyMat.uniforms.uHorizon.value.lerp(targetColors.skyHorizon, k);
    skyMat.uniforms.uAccent.value.lerp(targetColors.accentA, k);
  }
  if (fog) {
    fog.color.lerp(targetColors.fog, k);
  }
  if (scene) {
    scene.traverse((obj) => {
      if (obj.isLight && obj.userData.isMoodKey) {
        obj.color.lerp(targetColors.keyLight, k);
      }
    });
  }
}

function initThree() {
  canvas = document.getElementById("bgCanvas");
  if (!canvas) return false;

  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
  } catch (_) {
    return false;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.8));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x02040b);
  fog = new THREE.FogExp2(0x040914, 0.00072);
  scene.fog = fog;

  // Procedural environment reflections for realistic metallic aircraft & wet runway
  const envTex = makeEnvTexture();
  scene.environment = envTex;

  camera = new THREE.PerspectiveCamera(46, 1, 0.1, 2600);
  camera.position.set(0, 24, 170);

  glowTex = makeGlowTexture();

  // Lighting
  const hemi = new THREE.HemisphereLight(0x8ab4ff, 0x090d18, 0.65);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0x6bb8ff, 1.5);
  keyLight.position.set(-180, 260, 120);
  keyLight.userData.isMoodKey = true;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0xf59e0b, 0.8);
  rimLight.position.set(220, 120, -240);
  scene.add(rimLight);

  // Runway glow point lights
  for (let z = 80; z > -900; z -= 220) {
    const pl = new THREE.PointLight(0x38bdf8, 18, 420, 1.6);
    pl.position.set(0, 6, z);
    scene.add(pl);
  }

  // Warm terminal apron light
  const termLight = new THREE.PointLight(0xffc266, 26, 520, 1.5);
  termLight.position.set(-120, 32, -470);
  scene.add(termLight);

  createSkyDome();
  createStars();
  createGroundAndRunway();
  buildTerminalAndTower();
  setupAircraft();

  resize();

  // Pointer / touch parallax + drag
  window.addEventListener("pointermove", (e) => {
    const nx = (e.clientX / width - 0.5) * 2;
    const ny = (e.clientY / height - 0.5) * 2;
    if (dragX == null) {
      targetYaw = nx * 0.22;
      targetPitch = -ny * 0.11;
    }
  });

  canvas.addEventListener("pointerdown", (e) => {
    dragX = e.clientX;
    dragStartYaw = targetYaw;
  });

  window.addEventListener("pointermove", (e) => {
    if (dragX == null) return;
    const dx = e.clientX - dragX;
    targetYaw = Math.max(-0.75, Math.min(0.75, dragStartYaw + dx * 0.0022));
  });

  const endDrag = () => { dragX = null; };
  window.addEventListener("pointerup", endDrag);
  window.addEventListener("pointercancel", endDrag);

  window.addEventListener("touchmove", (e) => {
    if (!e.touches || !e.touches[0]) return;
    const t = e.touches[0];
    const nx = (t.clientX / width - 0.5) * 2;
    const ny = (t.clientY / height - 0.5) * 2;
    if (dragX == null) {
      targetYaw = nx * 0.24;
      targetPitch = -ny * 0.12;
    }
  }, { passive: true });

  return true;
}

function resize() {
  if (!renderer || !camera) return;
  width = window.innerWidth;
  height = window.innerHeight;
  renderer.setSize(width, height, false);
  camera.aspect = width / Math.max(1, height);
  camera.updateProjectionMatrix();
}

function renderFrame(dt) {
  elapsed += dt;

  // Smooth camera parallax
  yaw += (targetYaw - yaw) * 0.06;
  pitch += (targetPitch - pitch) * 0.06;

  const camX = Math.sin(elapsed * 0.08) * 12 + yaw * 70;
  const camY = 24 + Math.sin(elapsed * 0.11) * 2.2 - pitch * 42;
  const camZ = 170 + Math.cos(elapsed * 0.07) * 8;

  camera.position.set(camX, camY, camZ);
  camera.lookAt(yaw * 36, 14 + pitch * 18, -420);
  camera.rotation.z = Math.sin(elapsed * 0.06) * 0.012;

  if (skyMat) skyMat.uniforms.uTime.value = elapsed;

  // Animate tower radar & beacon
  if (towerRadar) towerRadar.rotation.y += dt * 1.6;
  if (towerBeacon) {
    const blink = Math.sin(elapsed * 4.5) > 0.25;
    towerBeacon.material.emissiveIntensity = blink ? 5 : 0.6;
    if (towerBeacon.userData.glow) {
      towerBeacon.userData.glow.material.opacity = blink ? 0.95 : 0.1;
    }
  }

  // Terminal windows subtle flicker
  for (const tw of terminalWindows) {
    tw.mat.emissiveIntensity = 1.2 + 0.6 * Math.abs(Math.sin(elapsed * 1.4 + tw.phase));
  }

  // Sequenced approach strobes ("rabbit" toward runway)
  strobeTimer += dt * 11.5;
  for (const st of approachStrobes) {
    const phase = (strobeTimer - st.index * 0.55) % 22;
    const on = phase >= 0 && phase < 1.15;
    st.mat.emissiveIntensity = on ? 6 : 0.05;
    st.glow.material.opacity = on ? 0.95 : 0.02;
    st.glow.scale.setScalar(on ? 8.5 : 2.5);
  }

  // Runway edge lights breathing / chase
  for (let i = 0; i < runwayEdgeLights.length; i++) {
    const el = runwayEdgeLights[i];
    const pulse = 0.65 + 0.35 * Math.sin(elapsed * 2.6 - i * 0.22);
    el.glow.material.opacity = 0.55 * pulse;
  }

  // PAPI slight pulse
  for (const p of papiLights) {
    p.g.material.opacity = 0.65 + 0.25 * Math.sin(elapsed * 3.1);
  }

  updateAircraft(dt, elapsed);
  lerpColors(dt);

  // Slow drift on stars
  if (starPoints) {
    starPoints.rotation.y = yaw * 0.12;
    starPoints.rotation.x = -pitch * 0.06;
  }

  renderer.render(scene, camera);
}

function loop(ts) {
  if (!running) return;
  const dt = Math.min(0.05, (ts - lastTs) / 1000 || 0.016);
  lastTs = ts;
  renderFrame(dt);
  rafId = requestAnimationFrame(loop);
}

export function setBgMood(nextMood) {
  applyMoodTargets(nextMood);
}

export function initBackgroundScene() {
  if (running) return;
  const ok = initThree();
  if (!ok) return;

  window.addEventListener("resize", resize);

  const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduced) {
    renderFrame(0.016);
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