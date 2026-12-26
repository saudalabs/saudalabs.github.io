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
 *
 * Why the canvas moves around: a canvas as big as the screen means repainting the
 * whole screen, and on a browser without graphics acceleration that is a slideshow.
 * So every frame has two halves. First everything moves and tells reach() where it
 * is. Then the canvas parks right there, just big enough, and we draw.
 */
window.SaudaFX = (() => {
  'use strict';

  const A = window.SaudaAudio;
  const canvas = document.getElementById('fxCanvas');
  const ctx = canvas.getContext('2d');
  const small = Math.min(window.innerWidth, window.innerHeight) < 560;
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const softGpu = (() => {
    try {
      const c = document.createElement('canvas');
      const gl = c.getContext('webgl') || c.getContext('experimental-webgl');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const r = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '') : '';
      return /swiftshader|llvmpipe|software|microsoft basic render/i.test(r);
    } catch (_) { return false; }
  })();
  const lite = calm || softGpu ||
    (navigator.hardwareConcurrency > 0 && navigator.hardwareConcurrency <= 4) ||
    (navigator.deviceMemory > 0 && navigator.deviceMemory <= 4) ||
    Boolean(navigator.connection && navigator.connection.saveData);
  if (lite) document.documentElement.classList.add('lite');

  const TAU = Math.PI * 2;
  const GRID = 64; // the canvas changes size in steps of this many pixels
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
  let dpr = 1;
  let raf = 0;
  let last = 0;

  const ash = [];       // everything small, round and sad
  const shards = [];
  const bricks = [];
  const tossed = []; // bricks on their way from your click to the wall
  const slabs = [];  // the block that stands where you clicked
  const arcs = [];
  const labels = [];
  const jobs = [];
  const crew = [];
  const sketches = [];            // what the running jobs want on the canvas this frame
  const guests = new Set();       // other files that share this loop (the game, the slingshot)
  const owner = new WeakMap();    // element -> the job allowed to touch it right now

  /* ---------- housekeeping ---------- */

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
      sprite.width = sprite.height = 32;
      const g = sprite.getContext('2d');
      const r = g.createRadialGradient(16, 16, 0, 16, 16, 16);
      r.addColorStop(0, '#ffffff');
      r.addColorStop(0.25, color);
      r.addColorStop(1, color + '00');
      g.fillStyle = r;
      g.fillRect(0, 0, 32, 32);
      sprites.set(color, sprite);
    }
    return sprite;
  }

  /* Outlined text, also drawn once. Letters are surprisingly expensive to outline
     sixty times a second, which is why medieval monks were so slow. */
  const stamps = new Map();
  function stamp(text, color, px = 17) {
    const key = `${text}|${color}|${px}`;
    let s = stamps.get(key);
    if (!s) {
      const k = Math.min(window.devicePixelRatio || 1, 2);
      const font = `700 ${px * k}px "Space Grotesk", system-ui, sans-serif`;
      const img = document.createElement('canvas');
      const c = img.getContext('2d');
      c.font = font;
      img.width = Math.ceil(c.measureText(text).width + 10 * k);
      img.height = Math.ceil(px * 1.7 * k);
      c.font = font; // resizing a canvas also wipes its memory. Relatable.
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.lineJoin = 'round';
      c.lineWidth = 4 * k;
      c.strokeStyle = 'rgba(8, 10, 20, 0.85)';
      c.strokeText(text, img.width / 2, img.height / 2);
      c.fillStyle = color;
      c.fillText(text, img.width / 2, img.height / 2);
      s = { img, w: img.width / k, h: img.height / k };
      stamps.set(key, s);
    }
    return s;
  }

  /* A box of sparks. The page owns one and each player of the game gets another. */
  function emitter(max) {
    const list = [];
    const me = {
      list,
      /* kind 'back' is a spark filmed in reverse: born invisible, brightest when it dies */
      add(x, y, vx, vy, size, life, color, { kind = 'glow', drag = 0.98, g = 0 } = {}) {
        if (list.length < max) list.push({ x, y, vx, vy, size, life, max: life, sprite: glow(color), back: kind === 'back', drag, g });
      },
      burst(x, y, colors = FIRE, n = 14) {
        for (let i = 0; i < n; i++) {
          const a = (TAU * i) / n + rnd(-0.15, 0.15);
          const v = rnd(90, 300);
          me.add(x, y, Math.cos(a) * v, Math.sin(a) * v, rnd(2, 5), rnd(0.3, 0.6), pick(colors), { drag: 0.94 });
        }
      },
      move(dt) {
        const f = dt * 60; // drag is written "per frame at 60 fps", whatever your monitor thinks of that
        sweep(list, m => {
          m.life -= dt;
          if (m.life <= 0) return false;
          const keep = Math.max(0, 1 - (1 - m.drag) * f);
          m.vx *= keep;
          m.vy = (m.vy + m.g * dt) * keep;
          m.x += m.vx * dt;
          m.y += m.vy * dt;
          return true;
        });
      },
      draw(c) {
        if (!list.length) return;
        c.globalCompositeOperation = 'lighter';
        for (const m of list) {
          const left = m.life / m.max;
          const a = m.back ? 1 - left : left;
          const s = m.size * (1.12 + a * 1.68);
          c.globalAlpha = a;
          c.drawImage(m.sprite, m.x - s, m.y - s, s * 2, s * 2);
        }
        c.globalAlpha = 1;
        c.globalCompositeOperation = 'source-over';
      }
    };
    return me;
  }

  const sparks = emitter(calm ? 120 : small ? 240 : 460);
  const mote = sparks.add;

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
    else ctx.rect(x, y, w, h); // square corners for antique browsers, very on theme
  }

  /* ---------- the travelling canvas ---------- */

  const view = { x: 0, y: 0, w: 0, h: 0 }; // the piece of screen the canvas covers right now
  let cage = null;  // the game keeps the fireworks inside this box
  let roomy = 0;    // frames in a row with a lot more canvas than needed
  let dirty = false;
  let x0 = 0;
  let y0 = 0;
  let x1 = 0;
  let y1 = 0;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, small ? 1.5 : 2);
    W = window.innerWidth;
    H = window.innerHeight;
    view.w = view.h = 0; // forces a fresh canvas on the next frame
  }
  resize();
  window.addEventListener('resize', resize);

  /* "I am about to draw somewhere in this rectangle." */
  function reach(ax, ay, bx, by) {
    if (ax < x0) x0 = ax;
    if (ay < y0) y0 = ay;
    if (bx > x1) x1 = bx;
    if (by > y1) y1 = by;
  }

  function wipe() {
    if (dirty) ctx.clearRect(view.x, view.y, view.w, view.h);
    dirty = false;
    return false;
  }

  /* Covers whatever reach() collected. Returns false when there is nothing to see. */
  function park() {
    const edge = cage || { left: 0, top: 0, right: W, bottom: H };
    const l = Math.max(x0, edge.left);
    const t = Math.max(y0, edge.top);
    const r = Math.min(x1, edge.right);
    const b = Math.min(y1, edge.bottom);
    if (!(r > l && b > t)) return wipe();

    const area = view.w * view.h;
    const fits = l >= view.x && t >= view.y && r <= view.x + view.w && b <= view.y + view.h;
    roomy = (r - l) * (b - t) < area * 0.35 ? roomy + 1 : 0;
    if (!fits || roomy > 15) {
      roomy = 0;
      // Some spare room on every side, so a growing explosion does not resize us every frame.
      const x = Math.max(edge.left, Math.floor((l - 24) / GRID) * GRID);
      const y = Math.max(edge.top, Math.floor((t - 24) / GRID) * GRID);
      const w = Math.min(Math.ceil((r + 24 - x) / GRID) * GRID, edge.right - x);
      const h = Math.min(Math.ceil((b + 24 - y) / GRID) * GRID, edge.bottom - y);
      wipe();
      const stays = w <= view.w && h <= view.h && x + view.w <= edge.right && y + view.h <= edge.bottom && w * h > area * 0.5;
      if (!stays) {
        view.w = w;
        view.h = h;
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        canvas.style.width = w + 'px';
        canvas.style.height = h + 'px';
      }
      view.x = x;
      view.y = y;
      canvas.style.transform = `translate(${x}px, ${y}px)`;
      ctx.setTransform(dpr, 0, 0, dpr, -x * dpr, -y * dpr); // everybody else keeps thinking in screen coordinates
    }
    wipe();
    dirty = true;
    return true;
  }

  /* ---------- the loop ---------- */

  function busy() {
    return jobs.length || sparks.list.length || ash.length || shards.length || bricks.length || tossed.length || slabs.length ||
      arcs.length || labels.length || crew.length || guests.size;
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

    // First half: everybody moves.
    x0 = y0 = Infinity;
    x1 = y1 = -Infinity;
    sketches.length = 0;
    guests.forEach(guest => guest.move(now, raw));
    for (const job of jobs) job.rect = rectOf(job.el); // all the measuring first, all the changing later
    sweep(jobs, job => job.step(now, dt));
    sweep(crew, bot => moveBot(bot, dt, now));
    sparks.move(dt);
    moveBits(dt);

    // Second half: the canvas goes where the action is, and only then we draw.
    if (park()) {
      drawBricks();
      drawTossed();
      drawShards();
      drawAsh();
      for (const sketch of sketches) sketch();
      sparks.draw(ctx);
      drawArcs();
      for (const bot of crew) drawBot(bot, now);
      drawLabels();
      guests.forEach(guest => guest.draw && guest.draw(ctx, now));
    }

    raf = busy() ? requestAnimationFrame(tick) : 0;
    if (!raf) wipe();
  }

  /* Where an element is on the screen. The game swaps this for a version that
     remembers, because asking the browser means waiting for the browser. */
  const ask = el => el.getBoundingClientRect();
  let rectOf = ask;

  /* Draw `fn` this frame, somewhere inside `r` plus some padding. */
  function sketch(r, pad, fn) {
    reach(r.left - pad, r.top - pad, r.right + pad, r.bottom + pad);
    sketches.push(fn);
  }

  /* Runs `frame(progress, rect, now, dt)` until `dur` ms have passed. Starting a new
     job on the same element quietly fires the old one. */
  function run(el, dur, { start, frame, end }) {
    return new Promise(resolve => {
      const me = {};
      const t0 = performance.now();
      owner.set(el, me);
      if (start) start(rectOf(el));
      jobs.push({
        el,
        rect: null,
        step(now, dt) {
          if (owner.get(el) !== me) { resolve(el); return false; }
          const p = clamp((now - t0) / dur, 0, 1);
          frame(p, this.rect, now, dt);
          if (p < 1) return true;
          owner.delete(el);
          if (end) end(this.rect);
          resolve(el);
          return false;
        }
      });
      ensure();
    });
  }

  function tidy(el) {
    for (const prop of ['clipPath', 'opacity', 'filter', 'transform', 'transition']) el.style[prop] = '';
  }

  /* "n per second" for things that happen once per frame: screens disagree about
     how long a frame is, so the fraction is settled by a coin toss. */
  const some = (perSecond, dt) => Math.floor(perSecond * dt + Math.random());

  /* ---------- the small stuff ---------- */

  function moveBits(dt) {
    const f = dt * 60;
    for (const m of sparks.list) reach(m.x - 16, m.y - 16, m.x + 16, m.y + 16);
    sweep(ash, m => {
      m.life -= dt;
      if (m.life <= 0) return false;
      const keep = 1 - 0.03 * f;
      m.vy = (m.vy - 18 * dt) * keep;
      m.vx *= keep;
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      reach(m.x - 21, m.y - 21, m.x + 21, m.y + 21);
      return true;
    });
    sweep(bricks, b => {
      b.life -= dt;
      if (b.life <= 0) return false;
      const q = b.life / b.max; // 1 in the air, 0 on the wall
      b.at = b.y - b.drop * q * q;
      reach(b.x - 1, b.at - 1, b.x + b.w + 1, b.at + b.h + 1);
      return true;
    });
    sweep(tossed, b => {
      b.life -= dt;
      if (b.life <= 0) return false;
      const k = 1 - b.life / b.max;
      b.at = [b.x0 + (b.x1 - b.x0) * k, b.y0 + (b.y1 - b.y0) * k - Math.sin(k * Math.PI) * b.arc, k];
      reach(b.at[0] - 26, b.at[1] - 26, b.at[0] + 26, b.at[1] + 26);
      return true;
    });
    sweep(slabs, b => {
      b.life -= dt;
      if (b.life <= 0) return false;
      reach(b.x - 60, b.y - 50, b.x + 60, b.y + 50);
      return true;
    });
    sweep(shards, s => {
      s.life -= dt;
      if (s.life <= 0) return false;
      s.vy += 880 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.rot += s.spin * dt;
      reach(s.x - s.size, s.y - s.size, s.x + s.size, s.y + s.size);
      return true;
    });
    sweep(arcs, a => {
      a.life -= dt;
      if (a.life <= 0) return false;
      reach(Math.min(a.x1, a.x2) - 24, Math.min(a.y1, a.y2) - 24, Math.max(a.x1, a.x2) + 24, Math.max(a.y1, a.y2) + 24);
      return true;
    });
    sweep(labels, l => {
      l.life -= dt;
      if (l.life <= 0) return false;
      l.y -= 36 * dt;
      reach(l.x - l.s.w / 2, l.y - l.s.h / 2, l.x + l.s.w / 2, l.y + l.s.h / 2);
      return true;
    });
  }

  function drawAsh() {
    for (const m of ash) {
      const left = m.life / m.max;
      ctx.globalAlpha = left * 0.65;
      ctx.fillStyle = m.color;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.size * (1.7 - left * 0.7), 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawBricks() {
    if (!bricks.length) return;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.lineWidth = 1;
    for (const b of bricks) {
      ctx.globalAlpha = 1 - (b.life / b.max) * 0.6;
      ctx.fillStyle = b.color;
      ctx.fillRect(b.x, b.at, b.w, b.h);
      ctx.strokeRect(b.x, b.at, b.w, b.h);
    }
    ctx.globalAlpha = 1;
  }

  function drawTossed() {
    for (const b of tossed) {
      ctx.save();
      ctx.translate(b.at[0], b.at[1]);
      ctx.rotate(b.spin * (1 - b.at[2]));
      ctx.fillStyle = b.color;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.lineWidth = 1.5;
      ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
      ctx.strokeRect(-b.w / 2, -b.h / 2, b.w, b.h);
      ctx.restore();
    }
    for (const b of slabs) { // three courses of stone, slammed into place
      const k = 1 - b.life / b.max;
      const s = k < 0.22 ? 1.5 - k * 2.27 : 1;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.scale(s, s);
      ctx.globalAlpha = Math.min(1, (1 - k) * 3);
      ctx.lineWidth = 2;
      ctx.strokeStyle = b.edge;
      if (b.edge !== '#2b1c0c' && !lite) {
        ctx.save();
        ctx.globalAlpha *= 0.28;
        ctx.lineWidth = 8;
        ctx.strokeRect(-52, -30, 108, 60);
        ctx.restore();
      }
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
        const x = -48 + c * 32 + (r % 2 ? 8 : -4);
        ctx.fillStyle = b.colors[(r * 2 + c) % b.colors.length];
        ctx.fillRect(x, -27 + r * 18, 30, 16);
        ctx.strokeRect(x, -27 + r * 18, 30, 16);
      }
      ctx.restore();
    }
  }

  /* All the ice in two strokes of the brush, one per tint. Shards shrink instead of
     fading, because a fade would mean painting them one by one. */
  const TINTS = ['rgba(56, 224, 255, 0.62)', 'rgba(224, 252, 255, 0.82)'];
  function drawShards() {
    if (!shards.length) return;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.lineWidth = 1.3;
    for (let tint = 0; tint < 2; tint++) {
      ctx.beginPath();
      for (const s of shards) {
        if (s.tint !== tint) continue;
        // Rotating five points by hand is cheaper than save + rotate + restore. Sorry, maths teachers: it was useful.
        const k = Math.min(1, (s.life / s.max) * 2.2);
        const c = Math.cos(s.rot) * k;
        const n = Math.sin(s.rot) * k;
        for (let i = 0; i < s.verts.length; i += 2) {
          const x = s.x + s.verts[i] * c - s.verts[i + 1] * n;
          const y = s.y + s.verts[i] * n + s.verts[i + 1] * c;
          if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
        }
        ctx.closePath();
      }
      ctx.fillStyle = TINTS[tint];
      ctx.fill();
      ctx.stroke();
    }
  }

  function drawArcs() {
    if (!arcs.length) return;
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineJoin = 'round';
    for (const a of arcs) {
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
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawLabels() {
    for (const l of labels) {
      ctx.globalAlpha = Math.min(1, l.life * 2.4);
      ctx.drawImage(l.s.img, l.x - l.s.w / 2, l.y - l.s.h / 2, l.s.w, l.s.h);
    }
    ctx.globalAlpha = 1;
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
      frame(p, r, now, dt) {
        const y = r.bottom - r.height * p;
        el.style.clipPath = `inset(0 0 ${(p * 100).toFixed(1)}% 0)`;
        el.style.opacity = String(Math.max(0.15, 1 - p * 0.45));
        for (let i = some(180, dt); i > 0; i--) mote(rnd(r.left, r.right), y + rnd(-4, 4), rnd(-42, 42), -rnd(75, 215), rnd(1.8, 5), rnd(0.25, 0.63), i % 3 ? '#ff6b2b' : '#fff0a6', { g: -35 });
        sketch(r, 22, () => fireLine(r.left, r.width, y));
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
      frame(p, r, now, dt) {
        const k = 1 - (1 - p) * (1 - p);
        const y = r.bottom - r.height * k;
        // The -40 px let towers and battlements poke out of the top at the very end.
        el.style.clipPath = `inset(calc(${((1 - k) * 100).toFixed(1)}% - ${(k * 60).toFixed(0)}px) -40px -20px -40px)`;
        const rows = Math.max(2, Math.round(r.height / 22));
        while (row < rows && row / rows <= k) layRow(r, row++, rows, colors);
        if (p < 0.94) {
          sketch(r, 22, () => fireLine(r.left, r.width, y));
          for (let i = some(50 + r.width * 0.25, dt); i > 0; i--) {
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
    const cell = Math.max(38, Math.sqrt((r.width * r.height) / 18)); // about 18 squarish shards, even for a thin footer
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
      const rx = cw * rnd(0.5, 0.85);
      const ry = ch * rnd(0.5, 0.85);
      const sides = 3 + ((Math.random() * 3) | 0);
      const verts = [];
      for (let v = 0; v < sides; v++) {
        const a = (TAU * v) / sides + rnd(-0.2, 0.2);
        verts.push(Math.cos(a) * rx * rnd(0.65, 1.1), Math.sin(a) * ry * rnd(0.65, 1.1));
      }
      const life = rnd(0.55, 0.85);
      shards.push({
        x, y, verts, life, max: life,
        size: Math.max(rx, ry) * 1.15,
        vx: (dx / dist) * rnd(95, 265) + rnd(-30, 30),
        vy: (dy / dist) * rnd(70, 190) - rnd(95, 165),
        rot: Math.random() * TAU,
        spin: rnd(-5.5, 5.5),
        tint: i % 3 ? 0 : 1
      });
    }
    for (let i = 0; i < 18; i++) mote(rnd(r.left, r.right), rnd(r.top, r.bottom), rnd(-80, 80), rnd(-110, 30), rnd(2, 5.5), rnd(0.35, 0.8), pick(ICE), { drag: 0.95, g: 140 });
  }

  /* The ice itself: a cold tint and cracks that grow with p. */
  function frost(r, lines, p) {
    ctx.fillStyle = `rgba(150, 236, 255, ${0.3 + p * 0.25})`;
    ctx.strokeStyle = '#f2feff';
    ctx.lineWidth = 2;
    ctx.fillRect(r.left, r.top, r.width, r.height);
    ctx.strokeRect(r.left, r.top, r.width, r.height);
    ctx.beginPath();
    for (const line of lines) {
      const n = Math.max(1, Math.ceil((line.length - 1) * Math.min(1, p * 1.45)));
      for (let i = 0; i <= n; i++) {
        const x = r.left + line[i][0] * r.width;
        const y = r.top + line[i][1] * r.height;
        if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      }
    }
    ctx.stroke();
  }

  function freeze(el) {
    const lines = cracks();
    return run(el, 165, {
      start() { A.sfx.freeze(); },
      frame(p, r) { sketch(r, 4, () => frost(r, lines, p)); },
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
        sketch(r, 2, () => hologram(r, 1 - p, now));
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

  function moveBot(b, dt, now) {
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
    b.moving = Math.hypot(dx, dy) > 12;
    b.flying = Math.abs(dy) > 24;
    if (b.flying) for (let i = some(60, dt); i > 0; i--) mote(b.x, b.y, rnd(-20, 20), 130, 3.2, 0.22, pick(FIRE));
    reach(b.x - 46, b.y - 74, b.x + 46, b.y + 12);
    return true;
  }

  function drawBot(b, now) {
    const { moving, flying } = b;
    const working = b.busyUntil > now;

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
  }

  /* ---------- little helpers other files use ---------- */

  function burst(x, y, colors, n) {
    sparks.burst(x, y, colors, n);
    ensure();
  }

  /* A word that floats up and fades, like every promise made in a meeting. */
  function label(x, y, text, color) {
    labels.push({ x, y, s: stamp(text, color), life: 0.8 });
    ensure();
  }

  /* Your click, paid in bricks: they leave from the pointer and land on the wall. */
  function toss(x, y, r, n = 7) {
    if (calm) return;
    const colors = BRICK[document.documentElement.dataset.look] || BRICK.normal;
    for (let i = 0; i < n; i++) {
      const life = rnd(0.16, 0.3);
      tossed.push({ x0: x, y0: y, x1: r.left + r.width * rnd(0.08, 0.92), y1: r.top + r.height * rnd(0.35, 1), at: [x, y, 0], w: 26, h: 14, arc: rnd(10, 70), spin: rnd(-9, 9), color: pick(colors), life, max: life });
    }
    ensure();
  }
  function slab(x, y, edge = '#2b1c0c', life = 0.42) {
    slabs.push({ x, y, edge, life, max: life, colors: BRICK[document.documentElement.dataset.look] || BRICK.normal });
    ensure();
  }

  function zap(x1, y1, x2, y2, color = '#38e8ff', life = 0.18) {
    arcs.push({ x1, y1, x2, y2, color, life, max: life });
    ensure();
  }

  return {
    burn, raise, freeze, assemble, burst, zap, toss, slab, label, tidy, mote, reach, stamp, emitter, calm, small, lite,
    colors: { FIRE, ICE, VOLT },
    crew: {
      call(n) { crewStays = true; callCrew(n); },
      release() { crewStays = false; crew.forEach(b => { b.cheer = false; }); },
      /* Everybody line up for the photo! */
      parade(r) { crew.forEach((b, i) => { b.tx = r.left + (r.width * (i + 1)) / (crew.length + 1); b.ty = r.top; b.cheer = true; }); }
    },
    /* Share this loop: { move(now, seconds), draw?(ctx, now) }. Returns a way out. */
    join(guest) { guests.add(guest); ensure(); return () => guests.delete(guest); },
    /* Only the game uses these two: where effects may happen, and how to find elements fast. */
    fence(box) { cage = box; },
    locate(fn) { rectOf = fn || ask; },
    clear() { for (const list of [sparks.list, ash, shards, bricks, tossed, slabs, arcs, labels]) list.length = 0; }
  };
})();
