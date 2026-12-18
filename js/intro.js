/*!
 * SaudaLabs — the intro: "play game to unlock website"
 *
 * A 45-second rhythm game in three acts. The website is the prize, the scenery
 * and, for about fifteen seconds, the victim.
 *
 *   Act 1  0–15 s   you click, medieval masons raise the website
 *   Act 2  15–30 s  VELA joins in and freezes everything you built
 *   Act 3  30–45 s  robots put it back together, four centuries later
 *
 * The site opens at 45 s no matter how you played. You are welcome.
 * In a hurry? There is a button for that. It is a little shy.
 */
(() => {
  'use strict';

  const FX = window.SaudaFX;
  const A = window.SaudaAudio;
  const Music = window.SaudaMusic;
  const Site = window.SaudaSite;
  const t = window.SaudaI18n.t;

  const $ = id => document.getElementById(id);
  const root = document.documentElement;
  const world = Site.world;
  const gate = $('gate');
  const stage = $('stage');
  const you = $('fieldYou');
  const her = $('fieldVela');

  const TAU = Math.PI * 2;
  const BEAT = 60 / Music.BPM;
  const STEP = BEAT / 4;
  const END = 96 * BEAT;              // exactly 45 s
  const FIELD = { w: 480, h: 330 };   // circles are placed on this grid and scaled to the real box
  const WIN_AT = 0.7;                 // share of Act 2 you must hit to impress VELA
  const SHIELD_AT = 6;                // hits in a row that protect a piece from the ice
  const CAMERA = FX.small ? 0.72 : 0.62;

  const SKIN = {
    1: { hue: '#ffb020', fill: 'rgba(74, 30, 12, 0.9)' },
    2: { hue: '#7fe9ff', fill: 'rgba(14, 48, 74, 0.9)' },
    3: { hue: '#38e8ff', fill: 'rgba(22, 26, 72, 0.9)' }
  };

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  let g = null; // the running game, or null when everybody is behaving

  /* ==================== the chart ==================== */

  /* mulberry32: tiny, fast, and always deals the same cards, so every visitor
     gets the same song. Seeded with 10, obviously. */
  function seeded(a) {
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let n = Math.imul(a ^ (a >>> 15), 1 | a);
      n = (n + Math.imul(n ^ (n >>> 7), 61 | n)) ^ n;
      return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* early/late: seconds a circle is visible before/after its beat.
     open: how long before the beat a click already counts. */
  function writeChart() {
    const rand = seeded(10);
    const notes = [];
    let x = FIELD.w / 2;
    let y = FIELD.h / 2;
    let dir = 0;

    const put = (beat, act, r, jump, early, late, open) => {
      const m = r + 12;
      const crowded = (px, py) => act !== 2 && notes.slice(-3, -1).some(o => Math.hypot(o.x - px, o.y - py) < r * 2 + 6);
      let nx;
      let ny;
      let a;
      let tries = 0;
      do { // walk from the last circle, so the next one is always close to the mouse
        a = dir + (rand() - 0.5) * (tries ? 6.2 : 2);
        nx = x + Math.cos(a) * jump;
        ny = y + Math.sin(a) * jump;
      } while (++tries < 40 && (nx < m || nx > FIELD.w - m || ny < m || ny > FIELD.h - m || crowded(nx, ny)));
      x = clamp(nx, m, FIELD.w - m);
      y = clamp(ny, m, FIELD.h - m);
      dir = a;
      notes.push({ t: beat * BEAT, act, x, y, r, early, late, open, done: false });
    };

    // Act 1: a warm hug.
    for (const b of [2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 21, 22, 24, 26, 28, 29, 30]) put(b, 1, 40, 104, 1.15, 0.8, 1.15);
    // Act 2: quarter notes, then eighths, then sixteenth streams. Possible. Technically.
    for (let b = 33; b < 40; b++) put(b, 2, 33, 120, 0.8, 0.24, 0.3);
    for (let b = 40; b < 48; b += 0.5) put(b, 2, 29, 96, 0.6, 0.16, 0.2);
    for (let i = 0; i < 48; i++) if (i % 16 < 14) put(48 + i / 4, 2, 25, i % 16 ? 34 : 150, 0.5, 0.12, 0.14);
    // Act 3: the hug returns, with robots.
    for (const b of [66, 68, 70, 72, 73, 74, 76, 77, 78, 80, 81, 82, 84, 85, 86, 88, 89, 90, 92]) put(b, 3, 38, 104, 1.05, 0.7, 1.05);

    let n = 0;
    notes.forEach((note, i) => {
      if (i && notes[i - 1].act !== note.act) n = 0;
      note.n = (n++ % 8) + 1; // starts at 1, like a civilised list
    });
    return notes;
  }

  /* ==================== the script ==================== */

  const piecesOf = tab => [...document.querySelectorAll(`#tab-${tab} [data-build]`)];

  function writeScript() {
    const cues = [];
    const at = (beat, fn) => cues.push([beat * BEAT, fn]);
    const portfolio = [document.querySelector('.topbar'), ...piecesOf('portfolio'), document.querySelector('footer')];
    const about = piecesOf('about');
    const support = piecesOf('support');

    // ---- Act 1: the grand tour, under construction
    const shots = [
      { pieces: portfolio.slice(0, 5), from: 0, to: 9 },
      { pieces: portfolio.slice(5), from: 9, to: 18 },
      { pieces: about, from: 18, to: 25.5 },
      { pieces: support, from: 25.5, to: 31.5 }
    ];
    at(0, () => { announce('act1'); FX.weather('embers', 14); });
    for (const shot of shots) {
      at(shot.from, () => { g.queue = shot.pieces.slice(1); g.shotEnd = shot.to * BEAT; mason(shot.pieces[0]); }); // the first one is on the house
      at(shot.to - 1.3, () => g.queue.splice(0).forEach((el, i) => later(i * 0.07, () => mason(el, i > 1)))); // the night shift finishes what you missed
    }

    // ---- Act 2: VELA
    at(31, () => { stage.classList.add('duel'); speak('vela.hi'); });
    at(32, () => { announce('act2'); FX.weather('snow', 60); root.classList.add('frozen'); g.streak = 0; });
    at(41, () => speak('vela.fast'));
    const doomed = [...support.reverse(), ...about.reverse(), ...portfolio.slice().reverse()];
    doomed.forEach((el, i) => at(35 + (i * 24.5) / doomed.length, () => doom(el)));
    at(60, lastStand);
    at(61.4, () => { if (!g.won) { FX.weather(null); announce('void', 2.2); speak('vela.oops'); } });
    at(63, () => { if (!g.won) speak('vela.fix'); });

    // ---- Act 3: the robots
    at(64, () => {
      root.classList.remove('frozen');
      allPieces().forEach(hide);
      Site.setLook('scifi', 'dark', { save: false });
      FX.weather('bits', 45);
      FX.crew.call();
      announce('act3');
      speak('vela.truce');
      g.queue = [...order];
    });
    const order = [...about.reverse(), ...support.reverse(), ...portfolio.slice().reverse()];
    order.forEach((el, i) => at(65 + (i * 25) / order.length, () => { g.due = i + 1; if (g.built < g.due) robots(i % 2 > 0); }));
    at(91.5, () => FX.crew.parade(document.querySelector('.hero-strip').getBoundingClientRect()));
    at(96, () => finish(false));

    return cues.sort((a, b) => a[0] - b[0]);
  }

  /* ==================== stage directions ==================== */

  const allPieces = () => [...document.querySelectorAll('[data-build]')];
  const hide = el => { FX.tidy(el); el.classList.add('unbuilt'); };

  /* setTimeout that forgets about it if this game is already over */
  function later(seconds, fn) {
    const me = g;
    setTimeout(() => { if (g === me) fn(); }, seconds * 1000);
  }

  /* Point the camera at a piece, changing tab if it lives in another one. */
  function show(el) {
    const panel = el.closest('.tab-panel');
    const tab = panel ? panel.id.slice(4) : 'portfolio';
    if (!$('tab-' + tab).classList.contains('active')) Site.showTab(tab, { remember: false });

    const w = world.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    const zoom = w.width / world.offsetWidth || 1; // the camera may still be moving
    const top = 58;
    const height = Math.max(120, you.getBoundingClientRect().top - top - 16);
    const middle = ((r.top - w.top + r.height / 2) / zoom) * CAMERA;
    const lowest = Math.min(top, top + height - world.offsetHeight * CAMERA);
    const y = clamp(top + height / 2 - middle, lowest, top);
    world.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0) scale(${CAMERA})`;
  }

  function mason(el, quiet) { show(el); FX.raise(el, { quiet }); }

  /* A click pays for its share of the pieces left in this shot. */
  function buildSome() {
    const clicksLeft = g.notes.filter(n => !n.done && n.t < g.shotEnd).length + 1;
    g.queue.splice(0, Math.ceil(g.queue.length / clicksLeft)).forEach((el, i) => later(i * 0.09, () => mason(el, i > 0)));
  }

  /* Robots work to a timetable. Your clicks keep them up to four pieces ahead of it. */
  function robots(quiet) {
    const el = g.queue.shift();
    if (!el) return null;
    g.built++;
    show(el);
    FX.assemble(el, { quiet });
    return el.getBoundingClientRect();
  }

  function doom(el) {
    show(el);
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    if (g.streak >= SHIELD_AT) { // you earned this one
      FX.burst(x, y, FX.colors.FIRE, 30);
      popup(x, y, t('hit.saved'), '#ffb020');
      return;
    }
    const me = g;
    if (g.her) FX.zap(g.her.x, g.her.y, x, y, '#7fe9ff', 0.26);
    FX.freeze(el).then(() => { if (g === me) hide(el); });
  }

  function lastStand() {
    g.won = g.act2.hit / Math.max(1, g.act2.all) >= WIN_AT;
    if (g.won) { speak('vela.wow'); return; }
    const me = g;
    allPieces().filter(el => !el.classList.contains('unbuilt')).forEach(el => {
      if (el.offsetParent) FX.freeze(el).then(() => { if (g === me) hide(el); });
      else hide(el);
    });
  }

  function announce(key, seconds = 1.9) {
    const big = $('bigText');
    big.querySelector('strong').textContent = t(key + '.title');
    big.querySelector('span').textContent = t(key + '.text');
    big.style.setProperty('--stay', seconds + 's');
    big.classList.remove('show');
    void big.offsetWidth; // restarts the CSS animation; the oldest trick in the spellbook
    big.classList.add('show');
  }

  function speak(key) {
    const bubble = $('velaSays');
    bubble.textContent = t(key);
    bubble.classList.add('show');
    clearTimeout(speak.timer);
    speak.timer = setTimeout(() => bubble.classList.remove('show'), 2600);
  }

  const popup = (x, y, text, color) => g.popups.push({ x, y, text, color, life: 0.7 });

  /* ==================== the game ==================== */

  function area(field) {
    const r = field.querySelector('.field-play').getBoundingClientRect();
    const s = Math.min(r.width / FIELD.w, r.height / FIELD.h);
    return { s, x: r.left + (r.width - FIELD.w * s) / 2, y: r.top + (r.height - FIELD.h * s) / 2 };
  }

  function start() {
    if (g) return;
    A.wake();
    g = {
      t: 0, step: 0, cue: 0, notes: writeChart(), popups: [], queue: [], shotEnd: 0, built: 0, due: 0,
      combo: 0, best: 0, hits: 0, streak: 0, act2: { hit: 0, all: 0 }, won: false,
      mouse: null, her: null, herNext: 0, shown: '',
      before: { look: root.dataset.look, mode: root.dataset.mode }
    };
    $('endPanel').hidden = true;
    root.classList.remove('gated');
    root.classList.add('playing');
    stage.hidden = false;
    stage.className = '';
    world.inert = true;
    window.scrollTo(0, 0);
    Site.loadFonts('scifi');
    Site.setLook('medieval', 'light', { save: false });
    allPieces().forEach(el => { hide(el); el.classList.remove('dismissed'); });
    Site.showTab('portfolio', { remember: false });
    you.focus({ preventScroll: true });
    g.script = writeScript();
    g.stop = FX.paint(frame);
  }

  function finish(skipped) {
    if (!g) return;
    const { hits, best, won, before, stop } = g;
    stop();
    g = null;
    FX.weather(null);
    FX.clear();
    FX.crew.release();
    A.setFilter(20000);
    root.classList.remove('frozen');
    stage.hidden = true;
    Site.showTab('portfolio', { remember: false });
    Site.unlock();
    window.scrollTo(0, 0);
    if (skipped) { Site.setLook(before.look, before.mode); return; }

    Site.setLook('scifi', 'dark');
    if (won) { Site.store.set('crown', '1'); root.dataset.crown = '1'; }
    $('endTitle').textContent = t(won ? 'end.win' : 'end.title');
    $('endStats').textContent = t('end.stats', { hits, combo: best });
    $('endPanel').hidden = false;
    $('endGo').focus({ preventScroll: true });
  }

  function judge(note, box, good) {
    note.done = true;
    const x = box.x + note.x * box.s;
    const y = box.y + note.y * box.s;
    if (note.act === 2) { g.act2.all++; if (good) g.act2.hit++; }
    if (!good) {
      g.combo = 0;
      g.streak = 0;
      popup(x, y, t('hit.miss'), '#ff8a75');
      return;
    }
    const perfect = Math.abs(note.t - g.t) < 0.13;
    g.hits++;
    g.combo++;
    g.streak++;
    g.best = Math.max(g.best, g.combo);
    A.sfx.hit(g.combo);
    FX.burst(x, y, note.act === 1 ? FX.colors.FIRE : note.act === 2 ? FX.colors.ICE : FX.colors.VOLT, 16);
    popup(x, y - note.r * box.s, t(perfect ? 'hit.perfect' : 'hit.good'), perfect ? '#ffe066' : '#ffffff');
    if (note.act === 1) buildSome();
    if (note.act === 3 && g.built < g.due + 4) {
      const r = robots(true);
      if (r) FX.zap(x, y, r.left + r.width / 2, r.bottom, '#8af1ff', 0.24);
    }
  }

  /* Acts 1 and 3 forgive almost anything: close enough is close enough.
     Act 2 checks your papers. */
  function tap(px, py) {
    if (!g) return;
    const box = area(you);
    const aimed = px !== null; // false: keyboard only, so there is no aim to check
    const far = n => Math.hypot(px - box.x - n.x * box.s, py - box.y - n.y * box.s);
    const near = g.notes.filter(n => {
      if (n.done || n.t - g.t > n.open || g.t - n.t > n.late) return false;
      if (n.act !== 2) return !aimed || far(n) <= n.r * box.s * 2.6;
      return aimed ? far(n) <= n.r * box.s * 1.3 : Math.abs(n.t - g.t) < 0.035; // no aim? then show me some rhythm
    });
    if (near.length) {
      const closest = (a, b) => (far(b) < far(a) ? b : a);
      judge(aimed && near[0].act !== 2 ? near.reduce(closest) : near[0], box, true);
      return;
    }
    const next = g.notes.find(n => !n.done && n.t - g.t < n.early);
    if (next && next.act === 2) judge(next, box, false); // mashing every key is also an answer, just a wrong one
  }

  function drawNote(ctx, n, x, y, r, due, alpha) {
    const skin = SKIN[n.act];
    const ring = r * (1 + clamp(due / n.early, 0, 1) * 1.5);
    ctx.globalAlpha = alpha * clamp((n.early - due) / 0.15, 0, 1);
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
    ctx.fillStyle = skin.fill; ctx.fill();
    ctx.lineWidth = 3.5; ctx.strokeStyle = '#ffffff'; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, r * 0.82, 0, TAU);
    ctx.lineWidth = 2.5; ctx.strokeStyle = skin.hue; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, ring, 0, TAU);
    ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = `700 ${Math.round(r * 0.8)}px "Space Grotesk", system-ui, sans-serif`;
    ctx.fillText(n.n, x, y + r * 0.05);
  }

  /* VELA's cursor. It never misses. It is also, if you look closely, a bit smug. */
  function drawHer(ctx, box) {
    const notes = g.notes;
    while (g.herNext < notes.length && (notes[g.herNext].act < 2 || notes[g.herNext].t <= g.t)) {
      const n = notes[g.herNext++];
      if (n.act > 1) FX.burst(box.x + (FIELD.w - n.x) * box.s, box.y + n.y * box.s, FX.colors.ICE, 6);
    }
    for (let i = notes.length - 1; i >= g.herNext; i--) {
      const n = notes[i];
      const due = n.t - g.t;
      if (due < n.early) drawNote(ctx, n, box.x + (FIELD.w - n.x) * box.s, box.y + n.y * box.s, n.r * box.s, due, 0.42);
    }
    const next = notes[Math.min(g.herNext, notes.length - 1)];
    const prev = notes[Math.max(0, g.herNext - 1)];
    const gap = Math.max(0.05, Math.min(0.45, next.t - prev.t));
    const k = clamp(1 - (next.t - g.t) / gap, 0, 1);
    const e = k * k * (3 - 2 * k);
    const at = n => ({ x: box.x + (FIELD.w - n.x) * box.s, y: box.y + n.y * box.s });
    const from = prev.act > 1 ? at(prev) : { x: box.x + (FIELD.w / 2) * box.s, y: box.y + (FIELD.h / 2) * box.s };
    const to = at(next);
    g.her = { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e };

    ctx.globalAlpha = 0.95;
    ctx.save();
    ctx.translate(g.her.x, g.her.y);
    ctx.beginPath(); // an ordinary mouse pointer, held by an extraordinary ego
    ctx.moveTo(0, 0); ctx.lineTo(0, 21); ctx.lineTo(5, 16.5); ctx.lineTo(8.5, 24); ctx.lineTo(12, 22.4); ctx.lineTo(8.6, 15); ctx.lineTo(15, 15);
    ctx.closePath();
    ctx.fillStyle = '#ff6b4a'; ctx.fill();
    ctx.lineWidth = 1.8; ctx.strokeStyle = '#ffffff'; ctx.stroke();
    ctx.restore();
  }

  /* Called by fx.js once per animation frame. Hidden tabs get no frames, and the
     clamp below swallows the gap, so switching tabs simply pauses the game. */
  function frame(ctx, now, dt) {
    g.t += Math.min(dt, 0.12);

    const audio = A.context();
    while (g.step * STEP < g.t + 0.18) {
      const wait = g.step * STEP - g.t;
      if (audio && wait > -0.05) Music.play(g.step, audio.currentTime + Math.max(0, wait));
      g.step++;
    }
    while (g && g.cue < g.script.length && g.script[g.cue][0] <= g.t) g.script[g.cue++][1]();
    if (!g) return; // the last cue ends the show

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const box = area(you);
    const visible = [];
    for (const n of g.notes) {
      if (n.done) continue;
      const due = n.t - g.t;
      if (due < -n.late) judge(n, box, false);
      else if (due < n.early) visible.push(n);
    }
    for (let i = visible.length - 1; i >= 0; i--) { // oldest on top
      const n = visible[i];
      drawNote(ctx, n, box.x + n.x * box.s, box.y + n.y * box.s, n.r * box.s, n.t - g.t, 1);
    }
    if (stage.classList.contains('duel')) drawHer(ctx, area(her));

    g.popups = g.popups.filter(p => (p.life -= dt) > 0);
    ctx.font = '800 17px "Space Grotesk", system-ui, sans-serif';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(8, 10, 20, 0.85)';
    for (const p of g.popups) {
      p.y -= 36 * dt;
      ctx.globalAlpha = Math.min(1, p.life * 2.4);
      ctx.strokeText(p.text, p.x, p.y);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x, p.y);
    }
    ctx.restore();

    const act = clamp(Math.floor(g.t / (32 * BEAT)) + 1, 1, 3);
    const hud = `${Math.ceil(END - g.t)}|${g.combo}|${act}`;
    if (hud !== g.shown) { // touch the DOM only when a number really changes
      g.shown = hud;
      $('hudClock').textContent = Math.max(0, Math.ceil(END - g.t));
      $('youCombo').textContent = g.combo + 'x';
      stage.dataset.act = act;
    }
  }

  /* ==================== the gate ==================== */

  /* The shy button: it runs while you chase it, gets tired after about a second
     and a half, and then accepts its fate. Keyboard users are never teased. */
  function makeShy(btn) {
    let breath = 1.3;
    let x = 0;
    let y = 0;
    let lastSeen = 0;
    let lastJump = 0;
    let dodges = 0;

    const tired = () => breath <= 0;
    function giveUp() {
      breath = 0;
      btn.classList.add('tired');
      btn.textContent = t('gate.tired');
    }
    function jump(px, py) {
      const r = btn.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const away = Math.atan2(cy - py, cx - px) + (Math.random() - 0.5) * 1.2;
      const goX = clamp(cx + Math.cos(away) * 190, r.width / 2 + 12, window.innerWidth - r.width / 2 - 12);
      const goY = clamp(cy + Math.sin(away) * 130, r.height / 2 + 12, window.innerHeight - r.height / 2 - 12);
      const stuck = Math.hypot(goX - cx, goY - cy) < 60; // cornered: leap over the mouse
      x += (stuck ? window.innerWidth / 2 : goX) - cx;
      y += (stuck ? window.innerHeight * 0.8 : goY) - cy;
      btn.style.transform = `translate(${x.toFixed(0)}px, ${y.toFixed(0)}px)`;
      A.context() && A.sfx.dodge(); // no sound before the first click: browser's rules, not ours
      dodges++;
    }

    window.addEventListener('pointermove', e => {
      if (tired() || e.pointerType !== 'mouse' || !root.classList.contains('gated') || FX.calm) return;
      const r = btn.getBoundingClientRect();
      const d = Math.hypot(e.clientX - clamp(e.clientX, r.left, r.right), e.clientY - clamp(e.clientY, r.top, r.bottom));
      const now = performance.now();
      if (d < 240 && dodges) breath -= Math.min(0.12, (now - lastSeen) / 1000);
      lastSeen = now;
      if (tired()) { giveUp(); return; }
      if (d < 70 && now - lastJump > 170) { lastJump = now; jump(e.clientX, e.clientY); }
    });
    btn.addEventListener('pointerdown', e => {
      if (tired() || e.pointerType === 'mouse' || FX.calm) return;
      if (dodges < 2) { e.preventDefault(); btn.dataset.dodged = '1'; jump(e.clientX, e.clientY); } else giveUp();
    });
    btn.addEventListener('click', e => {
      if (btn.dataset.dodged && e.detail) { delete btn.dataset.dodged; return; } // that tap was the dodge
      lame();
    });
  }

  function lame() {
    if (gate.classList.contains('lame')) return;
    A.sfx.lame();
    gate.classList.add('lame');
    $('lameBig').textContent = t('lame.big');
    $('lameSmall').textContent = t('lame.small');
    setTimeout(() => {
      const pieces = Site.piecesInView();
      Site.unlock();
      pieces.forEach(el => el.classList.add('unbuilt'));
      pieces.forEach((el, i) => setTimeout(() => FX.raise(el, { dur: 460, quiet: i % 2 > 0 }), 120 + i * 130));
      gate.classList.remove('lame');
    }, FX.calm ? 600 : 2100);
  }

  function openGate() {
    world.inert = true;
    const ring = gate.querySelector('.gate-arrows');
    for (let i = 0; i < 12; i++) { // twelve arrows, because eleven would be subtle
      const a = (i / 12) * TAU + 0.26;
      const arrow = document.createElement('i');
      arrow.style.setProperty('--x', Math.cos(a).toFixed(3));
      arrow.style.setProperty('--y', Math.sin(a).toFixed(3));
      arrow.style.setProperty('--turn', Math.atan2(-Math.sin(a) * 0.55, -Math.cos(a)).toFixed(3) + 'rad');
      arrow.style.setProperty('--wait', `${-(i % 3) * 0.16}s`);
      ring.appendChild(arrow);
    }
    makeShy($('gateSkip'));
    Site.loadFonts('medieval'); // so the castle does not open in Times New Roman
  }

  /* ==================== wiring ==================== */

  function refresh() {
    $('hudMute').textContent = A.isMuted() ? '🔇' : '🔊';
    $('hudMute').setAttribute('aria-label', t(A.isMuted() ? 'sound.on' : 'sound.off'));
    $('hudSkip').textContent = t('game.skip');
    you.setAttribute('aria-label', t('game.area'));
    document.querySelectorAll('[data-sticker]').forEach(el => { el.textContent = t('gate.sticker' + el.dataset.sticker); });
  }

  $('gatePlay').addEventListener('click', start);
  document.querySelectorAll('[data-start-game]').forEach(b => b.addEventListener('click', start));
  $('hudSkip').addEventListener('click', () => finish(true));
  $('hudMute').addEventListener('click', () => { A.setMuted(!A.isMuted()); refresh(); });
  $('endGo').addEventListener('click', () => { $('endPanel').hidden = true; });

  you.addEventListener('pointermove', e => { if (g) g.mouse = [e.clientX, e.clientY]; });
  you.addEventListener('pointerleave', () => { if (g) g.mouse = null; });
  you.addEventListener('pointerdown', e => { e.preventDefault(); tap(e.clientX, e.clientY); });
  her.addEventListener('pointerdown', () => { A.sfx.bonk(); speak('vela.mine'); });
  window.addEventListener('keydown', e => {
    if (!g || e.repeat) return;
    if (e.key === 'Escape') { finish(true); return; }
    if (e.key === ' ' && e.target.closest('button')) return;
    if (e.key === ' ' || /^[zx]$/i.test(e.key)) {
      e.preventDefault();
      tap(...(g.mouse || [null, null])); // no mouse around? the keyboard hits the oldest circle
    }
  });
  document.addEventListener('sauda:lang', refresh);

  refresh();
  if (root.classList.contains('gated')) openGate();

  /* state().notes is all a bot needs to play this perfectly. VELA found out years ago. */
  window.SaudaIntro = {
    start,
    skip: () => finish(true),
    state: () => g && { t: g.t, hits: g.hits, combo: g.combo, won: g.won, act2: { ...g.act2 }, notes: g.notes }
  };

  /* You read the whole game engine. The site unlocked for you about four hundred
     lines ago. Type SaudaIntro.start() in the console and go show VELA who is boss. */
})();
