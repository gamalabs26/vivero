/* ═══════════════════════════════════════════════
   VIVERO — Jardín Infinito
   Motor botánico generativo en Canvas 2D.
   Plantas recursivas (estilo L-system), viento,
   partículas y cuatro estaciones por scroll.
   Sin frameworks de render. GSAP solo para UI.
   ═══════════════════════════════════════════════ */

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const isMobile = window.matchMedia('(max-width: 900px)').matches;

const canvas = document.getElementById('garden');
const ctx = canvas.getContext('2d');
let W = 0, H = 0, DPR = 1, groundY = 0;

function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth;
  H = window.innerHeight;
  canvas.width = W * DPR;
  canvas.height = H * DPR;
  canvas.style.width = W + 'px';
  canvas.style.height = H + 'px';
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  groundY = H - Math.max(26, H * 0.045);
}
resize();
window.addEventListener('resize', resize);

/* ─────────────── ESTACIONES ─────────────── */

const SEASONS = [
  { // 0 — primavera: cerezos en flor
    name: 'primavera',
    stroke: '#6b5643',
    genome: { maxDepth: 4, kids: [2, 3], spread: 0.55, trunk: [0.15, 0.2], shrink: 0.7 },
    bloom: 'petal', bloomAt: 2,
    bloomColors: ['#e88fb1', '#f3b7cd', '#d76a94', '#f7d4e0'],
    leafColors: ['#a5c99b'],
    leafChance: 0.45,
    particle: 'petal', particleColors: ['#f3b7cd', '#e88fb1'], spawnMs: 380,
  },
  { // 1 — verano: girasoles
    name: 'verano',
    stroke: '#4a6b3a',
    genome: { maxDepth: 3, kids: [1, 2], spread: 0.26, trunk: [0.2, 0.27], shrink: 0.66 },
    bloom: 'sun', bloomAt: 2,
    bloomColors: ['#e9b44c', '#f0c75e', '#d99a2b'],
    leafColors: ['#3e7c4f', '#5a9464'],
    leafChance: 0.8,
    particle: 'pollen', particleColors: ['#e9b44c'], spawnMs: 500,
  },
  { // 2 — otoño: arces soltando hojas
    name: 'otoño',
    stroke: '#5f4632',
    genome: { maxDepth: 4, kids: [2, 3], spread: 0.62, trunk: [0.16, 0.22], shrink: 0.72 },
    bloom: 'leafcluster', bloomAt: 3,
    bloomColors: ['#c25c2b', '#a63d2f', '#d0722b', '#b9862c'],
    leafColors: ['#c25c2b', '#d0722b'],
    leafChance: 0.5,
    particle: 'leaf', particleColors: ['#c25c2b', '#a63d2f', '#d0722b'], spawnMs: 240,
  },
  { // 3 — invierno: ramas desnudas y nieve
    name: 'invierno',
    stroke: '#4d4a47',
    genome: { maxDepth: 5, kids: [2, 2], spread: 0.5, trunk: [0.17, 0.23], shrink: 0.74 },
    bloom: null, bloomAt: 99,
    bloomColors: [],
    leafColors: [],
    leafChance: 0,
    particle: 'snow', particleColors: ['#b8c9d9', '#cfdce8'], spawnMs: 90,
  },
];

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

/* ─────────────── PLANTAS ─────────────── */

function genBranch(season, depth, t0, t1, parentAbs) {
  const g = season.genome;
  let rel = depth === 0 ? rnd(-0.08, 0.08) : rnd(-g.spread, g.spread);
  // sesgo de enderezamiento: las ramas buscan el cielo, nunca el suelo
  const abs = parentAbs + rel;
  const deviation = abs - (-Math.PI / 2);
  if (Math.abs(deviation) > 0.95) rel -= deviation * 0.5;
  const b = {
    angle: rel,
    lenF: depth === 0 ? 1 : rnd(0.82, 1.05),
    depth, t0, t1,
    children: [],
    bloom: null,
    leaves: [],
  };
  if (depth < g.maxDepth) {
    const n = Math.round(rnd(g.kids[0], g.kids[1]));
    const span = (t1 - t0);
    for (let i = 0; i < n; i++) {
      b.children.push(genBranch(season, depth + 1, t1, Math.min(1, t1 + span * 0.9), parentAbs + b.angle));
    }
  }
  if (season.bloom && depth >= season.bloomAt && Math.random() < 0.85) {
    b.bloom = { color: pick(season.bloomColors), size: rnd(0.75, 1.25), phase: rnd(0, 6.28) };
  }
  if (depth > 0 && Math.random() < season.leafChance && season.leafColors.length) {
    const n = Math.round(rnd(1, 2));
    for (let i = 0; i < n; i++) {
      b.leaves.push({ t: rnd(0.3, 0.95), side: Math.random() < 0.5 ? 1 : -1, size: rnd(0.7, 1.2), color: pick(season.leafColors) });
    }
  }
  return b;
}

