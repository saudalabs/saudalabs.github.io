/*!
 * SaudaLabs — effects engine
 *
 * One canvas, one animation loop, every explosion on the site.
 *
 *   burn(el)      fire eats the element from the bottom up
 *   raise(el)     the same fire with time running backwards: it leaves a building behind
 *   freeze(el)    flash-freeze, crack, shatter
 *   assemble(el)  small robots with hammers bolt the element together
 *
 * Each one returns a promise that resolves when the dust settles. The loop stops
 * by itself when nothing is moving, so an idle page costs zero CPU.
 */
window.SaudaFX = (() => {
  'use strict';

  const A = window.SaudaAudio;
  const canvas = document.getElementById('fxCanvas');
  const ctx = canvas.getContext('2d');
  const small = Math.min(window.innerWidth, window.innerHeight) < 560;
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const TAU = Math.PI * 2;
  const MAX_MOTES = calm ? 160 : small ? 420 : 1100;
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = list => list[(Math.random() * list.length) | 0];
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  const FIRE = ['#ff4d2e', '#ff7b29', '#ffad33', '#ffe066', '#ff3314'];
  const ICE = ['#bff8ff', '#38e0ff', '#e6fdff'];
  const VOLT = ['#38e8ff', '#8af1ff', '#ffb84d'];
  const BRICK = {
    medieval: ['#c9bda3', '#b8ab90', '#a5977b', '#d6cbb4'],
    scifi: ['#1b2450', '#24306b', '#141a3c', '#2d3b80'],
    normal: ['#39435f', '#2b3450', '#4a5675', '#222a42']
  };

  let W = 0;
  let H = 0;
  let raf = 0;
  let last = 0;
  let sky = null; // weather: { kind, rate }

  const motes = [];  // everything small, round and glowing
  const ash = [];    // everything small, round and sad
  const shards = [];
  const bricks = [];
  const arcs = [];
  const jobs = [];
  const crew = [];
  const painters = new Set();     // guests that draw on this canvas (the game, the slingshot)
  const owner = new WeakMap();    // element -> the job allowed to touch it right now

  /* ---------- housekeeping ---------- */

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, small ? 1.5 : 2);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.max(1, Math.round(W * dpr));
    canvas.height = Math.max(1, Math.round(H * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();
  window.addEventListener('resize', resize);

  /* Keeps the survivors with one write index. The old splice() version was O(n²)
     on a busy frame. Nobody will ever notice except you, dear reader. Hi. */
  function sweep(list, alive) {
    let w = 0;
    for (let i = 0; i < list.length; i++) if (alive(list[i])) list[w++] = list[i];
    list.length = w;
  }

  /* Soft glow sprites, drawn once per colour. canvas shadowBlur looks the same
     and costs about as much as a small wedding. */
  const sprites = new Map();
  function glow(color) {
    let sprite = sprites.get(color);
    if (!sprite) {
      sprite = document.createElement('canvas');
      sprite.width = sprite.height = 48;
      const g = sprite.getContext('2d');
      const r = g.createRadialGradient(24, 24, 0, 24, 24, 24);
      r.addColorStop(0, '#ffffff');
      r.addColorStop(0.25, color);
      r.addColorStop(1, color + '00');
      g.fillStyle = r;
      g.fillRect(0, 0, 48, 48);
      sprites.set(color, sprite);
    }
    return sprite;
  }

  /* kind 'back' is a spark filmed in reverse: born invisible, brightest when it dies */
  function mote(x, y, vx, vy, size, life, color, { kind = 'glow', drag = 0.98, g = 0 } = {}) {
    if (motes.length < MAX_MOTES) motes.push({ x, y, vx, vy, size, life, max: life, color, kind, drag, g });
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
    else ctx.rect(x, y, w, h); // square corners for antique browsers, very on theme
  }

  /* ---------- the loop ---------- */

  function busy() {
    return jobs.length || motes.length || ash.length || shards.length || bricks.length ||
      arcs.length || crew.length || painters.size || sky;
  }

  function ensure() {
    if (raf) return;
    last = performance.now();
    raf = requestAnimationFrame(tick);
  }

  function tick(now) {
    const raw = Math.max(0.001, (now - last) / 1000);
    const dt = Math.min(0.05, raw); // physics never jumps more than 50 ms
    last = now;

    ctx.clearRect(0, 0, W, H);
    if (sky) blow(dt);
    sweep(jobs, job => job(now));
    drawBricks(dt);
    drawShards(dt);
    drawAsh(dt);
    drawMotes(dt);
    drawArcs(dt);
    sweep(crew, bot => drawBot(bot, dt, now));
    painters.forEach(paint => paint(ctx, now, raw));

    raf = busy() ? requestAnimationFrame(tick) : 0;
    if (!raf) ctx.clearRect(0, 0, W, H);
  }

  /* Runs `frame(progress, rect, now)` until `dur` ms have passed. Starting a new
     job on the same element quietly fires the old one. */
  function run(el, dur, { start, frame, end }) {
    return new Promise(resolve => {
      const me = {};
      const t0 = performance.now();
      owner.set(el, me);
      if (start) start(el.getBoundingClientRect());
      jobs.push(now => {
        if (owner.get(el) !== me) { resolve(el); return false; }
        const p = clamp((now - t0) / dur, 0, 1);
        const rect = el.getBoundingClientRect();
        frame(p, rect, now);
        if (p < 1) return true;
        owner.delete(el);
        if (end) end(rect);
        resolve(el);
        return false;
      });
      ensure();
    });
  }

  function tidy(el) {
    for (const prop of ['clipPath', 'opacity', 'filter', 'transform', 'transition']) el.style[prop] = '';
  }

  /* ---------- drawing the small stuff ---------- */

  function drawMotes(dt) {
    if (!motes.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    sweep(motes, m => {
      m.life -= dt;
      if (m.life <= 0) return false;
      m.vy += m.g * dt;
      m.vx *= m.drag;
      m.vy *= m.drag;
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      const left = m.life / m.max;
      const a = m.kind === 'back' ? 1 - left : left;
      const s = m.size * (0.4 + a * 0.6) * 2.8;
      ctx.globalAlpha = a;
      ctx.drawImage(glow(m.color), m.x - s, m.y - s, s * 2, s * 2);
      return true;
    });
    ctx.restore();
  }

  function drawAsh(dt) {
    if (!ash.length) return;
    ctx.save();
    sweep(ash, m => {
      m.life -= dt;
      if (m.life <= 0) return false;
      m.vy = (m.vy - 18 * dt) * 0.97;
      m.vx *= 0.97;
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      const left = m.life / m.max;
      ctx.globalAlpha = left * 0.65;
      ctx.fillStyle = m.color;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.size * (1.7 - left * 0.7), 0, TAU);
      ctx.fill();
      return true;
    });
    ctx.restore();
  }

  function drawBricks(dt) {
    if (!bricks.length) return;
    ctx.save();
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.lineWidth = 1;
    sweep(bricks, b => {
      b.life -= dt;
      if (b.life <= 0) return false;
      const q = b.life / b.max; // 1 in the air, 0 on the wall
      const y = b.y - b.drop * q * q;
      ctx.globalAlpha = 1 - q * 0.6;
      ctx.fillStyle = b.color;
      ctx.fillRect(b.x, y, b.w, b.h);
      ctx.strokeRect(b.x, y, b.w, b.h);
      return true;
    });
    ctx.restore();
  }

  function drawShards(dt) {
    if (!shards.length) return;
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.lineWidth = 1.4;
    sweep(shards, s => {
      s.vy += 880 * dt;
      s.vx *= 0.992;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.rot += s.spin * dt;
      if (s.y > H * 0.72) s.alpha -= 1.35 * dt;
      if (s.y > H + 120 || s.alpha <= 0) return false;
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.rot);
      ctx.globalAlpha = s.alpha;
      ctx.fillStyle = s.tint;
      ctx.beginPath();
      s.verts.forEach((v, i) => (i ? ctx.lineTo(v[0], v[1]) : ctx.moveTo(v[0], v[1])));
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      return true;
    });
    ctx.restore();
  }

  function drawArcs(dt) {
    if (!arcs.length) return;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineJoin = 'round';
    sweep(arcs, a => {
      a.life -= dt;
      if (a.life <= 0) return false;
      const steps = 9;
      const len = Math.hypot(a.x2 - a.x1, a.y2 - a.y1) || 1;
      const nx = -(a.y2 - a.y1) / len;
      const ny = (a.x2 - a.x1) / len;
      ctx.beginPath();
      ctx.moveTo(a.x1, a.y1);
      for (let i = 1; i < steps; i++) {
        const k = i / steps;
        const j = rnd(-1, 1) * Math.min(22, len * 0.09); // new wobble every frame: that is the whole trick
        ctx.lineTo(a.x1 + (a.x2 - a.x1) * k + nx * j, a.y1 + (a.y2 - a.y1) * k + ny * j);
      }
      ctx.lineTo(a.x2, a.y2);
      ctx.globalAlpha = a.life / a.max;
      ctx.strokeStyle = a.color + '66';
      ctx.lineWidth = 9;
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      return true;
    });
    ctx.restore();
  }

  function fireLine(x, w, y) {
    const g = ctx.createLinearGradient(0, y - 22, 0, y + 18);
    g.addColorStop(0, 'rgba(255, 77, 46, 0)');
    g.addColorStop(0.45, 'rgba(255, 120, 36, 0.85)');
    g.addColorStop(0.65, 'rgba(255, 232, 130, 0.98)');
    g.addColorStop(1, 'rgba(255, 120, 36, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - 4, y - 22, w + 8, 40);
  }

  /* ---------- weather ---------- */

  function blow(dt) {
    sky.debt = (sky.debt || 0) + sky.rate * dt * (small ? 0.5 : 1);
    while (sky.debt >= 1) {
      sky.debt -= 1;
      const x = Math.random() * W;
      if (sky.kind === 'snow') mote(x, -10, rnd(-40, 20), rnd(90, 210), rnd(1.5, 3.4), rnd(2.2, 4), '#e6fdff', { drag: 1 });
      else if (sky.kind === 'embers') mote(x, H + 10, rnd(-20, 20), -rnd(60, 150), rnd(1.2, 2.8), rnd(1.6, 3.2), pick(FIRE), { drag: 1 });
      else mote(x, H + 10, 0, -rnd(160, 380), rnd(1, 2.2), rnd(1, 2), pick(VOLT), { drag: 1 });
    }
  }

  /* ---------- the four big effects ---------- */

  function burn(el) {
    return run(el, 340, {
      start(r) {
        A.sfx.burn();
        for (let i = 0; i < 66; i++) {
          mote(rnd(r.left, r.right), r.bottom - Math.random() * r.height * 0.45, rnd(-48, 48), -rnd(90, 300), rnd(2, 6.5), rnd(0.45, 1), FIRE[i % FIRE.length], { drag: 0.985, g: -40 });
        }
        for (let i = 0; i < 24; i++) {
          const life = rnd(0.55, 1.15);
          ash.push({ x: rnd(r.left, r.right), y: r.top + r.height * rnd(0.25, 0.9), vx: rnd(-30, 30), vy: -rnd(45, 140), size: rnd(4, 12), life, max: life, color: i % 3 ? '#1b1d24' : '#3a2c26' });
        }
      },
      frame(p, r) {
        const y = r.bottom - r.height * p;
        el.style.clipPath = `inset(0 0 ${(p * 100).toFixed(1)}% 0)`;
        el.style.opacity = String(Math.max(0.15, 1 - p * 0.45));
        for (let i = 0; i < 3; i++) mote(rnd(r.left, r.right), y + rnd(-4, 4), rnd(-42, 42), -rnd(75, 215), rnd(1.8, 5), rnd(0.25, 0.63), i ? '#ff6b2b' : '#fff0a6', { g: -35 });
        fireLine(r.left, r.width, y);
      },
      end() { tidy(el); }
    });
  }

  function layRow(r, row, rows, colors) {
    const h = r.height / rows;
    const n = clamp(Math.round(r.width / 44), 2, 18);
    const w = r.width / n;
    for (let i = 0; i < n; i++) {
      const life = rnd(0.12, 0.26);
      bricks.push({ x: r.left + (i - (row % 2) * 0.5) * w, y: r.bottom - (row + 1) * h, w, h, drop: rnd(40, 110), life, max: life, color: pick(colors) });
    }
  }

  function raise(el, { dur = 620, quiet = false } = {}) {
    const colors = BRICK[document.documentElement.dataset.look] || BRICK.normal;
    let row = 0;
    return run(el, calm ? 1 : dur, {
      start() {
        tidy(el);
        el.style.clipPath = 'inset(100% 0 0 0)';
        el.classList.remove('unbuilt', 'dismissed');
        if (!quiet) A.sfx.ignite();
      },
      frame(p, r) {
        const k = 1 - (1 - p) * (1 - p);
        const y = r.bottom - r.height * k;
        // The -40 px let towers and battlements poke out of the top at the very end.
        el.style.clipPath = `inset(calc(${((1 - k) * 100).toFixed(1)}% - ${(k * 60).toFixed(0)}px) -40px -20px -40px)`;
        const rows = Math.max(2, Math.round(r.height / 22));
        while (row < rows && row / rows <= k) layRow(r, row++, rows, colors);
        if (p < 0.94) {
          fireLine(r.left, r.width, y);
          for (let i = 0; i < 4; i++) {
            // Start where the spark would have died and fly home to the flame.
            const life = rnd(0.2, 0.46);
            const dx = rnd(-60, 60);
            const dy = -rnd(40, 160);
            mote(rnd(r.left, r.right) + dx, y + dy, -dx / life, -dy / life, rnd(2, 5), life, pick(FIRE), { kind: 'back', drag: 1 });
          }
        }
      },
      end() { tidy(el); }
    });
  }

  function cracks() {
    const cx = rnd(0.35, 0.65);
    const cy = rnd(0.3, 0.7);
    return Array.from({ length: 11 }, (_, i) => {
      const base = (TAU * i) / 11 + rnd(-0.17, 0.17);
      const line = [[cx, cy]];
      let x = cx;
      let y = cy;
      for (let s = 0, n = 3 + ((Math.random() * 3) | 0); s < n; s++) {
        const a = base + rnd(-0.27, 0.27);
        x = clamp(x + Math.cos(a) * 0.2 * rnd(0.55, 1.15), 0.01, 0.99);
        y = clamp(y + Math.sin(a) * 0.2 * rnd(0.55, 1.15), 0.01, 0.99);
        line.push([x, y]);
      }
      return line;
    });
  }

  function shatter(r) {
    const cell = Math.max(34, Math.sqrt((r.width * r.height) / 30)); // about 30 squarish shards, even for a thin footer
    const cols = Math.max(1, Math.round(r.width / cell));
    const rows = Math.max(1, Math.round(r.height / cell));
    const cw = r.width / cols;
    const ch = r.height / rows;
    for (let i = 0; i < cols * rows; i++) {
      const x = r.left + ((i % cols) + 0.5 + rnd(-0.15, 0.15)) * cw;
      const y = r.top + (Math.floor(i / cols) + 0.5 + rnd(-0.15, 0.15)) * ch;
      const dx = x - (r.left + r.width / 2);
      const dy = y - (r.top + r.height / 2);
      const dist = Math.max(18, Math.hypot(dx, dy));
      const sides = 3 + ((Math.random() * 3) | 0);
      const rx = cw * rnd(0.45, 0.8);
      const ry = ch * rnd(0.45, 0.8);
      shards.push({
        x, y,
        vx: (dx / dist) * rnd(95, 265) + rnd(-30, 30),
        vy: (dy / dist) * rnd(70, 190) - rnd(95, 165),
        rot: Math.random() * TAU,
        spin: rnd(-5.5, 5.5),
        alpha: 0.92,
        tint: i % 3 ? 'rgba(56, 224, 255, 0.56)' : 'rgba(224, 252, 255, 0.78)',
        verts: Array.from({ length: sides }, (_, v) => {
          const a = (TAU * v) / sides + rnd(-0.2, 0.2);
          return [Math.cos(a) * rx * rnd(0.65, 1.1), Math.sin(a) * ry * rnd(0.65, 1.1)];
        })
      });
    }
    for (let i = 0; i < 22; i++) mote(rnd(r.left, r.right), rnd(r.top, r.bottom), rnd(-80, 80), rnd(-110, 30), rnd(2, 5.5), rnd(0.35, 0.8), pick(ICE), { drag: 0.95, g: 140 });
  }

  function freeze(el) {
    const lines = cracks();
    return run(el, 165, {
      start() {
        A.sfx.freeze();
        el.style.transition = 'filter 0.14s ease, transform 0.14s ease';
        el.style.filter = 'brightness(1.22) saturate(1.4) hue-rotate(155deg)';
        el.style.transform = 'scale(1.015)';
      },
      frame(p, r) {
        ctx.save();
        ctx.fillStyle = `rgba(120, 235, 255, ${0.18 + p * 0.22})`;
        ctx.strokeStyle = '#e6fdff';
        ctx.lineWidth = 2;
        ctx.fillRect(r.left, r.top, r.width, r.height);
        ctx.strokeRect(r.left, r.top, r.width, r.height);
        ctx.beginPath();
        for (const line of lines) {
          const reach = Math.max(1, Math.ceil((line.length - 1) * Math.min(1, p * 1.45)));
          line.slice(0, reach + 1).forEach((pt, i) => {
            const x = r.left + pt[0] * r.width;
            const y = r.top + pt[1] * r.height;
            if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
          });
        }
        ctx.stroke();
        ctx.restore();
      },
      end(r) {
        shatter(r);
        tidy(el);
      }
    });
  }

  function assemble(el, { dur = 700, quiet = false } = {}) {
    const SWINGS = 5;
    let done = 0;
    const team = hire(el.getBoundingClientRect());
    return run(el, calm ? 1 : dur, {
      start() {
        tidy(el);
        el.style.clipPath = 'inset(0 100% 0 0)';
        el.classList.remove('unbuilt', 'dismissed');
      },
      frame(p, r, now) {
        hologram(r, 1 - p, now);
        const n = Math.min(SWINGS, Math.floor(p * SWINGS + 0.4));
        if (n > done) { // a hammer just landed
          done = n;
          const x = r.left + (r.width * done) / SWINGS;
          const y = rnd(r.top + r.height * 0.2, r.bottom);
          if (!quiet) A.sfx.hammer(done);
          zap(x, r.top - 6, x + rnd(-16, 16), r.bottom, '#38e8ff');
          burst(x, y, VOLT, 12);
        }
        const edge = r.left + (r.width * done) / SWINGS;
        el.style.clipPath = `inset(-60px ${done === SWINGS ? '-40px' : `${100 - (done / SWINGS) * 100}%`} -20px -40px)`;
        team.forEach((bot, i) => { bot.tx = edge + (i ? 20 : -18); bot.ty = i ? r.top : r.bottom; bot.busyUntil = now + 120; });
      },
      end() { tidy(el); }
    });
  }

  function hologram(r, a, now) {
    ctx.save();
    ctx.globalAlpha = a * 0.8;
    ctx.strokeStyle = '#38e8ff';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([7, 5]);
    ctx.lineDashOffset = -now / 22;
    ctx.strokeRect(r.left, r.top, r.width, r.height);
    ctx.setLineDash([]);
    ctx.globalAlpha = a * 0.22;
    ctx.beginPath();
    for (let x = r.left + 26; x < r.right; x += 26) { ctx.moveTo(x, r.top); ctx.lineTo(x, r.bottom); }
    for (let y = r.top + 26; y < r.bottom; y += 26) { ctx.moveTo(r.left, y); ctx.lineTo(r.right, y); }
    ctx.stroke();
    ctx.restore();
  }

  /* ---------- the crew ----------
     Five unionised robots. They own one hammer each and have strong opinions
     about flexbox. */

  const PAINT = ['#ffb020', '#ff6b4a', '#38b6ff', '#4df0c8', '#b48cff'];
  let crewStays = false;

  function callCrew(n = small ? 3 : 5) {
    while (crew.length < n) {
      const i = crew.length;
      const x = i % 2 ? W + 60 : -60;
      crew.push({ x, y: H * rnd(0.3, 0.6), tx: W * (0.2 + 0.15 * i), ty: H * 0.5, size: rnd(0.95, 1.25), face: 1, seed: i * 1.7, paint: PAINT[i % PAINT.length], helmet: i % 2 === 0, busyUntil: 0, idle: 0 });
    }
    ensure();
  }

  function hire(r) {
    if (!crew.length) callCrew(small ? 2 : 3);
    const now = performance.now();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    return crew
      .filter(b => b.busyUntil < now)
      .sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))
      .slice(0, 2);
  }

  function drawBot(b, dt, now) {
    const working = b.busyUntil > now;
    b.idle = working ? 0 : b.idle + dt;
    if (!crewStays && b.idle > 0.6) b.ty = -90; // shift is over, jetpacks on
    if (b.idle > 0.6 && b.y < -60) return false;

    const dx = b.tx - b.x;
    const dy = b.ty - b.y;
    const k = 1 - Math.exp(-dt * 12);
    b.x += dx * k;
    b.y += dy * k;
    if (Math.abs(dx) > 5) b.face = Math.sign(dx);
    const moving = Math.hypot(dx, dy) > 12;
    const flying = Math.abs(dy) > 24;
    if (flying) mote(b.x, b.y, rnd(-20, 20), 130, 3.2, 0.22, pick(FIRE));

    const leg = moving && !flying ? Math.sin(now / 42 + b.seed) * 6 : 0;
    const bob = moving ? 0 : Math.sin(now / 180 + b.seed) * 1.2;
    ctx.save();
    ctx.translate(b.x, b.y + bob);
    ctx.scale(b.face * b.size, b.size);
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#2a3148';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-5, -11); ctx.lineTo(-5 + leg, -1);
    ctx.moveTo(5, -11); ctx.lineTo(5 - leg, -1);
    ctx.stroke();

    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#10162a';
    ctx.fillStyle = b.paint;
    roundRect(-10, -27, 20, 17, 5); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
    roundRect(-5, -23, 10, 5, 2); ctx.fill();
    ctx.fillStyle = '#eef3fa';
    roundRect(-9, -42, 18, 14, 5); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#0b1020';
    roundRect(-3, -39, 11, 7, 3); ctx.fill();
    ctx.fillStyle = '#38e8ff';
    if ((now / 1000 + b.seed) % 2.6 > 0.12) ctx.fillRect(1, -37.5, 4, 4); // blinking is important for morale
    if (b.helmet) {
      ctx.fillStyle = '#ffd23e';
      ctx.beginPath(); ctx.arc(0, -41, 10, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.moveTo(0, -42); ctx.lineTo(0, -49); ctx.stroke();
      ctx.fillStyle = Math.sin(now / 110 + b.seed) > 0 ? '#ff4d2e' : '#5a2018';
      ctx.beginPath(); ctx.arc(0, -50, 2.6, 0, TAU); ctx.fill();
    }

    ctx.translate(8, -22);
    ctx.rotate(working ? -1.9 + Math.abs(Math.sin(now / 62 + b.seed)) * 2.3 : b.cheer ? -1.6 + Math.sin(now / 90 + b.seed) * 0.4 : 0.5);
    ctx.strokeStyle = '#2a3148';
    ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(15, 0); ctx.stroke();
    ctx.fillStyle = '#c3cddd';
    ctx.strokeStyle = '#10162a';
    ctx.lineWidth = 1.5;
    roundRect(12, -7, 8, 14, 2); ctx.fill(); ctx.stroke();
    ctx.restore();
    return true;
  }

  /* ---------- little helpers other files use ---------- */

  function burst(x, y, colors = FIRE, n = 16) {
    for (let i = 0; i < n; i++) {
      const a = (TAU * i) / n + rnd(-0.15, 0.15);
      const v = rnd(90, 300);
      mote(x, y, Math.cos(a) * v, Math.sin(a) * v, rnd(2, 5), rnd(0.3, 0.6), pick(colors), { drag: 0.94 });
    }
    ensure();
  }

  function zap(x1, y1, x2, y2, color = '#38e8ff', life = 0.18) {
    arcs.push({ x1, y1, x2, y2, color, life, max: life });
    ensure();
  }

  return {
    burn, raise, freeze, assemble, burst, zap, tidy, mote, ensure, calm, small,
    colors: { FIRE, ICE, VOLT },
    weather(kind, rate = 30) { sky = kind && !calm ? { kind, rate } : null; ensure(); },
    crew: {
      call(n) { crewStays = true; callCrew(n); },
      release() { crewStays = false; crew.forEach(b => { b.cheer = false; }); },
      /* Everybody line up for the photo! */
      parade(r) { crew.forEach((b, i) => { b.tx = r.left + (r.width * (i + 1)) / (crew.length + 1); b.ty = r.top; b.cheer = true; }); }
    },
    paint(fn) { painters.add(fn); ensure(); return () => painters.delete(fn); },
    clear() { for (const list of [motes, ash, shards, bricks, arcs]) list.length = 0; }
  };
})();
