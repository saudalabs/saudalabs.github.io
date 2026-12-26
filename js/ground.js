/*!
 * SaudaLabs — the ground
 *
 * What is behind the website depends on the look:
 *   minimalist  nothing. That is the point.
 *   sci-fi      a rubber sheet printed with an old optical illusion, the scintillating grid.
 *               Grab an empty spot and drag: it creases, it stays creased, and nobody will
 *               iron it unless you press the iron. There are no dark dots. Look for them.
 *   medieval    very faint runes on the sky. Nobody tells you about them. (Shh.)
 *
 * On the sheet there are also some neurons: artificial ones on the left, biological ones on
 * the right, like the two rings of the logo. They can be moved. They can be connected.
 * Connect enough of them and they stop being a drawing (js/pets.js).
 *
 * Zero cost while nobody touches it: no loop runs, the canvas just sits there.
 */
(() => {
  'use strict';

  const A = window.SaudaAudio;
  const I18n = window.SaudaI18n;
  const root = document.documentElement;
  const canvas = document.getElementById('ground');
  const tip = document.getElementById('groundTip');
  const ctx = canvas.getContext('2d');
  const calm = window.SaudaFX.calm;
  const CELL = 44;
  const FAR = CELL * 5; // how far a knot can travel from home: five squares, then the rubber says no

  let cols = 0;
  let rows = 0;
  let P = new Float32Array(0); // x, y, vx, vy, dentX, dentY for every knot of the net
  let raf = 0;
  let last = 0;
  let hand = null;
  let mouse = null; // where the pointer hovers. Only the runes care.
  let creased = false;

  const isNet = () => root.dataset.look === 'scifi';
  const isOld = () => root.dataset.look === 'medieval';
  const onAir = () => root.classList.contains('gated') || root.classList.contains('playing');

  function weave() {
    const W = window.innerWidth;
    const H = window.innerHeight;
    const k = (window.SaudaFX && (window.SaudaFX.small || window.SaudaFX.lite)) ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(W * k);
    canvas.height = Math.round(H * k);
    ctx.setTransform(k, 0, 0, k, 0, 0);
    cols = Math.ceil(W / CELL) + 3;
    rows = Math.ceil(H / CELL) + 3;
    P = new Float32Array(cols * rows * 6);
    creased = false;
    scatter(W, H);
    grow(W, H);
    paint();
  }

  const homeX = i => (i % cols - 1) * CELL;
  const homeY = i => (Math.floor(i / cols) - 1) * CELL;

  function paint() {
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    if (isNet()) { paintNet(); paintCells(); }
    else if (isOld()) paintRunes();
  }

  /* The scintillating grid (Lingelbach, 1994): grey bars, a white dot on every crossing,
     and your own eyes add dark dots that run away when you look at them. */
  function paintNet() {
    const css = getComputedStyle(root);
    const ink = name => css.getPropertyValue(name).trim();
    const hotInk = ink('--cyan');
    const X = i => homeX(i) + P[i * 6];
    const Y = i => homeY(i) + P[i * 6 + 1];
    const hot = [];
    ctx.lineWidth = 7;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = ink('--wire') || '#3a4c5c';
    ctx.beginPath();
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const i = r * cols + c; if (c) ctx.lineTo(X(i), Y(i)); else ctx.moveTo(X(i), Y(i)); }
    for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) { const i = r * cols + c; if (r) ctx.lineTo(X(i), Y(i)); else ctx.moveTo(X(i), Y(i)); }
    ctx.stroke();
    if (creased || raf) for (let i = 0; i < cols * rows; i++) {
      for (const j of [(i + 1) % cols ? i + 1 : -1, i + cols < cols * rows ? i + cols : -1]) {
        if (j < 0) continue;
        const strain = Math.abs(Math.hypot(X(j) - X(i), Y(j) - Y(i)) - CELL) / CELL;
        if (strain > 0.06) hot.push(X(i), Y(i), X(j), Y(j), strain);
      }
    }
    ctx.strokeStyle = hotInk;
    ctx.lineWidth = 1.5;
    for (let n = 0; n < hot.length; n += 5) {
      ctx.globalAlpha = Math.min(0.85, hot[n + 4] * 1.1);
      ctx.beginPath();
      ctx.moveTo(hot[n], hot[n + 1]);
      ctx.lineTo(hot[n + 2], hot[n + 3]);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = ink('--knot') || '#ffffff';
    ctx.beginPath();
    for (let i = 0; i < cols * rows; i++) { ctx.moveTo(X(i) + 4.6, Y(i)); ctx.arc(X(i), Y(i), 4.6, 0, 7); }
    ctx.fill();
  }

  /* Every knot is on a spring tied to its own dent. Dragging moves the dent. */
  function step(dt) {
    let moving = false;
    const damp = Math.exp(-9 * dt);
    for (let o = 0; o < P.length; o += 6) {
      for (let a = 0; a < 2; a++) {
        const gap = P[o + 4 + a] - P[o + a];
        P[o + 2 + a] = (P[o + 2 + a] + gap * 210 * dt) * damp;
        P[o + a] += P[o + 2 + a] * dt;
        if (Math.abs(gap) > 0.12 || Math.abs(P[o + 2 + a]) > 2) moving = true;
      }
    }
    return moving;
  }

  function tick(now) {
    const dt = Math.min(0.036, (now - last) / 1000 || 0.016);
    last = now;
    let moving = Boolean(hand);
    if (isNet()) {
      const bites = Math.ceil(dt / 0.012); // small bites, or the rubber explodes. Ask me how I know.
      for (let n = 0; n < bites; n++) if (step(dt / bites)) moving = true;
      if (think(dt)) moving = true;
    } else moving = isOld() && glow(dt);
    paint();
    raf = moving ? requestAnimationFrame(tick) : 0;
  }
  function wake() {
    if (raf) return;
    last = performance.now();
    raf = requestAnimationFrame(tick);
  }

  function press(x, y, dx, dy) {
    const R = Math.max(110, Math.min(190, window.innerWidth * 0.16));
    for (let i = 0, o = 0; o < P.length; i++, o += 6) {
      const d = Math.hypot(homeX(i) + P[o + 4] - x, homeY(i) + P[o + 5] - y);
      if (d > R) continue;
      const f = (1 - d / R) ** 1.5;
      const x2 = P[o + 4] + dx * f;
      const y2 = P[o + 5] + dy * f;
      const k = Math.min(1, FAR / (Math.hypot(x2, y2) || 1));
      P[o + 4] = x2 * k;
      P[o + 5] = y2 * k;
    }
    creased = true;
  }

  /* A tap is a stone in a pond. */
  function ripple(x, y, force = 900) {
    for (let i = 0, o = 0; o < P.length; i++, o += 6) {
      const dx = homeX(i) + P[o] - x;
      const dy = homeY(i) + P[o + 1] - y;
      const d = Math.hypot(dx, dy) || 1;
      const f = Math.exp(-((d / 110) ** 2)) * force;
      P[o + 2] += dx / d * f;
      P[o + 3] += dy / d * f;
    }
    wake();
  }

  function iron() {
    for (let o = 0; o < P.length; o += 6) P[o + 4] = P[o + 5] = 0;
    creased = false;
    grow(window.innerWidth, window.innerHeight);
    speakTip();
    wake();
    mess();
  }
  const mess = () => document.dispatchEvent(new Event('sauda:mess')); // the Restore button wants to know

  /* One small breath on arrival, so people notice that the floor is not a wallpaper. */
  function breathe() {
    if (calm || creased || !isNet() || onAir()) return;
    ripple(window.innerWidth * 0.5, window.innerHeight * 0.35, 420);
  }

  /* Empty ground = no card, no button, no text that somebody may want to select. */
  const FLOOR = 'html, body, #world, #siteMain, .tab-panel, .portfolio-grid';
  const OPEN = '.hero-strip, .hero-say, .guide, .row-title, .cta-row, .timeline-list, footer'; // in the medieval look these are solid stone
  const isFloor = el => el instanceof Element && (isNet() || isOld()) && (el.matches(FLOOR) || (isNet() && (el.matches(OPEN) || el === tip)))
    && !onAir(); // fire, ice and slingshots do not switch the floor off
  let kneadedAt = 0; // a long pull ends in a click, and that click should not burn anything

  document.addEventListener('pointerdown', e => {
    if (e.button !== 0 || !e.isPrimary || !isFloor(e.target) || document.body.dataset.physicsMode === 'slingshot') return;
    if (window.SaudaPets.poke(e.clientX, e.clientY)) return; // somebody lives here
    if (isOld()) { pen = { id: e.pointerId, x: e.clientX, y: e.clientY }; touchRune(e.clientX, e.clientY); return; }
    hand = { id: e.pointerId, x: e.clientX, y: e.clientY, far: 0, cell: cellAt(e.clientX, e.clientY) };
    root.classList.add('kneading');
    wake();
  });
  /* Medieval look: drag on the sky and you write with fire. It does not last, like most writing. */
  let pen = null;
  window.addEventListener('pointermove', e => {
    if (!pen || e.pointerId !== pen.id) return;
    const far = Math.hypot(e.clientX - pen.x, e.clientY - pen.y);
    const n = Math.min(24, Math.ceil(far / 5));
    const FX = window.SaudaFX;
    for (let i = 0; i < n; i++) FX.mote(pen.x + (e.clientX - pen.x) * i / n, pen.y + (e.clientY - pen.y) * i / n, (Math.random() - 0.5) * 14, -8 - Math.random() * 16, 3 + Math.random() * 4, 0.9 + Math.random() * 0.8, FX.colors.FIRE[i % 4], { drag: 0.97, g: -12 });
    for (const s of sky) if (Math.hypot(s.x - e.clientX, s.y - e.clientY) < 46) s.blink = 1;
    pen.x = e.clientX;
    pen.y = e.clientY;
    wake();
  }, { passive: true });
  for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, () => { pen = null; });
  document.addEventListener('mousedown', e => { if (hand || pen) e.preventDefault(); }); // kneading is not selecting text
  window.addEventListener('pointermove', e => {
    if (hand && e.pointerId === hand.id) {
      // A fast hand sends few events. Walk the distance in small steps, so the rubber stretches the same.
      const far = Math.hypot(e.clientX - hand.x, e.clientY - hand.y);
      if (hand.cell) {
        hand.x = hand.cell.x = e.clientX;
        hand.y = hand.cell.y = e.clientY;
        hand.far += far;
        return;
      }
      const n = Math.max(1, Math.ceil(far / 24));
      const dx = (e.clientX - hand.x) / n;
      const dy = (e.clientY - hand.y) / n;
      for (let i = 0; i < n; i++) {
        press(hand.x, hand.y, dx, dy);
        hand.x += dx;
        hand.y += dy;
      }
      hand.far += far;
      return;
    }
    if (e.pointerType === 'touch') return;
    const was = mouse;
    mouse = isFloor(e.target) ? { x: e.clientX, y: e.clientY } : null;
    if ((mouse || was) && !calm && isOld()) wake();
    if (isNet()) {
      const near = mouse && cellAt(mouse.x, mouse.y);
      root.classList.toggle('on-cell', Boolean(near));
      if (near !== hot) { hot = near; wake(); }
    }
    if (isOld()) root.classList.toggle('on-rune', Boolean(mouse && runeAt(mouse.x, mouse.y)));
  }, { passive: true });
  document.addEventListener('pointerleave', () => { if (mouse) { mouse = null; wake(); } });
  for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, e => {
    if (!hand || e.pointerId !== hand.id) return;
    const { x, y, far, cell } = hand;
    hand = null;
    root.classList.remove('kneading');
    if (far >= 6) kneadedAt = performance.now();
    if (cell) { dropCell(cell, far); return; }
    if (far < 6) { if (type === 'pointerup') { ripple(x, y); if (A.context()) A.sfx.tick(); } return; }
    if (A.context()) A.sfx.snap();
    speakTip();
    mess();
  });

  function speakTip() {
    tip.textContent = isNet() ? I18n.t(creased ? 'ground.iron' : window.matchMedia('(pointer: coarse)').matches ? 'ground.touch' : 'ground.pull') : '';
    tip.classList.toggle('iron', creased && isNet());
  }
  tip.addEventListener('click', () => { if (creased) { A.sfx.restore(); iron(); } });

  /* ==================== neurons ====================
     An easter egg with two sides. Left: an artificial network, the tidy kind, in layers.
     Right: biological neurons, the kind you are using now. Drag one, drop it close to
     another, and they connect. Click one and it fires. Neurons that fire together... */

  const AI = 0;
  const BIO = 1;
  let cells = []; // { side, x, y, hx, hy, r, arms, lit }
  let wires = []; // { a, b, mine }
  let sparks = []; // { wire, from, k, hops }
  let hot = null; // the one under the mouse
  let birth = null; // { kind, cells, x, y, t }: connected neurons on their way to becoming somebody
  let regrow = 0;
  let stroll = null; // a neuron walking over to another one, all by itself
  let lonely = 0; // seconds since you last moved one of them

  function grow(W, H) {
    const wild = k => Math.abs(Math.sin(k * 12.9898 + 4.1) * 43758.5453) % 1;
    const side = Math.max(56, (W - 1200) / 2 - 26); // the margin beside the page
    cells = [];
    wires = [];
    sparks = [];
    birth = stroll = null;
    if (W < 1320) return; // no margin, no neurons. They would grow right through the text.
    const top = 210;
    const tall = Math.max(260, H - top - 70);
    const layers = side > 200 ? [3, 4, 2] : [3, 3];
    layers.forEach((n, c) => {
      for (let i = 0; i < n; i++) cells.push({ side: AI, layer: c, x: 18 + c / (layers.length - 1) * (side - 12), y: top + ((i + 0.5) / n) * tall, r: 9 });
    });
    const bios = side > 200 ? 7 : 5;
    for (let i = 0; i < bios; i++) {
      const arms = Array.from({ length: 5 + Math.floor(wild(i + 9) * 3) }, (_, n, m = 5 + Math.floor(wild(i + 9) * 3)) => ({ a: (n / m) * 6.283 + wild(i * 7 + n) * 0.6, len: 17 + wild(i * 3 + n + 40) * 17, bend: wild(i + n * 5 + 80) - 0.5 }));
      cells.push({ side: BIO, x: W - 32 - wild(i + 20) * (side - 52), y: top + ((i + 0.3 + wild(i + 60) * 0.4) / bios) * tall, r: 10, arms });
    }
    cells.forEach(c => { c.hx = c.x; c.hy = c.y; c.lit = 0; });
    // Both networks start half finished. That is an invitation.
    const ai = cells.filter(c => c.side === AI);
    ai.forEach((a, i) => ai.forEach((b, j) => { if (b.layer === a.layer + 1 && (i + j) % 2) wires.push({ a, b }); }));
    const bio = cells.filter(c => c.side === BIO);
    bio.forEach((a, i) => { if (bio[i + 1] && i % 3 !== 2) wires.push({ a, b: bio[i + 1] }); });
  }

  const cellAt = (x, y) => cells.filter(c => Math.hypot(c.x - x, c.y - y) < 26).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0] || null;
  const joined = (a, b) => wires.some(w => (w.a === a && w.b === b) || (w.a === b && w.b === a));

  /* Where a wire is after k of its length (0 to 1). Axons take the scenic route. */
  function along(w, k) {
    const { a, b } = w;
    const both = (a.side + b.side) / 2;
    const sag = Math.sin(k * Math.PI) * both * 0.16;
    return [a.x + (b.x - a.x) * k - (b.y - a.y) * sag, a.y + (b.y - a.y) * k + (b.x - a.x) * sag];
  }

  function paintCells() {
    const inks = [getComputedStyle(root).getPropertyValue('--cyan').trim(), getComputedStyle(root).getPropertyValue('--gold').trim()];
    const quiet = 0.62;
    ctx.save();
    ctx.lineCap = 'round';
    for (const w of wires) {
      ctx.globalAlpha = Math.min(1, (w.mine ? 0.85 : quiet) * (0.7 + Math.max(w.a.lit, w.b.lit)));
      ctx.lineWidth = w.mine ? 2.4 : 1.5;
      const shade = ctx.createLinearGradient(w.a.x, w.a.y, w.b.x, w.b.y);
      shade.addColorStop(0, inks[w.a.side]);
      shade.addColorStop(1, inks[w.b.side]);
      ctx.strokeStyle = w.a.side === w.b.side ? inks[w.a.side] : shade;
      ctx.beginPath();
      for (let k = 0; k <= 12; k++) ctx.lineTo(...along(w, k / 12));
      ctx.stroke();
    }
    for (const c of cells) {
      const on = Math.max(c.lit, c === hot || (hand && hand.cell === c) ? 0.8 : 0);
      ctx.strokeStyle = ctx.fillStyle = inks[c.side];
      ctx.globalAlpha = Math.min(1, quiet + 0.15 + on);
      if (c.side === BIO) for (const arm of c.arms) { // dendrites, with one fork each
        const ex = c.x + Math.cos(arm.a) * (c.r + arm.len);
        const ey = c.y + Math.sin(arm.a) * (c.r + arm.len);
        const mx = c.x + Math.cos(arm.a + arm.bend) * (c.r + arm.len * 0.5);
        const my = c.y + Math.sin(arm.a + arm.bend) * (c.r + arm.len * 0.5);
        ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.quadraticCurveTo(mx, my, ex, ey); ctx.stroke();
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(mx + Math.cos(arm.a - 0.8) * 9, my + Math.sin(arm.a - 0.8) * 9); ctx.stroke();
      }
      ctx.beginPath();
      if (c.side === BIO) for (let n = 0; n <= 10; n++) { const a = n * 0.6283; const r = c.r * (n % 2 ? 0.86 : 1.1); ctx.lineTo(c.x + Math.cos(a) * r, c.y + Math.sin(a) * r); }
      else ctx.arc(c.x, c.y, c.r, 0, 7);
      if (c.side === BIO) ctx.fill();
      else {
        ctx.save(); ctx.globalAlpha = 1; ctx.fillStyle = getComputedStyle(root).getPropertyValue('--bg').trim(); ctx.fill(); ctx.restore();
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.beginPath(); ctx.arc(c.x, c.y, 2.5 + on * 3.5, 0, 7); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    for (const s of sparks) {
      const [x, y] = along(s.wire, s.from === s.wire.a ? s.k : 1 - s.k);
      ctx.fillStyle = inks[s.from.side];
      ctx.beginPath(); ctx.arc(x, y, 4.5, 0, 7); ctx.fill();
    }
    ctx.restore();
  }

  function fire(cell, hops = 5, seen = new Set()) {
    cell.lit = 1;
    seen.add(cell);
    if (!hops || calm) return;
    for (const w of wires) {
      const to = w.a === cell ? w.b : w.b === cell ? w.a : null;
      if (to && !seen.has(to)) { seen.add(to); sparks.push({ wire: w, from: cell, to, k: 0, hops: hops - 1, seen }); }
    }
  }
  function think(dt) {
    let busy = Boolean(hot || (hand && hand.cell));
    for (const c of cells) { if (c.lit > 0) { c.lit = Math.max(0, c.lit - dt * 1.3); busy = true; } }
    if (stroll) {
      busy = true;
      stroll.k = Math.min(1, stroll.k + dt / 1.7);
      const e = stroll.k * stroll.k * (3 - 2 * stroll.k);
      stroll.cell.x = stroll.x0 + (stroll.x1 - stroll.x0) * e;
      stroll.cell.y = stroll.y0 + (stroll.y1 - stroll.y0) * e;
      stroll.cell.lit = 1;
      if (stroll.k >= 1) { const { cell, to } = stroll; stroll = null; connect(cell, to); }
    }
    if (birth) {
      busy = true;
      birth.t += dt / 1.2;
      const k = Math.min(1, birth.t);
      birth.cells.forEach((c, i) => { // round and round and closer and closer
        const a = c.a0 + k * k * 9;
        const far = c.d0 * (1 - k * k * 0.92);
        c.x = birth.x + Math.cos(a) * far;
        c.y = birth.y + Math.sin(a) * far;
        c.lit = 1;
        if (i === 0 && Math.random() < dt * 40) window.SaudaFX.mote(c.x, c.y, 0, -30, 3, 0.5, '#ffe9a8', { drag: 0.95 });
      });
      if (birth.t >= 1) hatch();
    }
    const done = [];
    sparks = sparks.filter(s => { s.k += dt * 2.4; if (s.k < 1) return true; done.push(s); return false; });
    for (const s of done) fire(s.to, s.hops, s.seen);
    return busy && (Boolean(birth || stroll) || sparks.length > 0 || cells.some(c => c.lit > 0) || Boolean(hand)) || sparks.length > 0;
  }

  /* How many connections of yours it takes. Same kind three times: a creature or a robot.
     One kind with the other, twice: a cyborg. */
  const ENOUGH = { creature: 3, robot: 3, cyborg: 2 };
  const kindOf = (a, b) => (a.side !== b.side ? 'cyborg' : a.side === BIO ? 'creature' : 'robot');

  function connect(cell, other) {
    const loud = A.context();
    const kind = kindOf(cell, other);
    wires.push({ a: cell, b: other, mine: true });
    if (Math.hypot(other.x - cell.x, other.y - cell.y) < 44) cell.y += cell.y < other.y ? -40 : 40; // personal space
    const yours = wires.filter(w => w.mine && kindOf(w.a, w.b) === kind);
    if (loud) A.sfx.hammer(Math.min(6, yours.length));
    fire(cell, 8);
    window.SaudaFX.label(cell.x, cell.y - 34, `${Math.min(yours.length, ENOUGH[kind])}/${ENOUGH[kind]}`, '#ffe9a8');
    if (yours.length >= ENOUGH[kind]) gather(kind, yours);
  }

  /* Leave them alone for a minute and they start without you. */
  const PATIENCE = 60;
  function seek() {
    if (calm || !isNet() || document.hidden || onAir() || hand || birth || stroll || !cells.length) return;
    if (++lonely < PATIENCE || lonely % 4) return;
    const kind = ['creature', 'robot', 'cyborg'].sort((a, b) => window.SaudaPets.count(a) - window.SaudaPets.count(b))[0];
    if (window.SaudaPets.count(kind) > 1 || window.SaudaPets.count() > 8) return; // enough babies
    const pairs = cells.flatMap(a => cells.filter(b => b !== a && !joined(a, b) && kindOf(a, b) === kind).map(b => [a, b]));
    const used = c => wires.some(w => w.mine && (w.a === c || w.b === c)) ? 1 : 0;
    const best = pairs.sort((p, q) => used(q[1]) - used(p[1]) || used(p[0]) - used(q[0]) || Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) - Math.hypot(q[0].x - q[1].x, q[0].y - q[1].y))[0];
    if (!best) return;
    const [cell, to] = best;
    const a = Math.random() * 6.283;
    stroll = { cell, to, x0: cell.x, y0: cell.y, x1: Math.max(24, Math.min(window.innerWidth - 24, to.x + Math.cos(a) * 66)), y1: to.y + Math.sin(a) * 66, k: 0 };
    wake();
  }
  setInterval(seek, 1000);

  function gather(kind, used) {
    const own = [...new Set(used.flatMap(w => [w.a, w.b]))];
    const x = own.reduce((s, c) => s + c.x, 0) / own.length;
    const y = own.reduce((s, c) => s + c.y, 0) / own.length;
    own.forEach(c => { c.a0 = Math.atan2(c.y - y, c.x - x); c.d0 = Math.hypot(c.x - x, c.y - y); });
    birth = { kind, cells: own, x, y, t: 0 };
    if (A.context()) A.sfx.ignite();
    wake();
  }
  function hatch() {
    const { kind, cells: own, x, y } = birth;
    birth = null;
    cells = cells.filter(c => !own.includes(c));
    wires = wires.filter(w => !own.includes(w.a) && !own.includes(w.b));
    sparks = [];
    hot = null;
    window.SaudaPets.add(kind, { x, y });
    lonely = PATIENCE - 40;
    clearTimeout(regrow); // the garden grows back while you look somewhere else
    regrow = setTimeout(() => { if (!hand) { grow(window.innerWidth, window.innerHeight); wake(); } }, 12000);
  }

  function dropCell(cell, far) {
    const loud = A.context();
    if (far < 6) { fire(cell); if (loud) A.sfx.tick(); wake(); return; }
    const near = cells.filter(c => c !== cell && !joined(c, cell) && Math.hypot(c.x - cell.x, c.y - cell.y) < 96).sort((a, b) => Math.hypot(a.x - cell.x, a.y - cell.y) - Math.hypot(b.x - cell.x, b.y - cell.y));
    creased = true; // Restore puts everybody back
    lonely = 0;
    if (near.length && !birth) connect(cell, near[0]);
    speakTip();
    mess();
    wake();
  }

  if (!calm) setInterval(() => { // somebody has a thought every now and then
    if (!isNet() || document.hidden || onAir() || !wires.length || hand) return;
    fire(wires[Math.floor(Math.random() * wires.length)].a, 3);
    wake();
  }, 5200);

  /* ==================== runes ==================== */

  /* Elder Futhark, the oldest runic alphabet we can read: 24 letters, roughly the 2nd to
     the 8th century. The names are reconstructions, which is why linguists put a * in front. */
  const RUNES = {
    s: ['ᛊ', '*sōwilō'], a: ['ᚨ', '*ansuz'], u: ['ᚢ', '*ūruz'], d: ['ᛞ', '*dagaz'],
    f: ['ᚠ', '*fehu'], th: ['ᚦ', '*þurisaz'], r: ['ᚱ', '*raidō']
  };
  const WORD = ['s', 'a', 'u', 'd', 'a'];

  /* ---------- the ones on the sky ----------
     Almost invisible. One of them blinks now and then. Touch one and it stays lit; light up
     the four letters of a certain word, and a stone comes out of the ground. */

  let sky = [];             // { id, x, y, tilt, lit }
  const lights = new Set(); // letters somebody already found
  const DECK = ['s', 'a', 'u', 'd', 'f', 's', 'd', 'th', 'u', 'a', 'r'];

  function scatter(W, H) {
    const gap = W < 700 ? 74 : 104;
    sky = [];
    for (let r = 0, n = 0; r * gap < H + gap; r++) {
      for (let c = 0; c * gap < W + gap; c++, n++) {
        const wild = k => Math.abs(Math.sin(n * 12.9898 + k * 78.233) * 43758.5453) % 1; // the oldest random number in graphics
        sky.push({ id: DECK[(n * 7 + r * 3) % DECK.length], x: (c + 0.12 + wild(1) * 0.6) * gap, y: (r + 0.2 + wild(2) * 0.6) * gap, tilt: wild(3) * 0.7 - 0.35, lit: 0, blink: 0 });
      }
    }
  }

  function paintRunes() {
    const dark = root.dataset.mode === 'dark';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '27px "Segoe UI Historic", "Segoe UI Symbol", "Noto Sans Runic", sans-serif';
    for (const s of sky) {
      const lit = Math.max(s.lit, s.blink, lights.has(s.id) ? 0.62 : 0);
      ctx.globalAlpha = 0.13 + lit * 0.87;
      ctx.fillStyle = lit > 0.04 ? (dark ? '#ffcf6b' : '#8a3d06') : (dark ? '#ffe9c0' : '#3a2611');
      ctx.setTransform(canvas.width / window.innerWidth, 0, 0, canvas.width / window.innerWidth, 0, 0);
      ctx.translate(s.x, s.y);
      ctx.rotate(s.tilt);
      ctx.fillText(RUNES[s.id][0], 0, 0);
    }
    ctx.setTransform(canvas.width / window.innerWidth, 0, 0, canvas.width / window.innerWidth, 0, 0);
    ctx.globalAlpha = 1;
    ctx.textAlign = 'start';
    ctx.textBaseline = 'alphabetic';
  }

  function glow(dt) {
    let busy = false;
    for (const s of sky) {
      const goal = mouse ? Math.max(0, 1 - Math.hypot(s.x - mouse.x, s.y - mouse.y) / 130) * 0.7 : 0;
      s.lit += (goal - s.lit) * (1 - Math.exp(-dt * 9));
      s.blink = Math.max(0, s.blink - dt * 0.6);
      if (Math.abs(goal - s.lit) > 0.01 || s.blink > 0) busy = true;
    }
    return busy;
  }

  const runeAt = (x, y) => {
    const near = sky.map(s => [Math.hypot(s.x - x, s.y - y), s]).sort((a, b) => a[0] - b[0])[0];
    return near && near[0] < 34 ? near[1] : null;
  };

  function touchRune(x, y) {
    const s = runeAt(x, y);
    if (!s) return;
    const need = [...new Set(WORD)];
    const fresh = need.includes(s.id) && !lights.has(s.id);
    const all = Object.keys(RUNES).length;
    const had = lights.size;
    lights.add(s.id); // every letter stays lit now, also the ones that spell nothing
    s.blink = 1;
    const n = need.filter(id => lights.has(id)).length;
    window.SaudaFX.burst(s.x, s.y, window.SaudaFX.colors.FIRE, fresh ? 22 : 8);
    A.sfx.hammer(n);
    wake();
    const awake = root.dataset.stone === '1';
    const more = awake ? '' : n === need.length ? I18n.t('rune.rise') : need.includes(s.id) ? I18n.t('rune.left', { n: need.length - n }) : I18n.t('rune.other');
    window.SaudaToys.say(`${I18n.t('rune.' + s.id)} ${had < all && lights.size === all ? I18n.t('rune.all') : more}`, 8);
    if (had < all && lights.size === all) {
      A.sfx.unlock();
      sky.filter((_, i) => i % 4 === 0).forEach(o => window.SaudaFX.burst(o.x, o.y, window.SaudaFX.colors.FIRE, 8));
    }
    if (n === need.length && !awake) setTimeout(rise, 900);
  }

  function rise() {
    window.SaudaSite.showTab('portfolio', { remember: false });
    root.dataset.stone = '1';
    A.sfx.land();
    box.scrollIntoView({ block: 'center', behavior: calm ? 'instant' : 'smooth' });
  }

  if (!calm) setInterval(() => { // one wink every few seconds, for the people who look at skies
    if (!isOld() || document.hidden || onAir() || !sky.length) return;
    for (let i = 0; i < 3; i++) sky[Math.floor(Math.random() * sky.length)].blink = 0.8;
    wake();
  }, 4200);

  const box = document.getElementById('runes');
  const slots = box.querySelector('.rune-slots');
  const tray = box.querySelector('.rune-tray');
  const says = box.querySelector('.rune-says');
  let line = ['rune.start'];

  const speak = (...keys) => {
    line = keys;
    says.innerHTML = keys.map(k => I18n.t(k)).join(' ');
  };

  WORD.forEach(id => {
    const slot = document.createElement('i');
    slot.dataset.want = id;
    slot.dataset.ghost = RUNES[id][0]; // the faint mark in the stone. That is the hint.
    slots.appendChild(slot);
  });
  ['u', 'f', 'a', 'd', 'r', 's', 'a', 'th'].forEach((id, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'rune';
    b.dataset.rune = id;
    b.textContent = RUNES[id][0];
    b.style.setProperty('--tilt', `${(i * 37) % 23 - 11}deg`);
    b.setAttribute('aria-label', `${RUNES[id][1]} (${id.toUpperCase()})`);
    tray.appendChild(b);
    carry(b);
  });

  const free = id => [...slots.children].filter(s => s.dataset.want === id && !s.dataset.full);

  function settle(b, slot) {
    b.style.transform = '';
    slot.dataset.full = '1';
    slot.appendChild(b);
    b.disabled = true;
    A.sfx.hammer(slots.querySelectorAll('[data-full]').length);
    if (slots.querySelectorAll('[data-full]').length === WORD.length) {
      box.classList.add('done');
      A.sfx.unlock();
      speak('rune.done');
      window.SaudaEggs.find('runes');
      const stone = box.getBoundingClientRect();
      setTimeout(() => window.SaudaPets.add('rune', { x: stone.left + stone.width / 2, y: Math.max(80, stone.top + 40) }), 1400);
      const r = slots.getBoundingClientRect();
      window.SaudaFX.burst(r.left + r.width / 2, r.top + r.height / 2, window.SaudaFX.colors.FIRE, 40);
    } else speak('rune.' + b.dataset.rune);
  }

  function carry(b) {
    let from = null;
    const drop = near => {
      const id = b.dataset.rune;
      if (near && near.dataset.want === id && !near.dataset.full) { settle(b, near); return; }
      b.style.transform = '';
      if (near) A.sfx.bonk();
      speak('rune.' + id, ...(WORD.includes(id) ? [] : ['rune.nope']));
    };
    const under = () => {
      const r = b.getBoundingClientRect();
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      return [...slots.children].find(s => {
        const q = s.getBoundingClientRect();
        return x > q.left - 12 && x < q.right + 12 && y > q.top - 16 && y < q.bottom + 16;
      });
    };
    b.addEventListener('pointerdown', e => {
      if (b.disabled || document.body.dataset.physicsMode !== 'browse') return;
      e.preventDefault();
      b.setPointerCapture(e.pointerId);
      from = [e.clientX, e.clientY];
      b.classList.add('held');
      free(b.dataset.rune).forEach(s => s.classList.add('here'));
      A.sfx.tick();
    });
    b.addEventListener('pointermove', e => {
      if (from) b.style.transform = `translate(${e.clientX - from[0]}px, ${e.clientY - from[1]}px) scale(1.15)`;
    });
    for (const type of ['pointerup', 'pointercancel']) b.addEventListener(type, () => {
      if (!from) return;
      from = null;
      const near = under();
      b.classList.remove('held');
      slots.querySelectorAll('.here').forEach(s => s.classList.remove('here'));
      drop(near);
    });
    b.addEventListener('keydown', e => { // no mouse, no problem: Enter carves it for you
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      if (free(b.dataset.rune)[0]) settle(b, free(b.dataset.rune)[0]); else drop(null);
    });
  }

  /* ==================== wiring ==================== */

  let width = 0;
  window.addEventListener('resize', () => {
    // Phones resize the window every time the address bar breathes. Ignore the breathing.
    if (window.innerWidth === width && Math.abs(window.innerHeight * Math.min(window.devicePixelRatio || 1, 2) - canvas.height) < 260) return;
    width = window.innerWidth;
    weave();
  });
  new MutationObserver(() => {
    root.classList.toggle('net', isNet());
    root.classList.remove('on-rune', 'on-cell');
    hot = null;
    paint();
    speakTip();
    if (isNet()) setTimeout(breathe, 700);
  }).observe(root, { attributes: true, attributeFilter: ['data-look', 'data-mode'] });
  document.addEventListener('sauda:lang', () => { speak(...line); speakTip(); });

  width = window.innerWidth;
  root.classList.toggle('net', isNet());
  weave();
  speak(...line);
  speakTip();

  setTimeout(breathe, 900);

  window.SaudaGround = {
    creased: () => creased && isNet(),
    cells: () => cells,
    hurry() { lonely = Math.max(lonely, PATIENCE); }, // for the tests, and for the impatient
    restore: iron,
    justKneaded: () => performance.now() - kneadedAt < 300,
    /* Something landed here: a pebble, a headline, a flag. The floor notices. */
    thump(x, y, force = 700) { if (isNet() && !onAir()) ripple(x, y, force); },
    tap(x, y, target) { if (!isFloor(target) || window.SaudaPets.poke(x, y)) return; if (isOld()) touchRune(x, y); else ripple(x, y); }
  };
})();