function makePlant(x, seasonIdx, scale, delay) {
  const season = SEASONS[seasonIdx];
  const g = season.genome;
  const steps = g.maxDepth + 1;
  return {
    x, seasonIdx, scale,
    trunkLen: rnd(g.trunk[0], g.trunk[1]) * H * scale,
    shrink: g.shrink,
    root: genBranch(season, 0, 0, 1 / steps, -Math.PI / 2),
    growth: -delay,          // crece hasta 1
    withering: false,
    swayPhase: rnd(0, 6.28),
  };
}

/* ─────────────── VIENTO ─────────────── */

const wind = { gust: 0, target: 0 };
let lastMouseX = null;
if (!isMobile && !reduceMotion) {
  window.addEventListener('mousemove', (e) => {
    if (lastMouseX !== null) {
      const dx = e.clientX - lastMouseX;
      wind.target = Math.max(-1, Math.min(1, wind.target + dx * 0.002));
    }
    lastMouseX = e.clientX;
  });
}

function swayAt(time, plant, depth) {
  const base = Math.sin(time * 1.1 + plant.swayPhase + plant.x * 0.008) * 0.5
             + Math.sin(time * 0.53 + plant.x * 0.02) * 0.5;
  const amp = reduceMotion ? 0 : Math.min(0.05, 0.0075 * Math.pow(depth, 1.7));
  return (base + wind.gust * 2.2) * amp;
}

/* ─────────────── DIBUJO ─────────────── */

function drawBloom(season, b, x, y, time, scale) {
  const s = b.bloom.size * (season.bloom === 'petal' ? 6.6 : 6.0) * scale;
  const breathe = 1 + Math.sin(time * 1.6 + b.bloom.phase) * 0.05;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(breathe, breathe);
  if (season.bloom === 'petal') {
    ctx.fillStyle = b.bloom.color;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + b.bloom.phase;
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * s * 0.62, Math.sin(a) * s * 0.62, s * 0.5, s * 0.32, a, 0, 6.29);
      ctx.fill();
    }
    ctx.fillStyle = '#e9b44c';
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.24, 0, 6.29);
    ctx.fill();
  } else if (season.bloom === 'sun') {
    ctx.fillStyle = b.bloom.color;
    const petals = 12;
    for (let i = 0; i < petals; i++) {
      const a = (i / petals) * Math.PI * 2 + b.bloom.phase * 0.3;
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * s * 1.15, Math.sin(a) * s * 1.15, s * 0.85, s * 0.3, a, 0, 6.29);
      ctx.fill();
    }
    ctx.fillStyle = '#5a3d22';
    ctx.beginPath();
    ctx.arc(0, 0, s * 0.72, 0, 6.29);
    ctx.fill();
    ctx.fillStyle = 'rgba(233,180,76,0.5)';
    ctx.beginPath();
    ctx.arc(-s * 0.2, -s * 0.2, s * 0.3, 0, 6.29);
    ctx.fill();
  } else if (season.bloom === 'leafcluster') {
    ctx.fillStyle = b.bloom.color;
    for (let i = 0; i < 3; i++) {
      const a = b.bloom.phase + i * 2.1;
      ctx.beginPath();
      ctx.ellipse(Math.cos(a) * s * 0.4, Math.sin(a) * s * 0.4, s * 0.62, s * 0.3, a, 0, 6.29);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawLeaf(x, y, angle, size, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(size * 4, 0, size * 4.4, size * 1.9, 0, 0, 6.29);
  ctx.fill();
  ctx.restore();
}

function drawBranch(plant, season, b, x, y, parentAngle, time) {
  const growth = plant.growth;
  const span = b.t1 - b.t0;
  const p = Math.max(0, Math.min(1, (growth - b.t0) / span));
  if (p <= 0) return;

  const ang = parentAngle + b.angle + swayAt(time, plant, b.depth);
  const len = plant.trunkLen * Math.pow(plant.shrink, b.depth) * b.lenF * p;
  const ex = x + Math.cos(ang) * len;
  const ey = y + Math.sin(ang) * len;

  ctx.strokeStyle = season.stroke;
  ctx.lineWidth = Math.max(0.7, (5.5 - b.depth * 1.15) * plant.scale);
  ctx.beginPath();
  ctx.moveTo(x, y);
  // ligera curva orgánica
  const mx = (x + ex) / 2 + Math.cos(ang + Math.PI / 2) * len * 0.06;
  const my = (y + ey) / 2 + Math.sin(ang + Math.PI / 2) * len * 0.06;
  ctx.quadraticCurveTo(mx, my, ex, ey);
  ctx.stroke();

  // hojas a lo largo de la rama
  if (p > 0.5) {
    for (const leaf of b.leaves) {
      if (growth > b.t0 + leaf.t * span) {
        const lx = x + Math.cos(ang) * len * leaf.t;
        const ly = y + Math.sin(ang) * len * leaf.t;
        drawLeaf(lx, ly, ang + leaf.side * 0.9, leaf.size * plant.scale, leaf.color);
      }
    }
  }

  if (p >= 1) {
    for (const child of b.children) drawBranch(plant, season, child, ex, ey, ang, time);
    if (b.bloom && growth > b.t1) {
      const bs = Math.min(1, (growth - b.t1) * 4);
      if (bs > 0.02) {
        ctx.save();
        ctx.globalAlpha = ctx.globalAlpha * Math.min(1, bs * 1.5);
        drawBloom(season, b, ex, ey, time, bs * plant.scale);
        ctx.restore();
      }
    }
  }
}

/* ─────────────── PARTÍCULAS ─────────────── */

const particles = [];
const MAX_PARTICLES = isMobile ? 40 : 90;
let lastSpawn = 0;

function spawnParticle(season, time) {
  if (particles.length >= MAX_PARTICLES || reduceMotion) return;
  const type = season.particle;
  const color = pick(season.particleColors);
  if (type === 'snow') {
    particles.push({ type, color, x: rnd(0, W), y: -10, vx: rnd(-8, 8), vy: rnd(18, 42), size: rnd(1.2, 3), rot: 0, vr: 0, alpha: rnd(0.5, 0.95) });
  } else if (type === 'pollen') {
    particles.push({ type, color, x: rnd(0, W), y: rnd(groundY - 260, groundY), vx: rnd(-6, 6), vy: rnd(-18, -7), size: rnd(1, 2.2), rot: 0, vr: 0, alpha: rnd(0.25, 0.6) });
  } else {
    particles.push({ type, color, x: rnd(0, W), y: rnd(groundY - 420, groundY - 140), vx: rnd(-14, 14), vy: rnd(14, 34), size: rnd(2.4, 4.2), rot: rnd(0, 6.28), vr: rnd(-2, 2), alpha: rnd(0.7, 1) });
  }
}

function updateDrawParticles(dt, time) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += (p.vx + Math.sin(time * 1.2 + p.y * 0.02) * 14 + wind.gust * 60) * dt;
    p.y += p.vy * dt;
    p.rot += p.vr * dt;
    if (p.y > groundY + 6 || p.x < -30 || p.x > W + 30 || p.y < -40) { particles.splice(i, 1); continue; }
    const fade = p.y > groundY - 30 ? Math.max(0, (groundY + 6 - p.y) / 36) : 1;
    ctx.save();
    ctx.globalAlpha = p.alpha * fade;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    if (p.type === 'snow' || p.type === 'pollen') {
      ctx.arc(0, 0, p.size, 0, 6.29);
    } else {
      ctx.ellipse(0, 0, p.size * 1.5, p.size * 0.75, 0, 0, 6.29);
    }
    ctx.fill();
    ctx.restore();
  }
}

/* ─────────────── PASTO ─────────────── */

let grass = [];
function genGrass() {
  grass = [];
  const n = Math.floor(W / 14);
  for (let i = 0; i < n; i++) {
    grass.push({ x: rnd(0, W), h: rnd(4, 14), lean: rnd(-0.3, 0.3), phase: rnd(0, 6.28) });
  }
}
genGrass();
window.addEventListener('resize', genGrass);

function drawGround(time, season) {
  ctx.strokeStyle = 'rgba(47,42,37,0.35)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let x = 0; x <= W; x += 24) {
    const y = groundY + Math.sin(x * 0.045 + 2) * 1.6;
    x === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.strokeStyle = season.name === 'invierno' ? 'rgba(93,103,112,0.5)' : 'rgba(90,120,80,0.55)';
  ctx.lineWidth = 1.1;
  for (const g of grass) {
    const sway = reduceMotion ? 0 : Math.sin(time * 1.6 + g.phase) * 0.18 + wind.gust * 0.5;
    ctx.beginPath();
    ctx.moveTo(g.x, groundY + 2);
    ctx.lineTo(g.x + (g.lean + sway) * g.h, groundY - g.h);
    ctx.stroke();
  }
}

/* ─────────────── JARDÍN ─────────────── */

const garden = {
  plants: [],
  seasonIdx: 0,
  setSeason(idx, replant = false) {
    if (idx === this.seasonIdx && !replant && this.plants.some(pl => !pl.withering)) return;
    this.seasonIdx = idx;
    for (const pl of this.plants) pl.withering = true;
    const n = isMobile ? 6 : 10;
    for (let i = 0; i < n; i++) {
      const x = (W / n) * (i + 0.5) + rnd(-W / n * 0.3, W / n * 0.3);
      this.plants.push(makePlant(x, idx, rnd(0.6, 1.15), i * 0.09));
    }
    syncSeasonUI(idx);
  },
  plantAt(x) {
    if (this.plants.length > 34) {
      const idx = this.plants.findIndex(pl => !pl.withering);
      if (idx >= 0) this.plants[idx].withering = true;
    }
    this.plants.push(makePlant(x, this.seasonIdx, rnd(0.55, 1.05), 0));
  },
};

window.__viv = garden; // consola: juega con el jardín

/* ─────────────── RENDER LOOP ─────────────── */

let prevT = performance.now() / 1000;
function frame() {
  requestAnimationFrame(frame);
  const time = performance.now() / 1000;
  const dt = Math.min(0.05, time - prevT);
  prevT = time;

  wind.gust += (wind.target - wind.gust) * 0.06;
  wind.target *= 0.94;

  ctx.clearRect(0, 0, W, H);
  const season = SEASONS[garden.seasonIdx];

  drawGround(time, season);

  for (let i = garden.plants.length - 1; i >= 0; i--) {
    const pl = garden.plants[i];
    if (pl.withering) {
      pl.growth -= dt * 0.85;
      if (pl.growth <= 0) { garden.plants.splice(i, 1); continue; }
    } else if (pl.growth < 1) {
      pl.growth = Math.min(1, pl.growth + dt * (reduceMotion ? 10 : 0.5));
    }
    const plSeason = SEASONS[pl.seasonIdx];
    ctx.globalAlpha = pl.withering ? Math.max(0.15, pl.growth) : 1;
    drawBranch(pl, plSeason, pl.root, pl.x, groundY + 2, -Math.PI / 2, time);
    ctx.globalAlpha = 1;
  }

  if (time * 1000 - lastSpawn > season.spawnMs) {
    lastSpawn = time * 1000;
    spawnParticle(season, time);
  }
  updateDrawParticles(dt, time);
}
requestAnimationFrame(frame);

/* ─────────────── UI DE ESTACIÓN ─────────────── */

const seasonNames = ['primavera', 'verano', 'otoño', 'invierno'];
const headerSeason = document.getElementById('headerSeason');
const stemNodes = document.querySelectorAll('.stem-node');

function syncSeasonUI(idx) {
  document.body.dataset.season = String(idx);
  headerSeason.textContent = 'estación — ' + seasonNames[idx];
  stemNodes.forEach((n, j) => n.classList.toggle('is-bloomed', j <= idx));
}

/* ─────────────── SCROLL ─────────────── */

gsap.registerPlugin(ScrollTrigger);

document.querySelectorAll('.season').forEach((sec) => {
  const idx = parseInt(sec.dataset.seasonIndex, 10);
  ScrollTrigger.create({
    trigger: sec,
    start: 'top 55%',
    end: 'bottom 55%',
    onEnter: () => garden.setSeason(idx),
    onEnterBack: () => garden.setSeason(idx),
  });
  gsap.from(sec.querySelector('.season-card'), {
    y: 60,
    opacity: 0,
    duration: 1.1,
    ease: 'power3.out',
    scrollTrigger: { trigger: sec, start: 'top 70%' },
  });
});

ScrollTrigger.create({
  trigger: '.hero',
  start: 'top top',
  end: 'bottom 55%',
  onEnterBack: () => garden.setSeason(0),
});
ScrollTrigger.create({
  trigger: '.finale',
  start: 'top 55%',
  onEnter: () => garden.setSeason(0, true),
  onLeaveBack: () => garden.setSeason(3),
});

const stemFill = document.getElementById('stemFill');
ScrollTrigger.create({
  trigger: document.body,
  start: 'top top',
  end: 'bottom bottom',
  onUpdate: (self) => { stemFill.style.height = (self.progress * 100).toFixed(1) + '%'; },
});

gsap.from('.finale-line', {
  y: 40, opacity: 0, duration: 1, stagger: 0.15, ease: 'power3.out',
  scrollTrigger: { trigger: '.finale', start: 'top 65%' },
});
gsap.from('.replant', {
  opacity: 0, duration: 1, delay: 0.3,
  scrollTrigger: { trigger: '.finale', start: 'top 65%' },
});

/* ─────────────── INTERACCIÓN ─────────────── */

document.addEventListener('pointerdown', (e) => {
  if (e.target.closest('a, button, .site-footer')) return;
  garden.plantAt(e.clientX);
  bloomBurst(e.clientX, e.clientY);
});

function bloomBurst(x, y) {
  if (reduceMotion) return;
  const el = document.createElement('div');
  el.className = 'click-bloom';
  el.style.left = x + 'px';
  el.style.top = y + 'px';
  for (let i = 0; i < 7; i++) {
    const s = document.createElement('span');
    const a = (i / 7) * Math.PI * 2 + Math.random();
    const d = 26 + Math.random() * 30;
    s.style.setProperty('--dx', Math.cos(a) * d + 'px');
    s.style.setProperty('--dy', Math.sin(a) * d - 14 + 'px');
    s.style.animationDelay = (Math.random() * 0.08) + 's';
    el.appendChild(s);
  }
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 950);
}

const replantBtn = document.getElementById('replantBtn');
replantBtn.addEventListener('click', () => garden.setSeason(garden.seasonIdx, true));

/* ─────────────── LOADER + INTRO ─────────────── */

const loader = document.getElementById('loader');

function intro() {
  garden.setSeason(0, true);
  const tl = gsap.timeline();
  tl.to(loader, { opacity: 0, duration: 0.55, ease: 'power2.inOut', onComplete: () => loader.remove() })
    .to('.ht-letter', { y: 0, rotate: 0, opacity: 1, duration: 1.05, ease: 'back.out(1.4)', stagger: 0.07 }, '-=0.1')
    .to('.hero-sub', { opacity: 1, duration: 0.9, ease: 'power2.out' }, '-=0.5')
    .to('.hero-hint', { opacity: 1, duration: 0.9 }, '-=0.4');
}

if (reduceMotion) {
  loader.remove();
  garden.setSeason(0, true);
} else if (document.readyState === 'complete') {
  setTimeout(intro, 950);
} else {
  window.addEventListener('load', () => setTimeout(intro, 950));
}
