/*!
 * SaudaLabs — the intro: "play game to unlock website"
 *
 * A 30-second rhythm game in three acts. The website is the prize, the scenery
 * and, for about ten seconds, the victim.
 *
 *   Act 1  0–10 s   you click, medieval masons raise the website
 *   Act 2  10–20 s  VELA joins in and freezes everything you built
 *   Act 3  20–30 s  robots put it back together, four centuries later
 *
 * The site opens at 30 s no matter how you played. You are welcome.
 * In a hurry? There is a button for that. It is a little shy.
 *
 * Keeping it smooth, even where the browser draws everything on the processor:
 *   - each player has a small canvas of their own (see makeBoard)
 *   - the camera scrolls the page, which browsers are very, very good at
 *   - positions are measured once per look, never once per frame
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
  const ACT = Music.BEATS / 3;        // 24 beats, 10 seconds
  const END = Music.BEATS * BEAT;     // exactly 30 s
  const FIELD = { w: 480, h: 330 };   // circles are placed on this grid and scaled to the real box
  const WIN_AT = 0.7;                 // share of Act 2 you must hit to impress VELA
  const SHIELD_AT = 6;                // hits in a row that protect a piece from the ice

  const SKIN = {
    1: { hue: '#ffb020', fill: '#4a1e0c' },
    2: { hue: '#7fe9ff', fill: '#0e304a' },
    3: { hue: '#38e8ff', fill: '#161a48' }
  };

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  let g = null;   // the running game, or null when everybody is behaving
  let was = null; // the visitor's own look, waiting in the cloakroom while the stage is dressed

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
    for (const b of [2, 4, 6, 8, 10, 12, 13, 14, 16, 18, 19, 20, 22]) put(b, 1, 40, 104, 1.15, 0.8, 1.15);
    // Act 2: quarter notes, then eighths, then sixteenth streams. Possible. Technically.
    for (let b = 25; b < 30; b++) put(b, 2, 33, 116, 0.75, 0.24, 0.3);
    for (let b = 30; b < 36; b += 0.5) put(b, 2, 29, 92, 0.58, 0.16, 0.2);
    for (let i = 0; i < 32; i++) if (i % 16 < 14) put(36 + i / 4, 2, 25, i % 16 ? 32 : 140, 0.5, 0.12, 0.14);
    // Act 3: the hug returns, with robots.
    for (const b of [50, 52, 53, 54, 56, 57, 58, 60, 61, 62, 64, 65, 66, 68]) put(b, 3, 38, 104, 1.05, 0.7, 1.05);

    let n = 0;
    notes.forEach((note, i) => {
      if (i && notes[i - 1].act !== note.act) n = 0;
      note.n = (n++ % 8) + 1; // starts at 1, like a civilised list
    });
    return notes;
  }

  /* ==================== the script ==================== */

  const allPieces = () => [...document.querySelectorAll('[data-build]')];
  const piecesOf = tab => [...document.querySelectorAll(`#tab-${tab} [data-build]`)];
  const backwards = list => [...list].reverse();

  function writeScript() {
    const cues = [];
    const at = (beat, fn) => cues.push([beat * BEAT, fn]);
    // The whole site stands in one tall column during the game, in this order.
    const portfolio = [document.querySelector('.topbar'), ...piecesOf('portfolio')];
    const about = piecesOf('about');
    const support = piecesOf('support');
    const footer = document.querySelector('footer');

    // ---- Act 1: the grand tour, under construction, top to bottom
    const shots = [
      { pieces: portfolio.slice(0, 5), from: 0, to: 7 },
      { pieces: portfolio.slice(5), from: 7, to: 13.5 },
      { pieces: about, from: 13.5, to: 18.5 },
      { pieces: [...support, footer], from: 18.5, to: 23 }
    ];
    at(0, () => announce('act1'));
    for (const shot of shots) {
      at(shot.from, () => { g.queue = shot.pieces.slice(1); g.shotEnd = shot.to * BEAT; mason(shot.pieces[0]); }); // the first one is on the house
      at(shot.to - 1.3, () => g.queue.splice(0).forEach((el, i) => later(i * 0.06, () => mason(el, i > 1)))); // the night shift finishes what you missed
    }
    at(6, () => ['400', '600', '700'].forEach(w => document.fonts && document.fonts.load(w + ' 16px "Chakra Petch"').catch(() => {}))); // Act 3 wants its letters ready

    // ---- Act 2: VELA, bottom to top
    at(22.5, () => { stage.classList.add('duel'); speak('vela.hi'); });
    at(24, () => { announce('act2'); root.classList.add('frozen'); g.streak = 0; });
    at(30.5, () => speak('vela.fast'));
    const doomed = [footer, ...backwards(support), ...backwards(about), ...backwards(portfolio)];
    doomed.forEach((el, i) => at(26.5 + (i * 17) / doomed.length, () => doom(el)));
    at(44, lastStand);
    at(45, () => { if (!g.won) { announce('void', 0.8); speak('vela.oops'); emptyLot(); } });
    at(46.7, () => { if (!g.won) speak('vela.fix'); });

    // ---- Act 3: the robots, bottom to top
    const order = [footer, ...support, ...about, ...backwards(portfolio)];
    at(48, () => {
      emptyLot();
      FX.crew.call();
      announce('act3');
      speak('vela.truce');
      g.queue = [...order];
    });
    order.forEach((el, i) => at(48.7 + (i * 19) / order.length, () => { g.due = i + 1; if (g.built < g.due) robots(i % 2 > 0); }));
    at(68.5, () => { show(document.querySelector('.hero-strip')); FX.crew.parade(spot(document.querySelector('.hero-strip'))); });
    at(Music.BEATS, () => finish(false));

    return cues.sort((a, b) => a[0] - b[0]);
  }

  /* ==================== stage directions ==================== */

  const hide = el => { FX.tidy(el); el.classList.add('unbuilt'); };

  /* setTimeout that forgets about it if this game is already over */
  function later(seconds, fn) {
    const me = g;
    setTimeout(() => { if (g === me) fn(); }, seconds * 1000);
  }

  /* The camera is the page's own scroll position. `band` is the strip of screen
     between the clock and the circles, where the construction site is visible. */
  const cam = { y: 0, from: 0, to: 0, t: 1 }; // t: 0 = just started moving, 1 = arrived
  const band = { top: 0, bottom: 0 };
  const spots = new Map(); // piece -> where it stands on the page

  function survey() {
    const scrolled = window.scrollY;
    spots.clear();
    for (const el of allPieces()) {
      const r = el.getBoundingClientRect();
      spots.set(el, { x: r.left, y: r.top + scrolled, w: r.width, h: r.height });
    }
  }

  function spot(el) {
    const p = spots.get(el);
    if (!p) return el.getBoundingClientRect();
    const top = p.y - cam.y;
    return { left: p.x, right: p.x + p.w, top, bottom: top + p.h, width: p.w, height: p.h };
  }

  /* Moves only when the piece is off camera, and then leaves room for its
     neighbours: one good camera move is worth six nervous ones. */
  function show(el) {
    const p = spots.get(el);
    const above = p.y - 30 < cam.to + band.top;
    const below = p.y + p.h > cam.to + band.bottom;
    if (!above && !below) return;
    const room = band.bottom - band.top;
    let y = p.y + p.h / 2 - band.top - room / 2; // in the middle…
    if (p.h * 2 + 60 < room && above !== below) y = below ? p.y - band.top - 34 : p.y + p.h - band.bottom + 10; // …or at the edge, if the next row fits too
    cam.to = clamp(Math.round(y), 0, root.scrollHeight - window.innerHeight);
    cam.from = cam.y;
    cam.t = 0;
  }

  /* Every frame of camera movement repaints the street, so moves are short and
     end on time. No long elegant glide. Hitchcock would complain. */
  function steer(seconds) {
    if (cam.t >= 1) return;
    cam.t = FX.calm ? 1 : Math.min(1, cam.t + seconds / 0.3);
    cam.y = Math.round(cam.from + (cam.to - cam.from) * (1 - (1 - cam.t) ** 3));
    window.scrollTo({ top: cam.y, behavior: 'instant' });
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
    FX.assemble(el, { quiet, dur: 620 });
    return spot(el);
  }

  function doom(el) {
    show(el);
    if (g.streak >= SHIELD_AT) { // you earned this one
      const r = spot(el);
      FX.burst(r.left + r.width / 2, r.top + r.height / 2, FX.colors.FIRE, 22);
      FX.label(r.left + r.width / 2, r.top + r.height / 2, t('hit.saved'), '#ffb020');
      return;
    }
    const me = g;
    if (g.her) { const r = spot(el); FX.zap(g.her.x, g.her.y, r.left + r.width / 2, r.top + r.height / 2, '#7fe9ff', 0.22); }
    FX.freeze(el).then(() => { if (g === me) hide(el); });
  }

  function lastStand() {
    g.won = g.act2.hit / Math.max(1, g.act2.all) >= WIN_AT;
    if (g.won) { speak('vela.wow'); return; }
    const me = g;
    allPieces().filter(el => !el.classList.contains('unbuilt')).forEach(el => {
      const r = spot(el);
      if (r.bottom > band.top && r.top < band.bottom) FX.freeze(el).then(() => { if (g === me) hide(el); });
      else hide(el);
    });
  }

  /* Nothing is standing, so nobody sees us move the scenery four centuries ahead. */
  function emptyLot() {
    if (root.dataset.look === 'scifi') return;
    root.classList.remove('frozen');
    allPieces().forEach(hide);
    Site.setLook('scifi', 'dark', { save: false });
    survey();
  }

  function announce(key, seconds = 1.6) {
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
    speak.timer = setTimeout(() => bubble.classList.remove('show'), 2300);
  }

  /* ==================== the two boards ==================== */

  /* Each player gets a canvas exactly the size of their field. The first version
     drew these circles on a canvas as big as the screen, which is a very elegant
     way to turn a gaming PC into a toaster. */
  function makeBoard(field, hers) {
    const holder = field.querySelector('.field-play');
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { alpha: false });
    const paper = document.createElement('canvas'); // the background, painted once
    const sparks = FX.emitter(hers ? 40 : 80);
    const discs = new Map();
    const words = [];
    const b = { s: 1, left: 0, top: 0, cursor: null };
    let k = 1; // real pixels per CSS pixel
    let ox = 0;
    let oy = 0;
    let clean = false;
    holder.replaceChildren(canvas);

    b.x = n => ox + (hers ? FIELD.w - n.x : n.x) * b.s; // she plays your song in a mirror
    b.y = n => oy + n.y * b.s;

    b.fit = () => {
      const r = holder.getBoundingClientRect();
      k = Math.min(window.devicePixelRatio || 1, 2);
      b.left = r.left;
      b.top = r.top;
      b.s = Math.min(r.width / FIELD.w, r.height / FIELD.h);
      ox = (r.width - FIELD.w * b.s) / 2;
      oy = (r.height - FIELD.h * b.s) / 2;
      canvas.width = paper.width = Math.max(1, Math.round(r.width * k));
      canvas.height = paper.height = Math.max(1, Math.round(r.height * k));
      discs.clear();
      clean = false;

      const c = paper.getContext('2d');
      c.fillStyle = hers ? '#0e1a27' : '#0c0f22';
      c.fillRect(0, 0, paper.width, paper.height);
      c.lineWidth = (hers ? 8 : 1.5) * k;
      c.strokeStyle = hers ? 'rgba(127, 233, 255, 0.07)' : 'rgba(255, 255, 255, 0.05)';
      c.beginPath();
      if (hers) for (let x = -paper.height; x < paper.width; x += 26 * k) { c.moveTo(x, paper.height); c.lineTo(x + paper.height, 0); }
      else for (const q of [0.22, 0.5, 0.8]) { const rr = (paper.height / 2) * q; c.moveTo(paper.width / 2 + rr, paper.height / 2); c.arc(paper.width / 2, paper.height / 2, rr, 0, TAU); }
      c.stroke();
    };

    /* A circle with its number, drawn once and stamped forever after. */
    function disc(n) {
      const key = n.act * 1000 + n.r * 10 + n.n;
      let img = discs.get(key);
      if (!img) {
        const r = n.r * b.s * k;
        const { hue, fill } = SKIN[n.act];
        img = document.createElement('canvas');
        img.width = img.height = Math.ceil((r + 3 * k) * 2);
        const c = img.getContext('2d');
        const m = img.width / 2;
        c.beginPath(); c.arc(m, m, r, 0, TAU);
        c.fillStyle = fill; c.fill();
        c.lineWidth = 3.5 * k; c.strokeStyle = '#ffffff'; c.stroke();
        c.beginPath(); c.arc(m, m, r * 0.82, 0, TAU);
        c.lineWidth = 2.5 * k; c.strokeStyle = hue; c.stroke();
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillStyle = '#ffffff';
        c.font = `700 ${Math.round(r * 0.8)}px "Space Grotesk", system-ui, sans-serif`;
        c.fillText(n.n, m, m + r * 0.05);
        discs.set(key, img);
      }
      return img;
    }

    b.burst = (n, colors, count) => sparks.burst(b.x(n), b.y(n), colors, count);
    b.say = (n, text, color) => words.push({ x: b.x(n), y: b.y(n) - n.r * b.s * 0.8, s: FX.stamp(text, color), life: 0.7 });

    b.draw = (dt, notes) => {
      sparks.move(dt);
      const busy = notes.length || sparks.list.length || words.length || b.cursor;
      if (!busy && clean) return; // an untouched canvas costs the browser nothing
      clean = !busy;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(paper, 0, 0);
      ctx.setTransform(k, 0, 0, k, 0, 0);

      for (let i = notes.length - 1; i >= 0; i--) { // oldest on top
        const n = notes[i];
        const due = n.t - g.t;
        const x = b.x(n);
        const y = b.y(n);
        const r = n.r * b.s;
        const img = disc(n);
        const size = img.width / k;
        ctx.globalAlpha = clamp((n.early - due) / 0.15, 0, 1) * (hers ? 0.5 : 1);
        ctx.drawImage(img, x - size / 2, y - size / 2, size, size);
        ctx.beginPath();
        ctx.arc(x, y, r * (1 + clamp(due / n.early, 0, 1) * 1.5), 0, TAU);
        ctx.lineWidth = 3;
        ctx.strokeStyle = SKIN[n.act].hue;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      sparks.draw(ctx);

      let w = 0;
      for (const p of words) {
        p.life -= dt;
        if (p.life <= 0) continue;
        words[w++] = p;
        p.y -= 36 * dt;
        ctx.globalAlpha = Math.min(1, p.life * 2.4);
        ctx.drawImage(p.s.img, clamp(p.x - p.s.w / 2, 0, canvas.width / k - p.s.w), Math.max(0, p.y - p.s.h / 2), p.s.w, p.s.h);
      }
      words.length = w;
      ctx.globalAlpha = 1;

      if (b.cursor) { // an ordinary mouse pointer, held by an extraordinary ego
        ctx.translate(b.cursor.x, b.cursor.y);
        ctx.beginPath();
        ctx.moveTo(0, 0); ctx.lineTo(0, 21); ctx.lineTo(5, 16.5); ctx.lineTo(8.5, 24); ctx.lineTo(12, 22.4); ctx.lineTo(8.6, 15); ctx.lineTo(15, 15);
        ctx.closePath();
        ctx.fillStyle = '#ff6b4a'; ctx.fill();
        ctx.lineWidth = 1.8; ctx.strokeStyle = '#ffffff'; ctx.stroke();
      }
    };
    return b;
  }

  const mine = makeBoard(you, false);
  const hers = makeBoard(her, true);

  /* Measures the stage. Called when it is dressed and whenever the window changes. */
  function fit() {
    mine.fit();
    hers.fit();
    const w = world.getBoundingClientRect();
    band.top = stage.querySelector('.hud').getBoundingClientRect().bottom + 4;
    band.bottom = Math.min(you.getBoundingClientRect().top, window.innerWidth <= 760 ? her.getBoundingClientRect().top : Infinity) - 6;
    survey();
    const snap = v => Math.floor(v / 4) * 4; // a canvas that starts between two pixels is a blurry canvas
    FX.fence({ left: snap(Math.max(0, w.left - 70)), right: snap(Math.min(window.innerWidth, w.right + 70)), top: snap(band.top), bottom: snap(band.bottom + 6) });
  }

  /* ==================== the game ==================== */

  /* Everything slow happens here, while you are still reading the button: new look,
     new layout, fonts, measuring. The finished site even stands behind the curtain for
     a moment, so the graphics card can learn its lines before the show. */
  function dress() {
    if (was) return;
    was = { look: root.dataset.look, mode: root.dataset.mode };
    Site.loadFonts('scifi');
    root.classList.add('playing');
    Site.setLook('medieval', 'light', { save: false });
    allPieces().forEach(el => { FX.tidy(el); el.classList.remove('dismissed', 'unbuilt'); });
    stage.className = '';
    stage.hidden = false;
    window.scrollTo({ top: 0, behavior: 'instant' });
    cam.y = cam.from = cam.to = 0;
    cam.t = 1;
    fit();
  }

  function undress() {
    stage.hidden = true;
    root.classList.remove('playing', 'frozen');
    FX.fence(null);
    FX.locate(null);
    was = null;
  }

  function start() {
    if (g) return;
    A.wake();
    dress();
    g = {
      t: 0, now: performance.now(), step: 0, cue: 0, notes: writeChart(), queue: [], shotEnd: 0, built: 0, due: 0,
      combo: 0, best: 0, hits: 0, streak: 0, act2: { hit: 0, all: 0 }, won: false,
      mouse: null, her: null, herNext: 0, herWait: 0, shown: '', before: was
    };
    $('endPanel').hidden = true;
    allPieces().forEach(hide); // the rehearsal is over, everybody off the stage
    root.classList.remove('gated');
    world.inert = true;
    FX.locate(spot);
    you.focus({ preventScroll: true });
    g.script = writeScript();
    g.stop = FX.join({ move: frame });
  }

  function finish(skipped) {
    if (!g) return;
    const { hits, best, won, before, stop } = g;
    stop();
    g = null;
    hers.cursor = null;
    FX.clear();
    FX.crew.release();
    A.setFilter(20000);
    undress();
    Site.showTab('portfolio', { remember: false });
    Site.unlock();
    window.scrollTo({ top: 0, behavior: 'instant' });
    if (skipped) { Site.setLook(before.look, before.mode); return; }

    Site.setLook('scifi', 'dark');
    if (won) { Site.store.set('crown', '1'); root.dataset.crown = '1'; }
    $('endTitle').textContent = t(won ? 'end.win' : 'end.title');
    const record = +Site.store.get('record') || 0;
    if (hits > record) Site.store.set('record', String(hits));
    $('endStats').textContent = t('end.stats', { hits, combo: best }) + (record ? t(hits > record ? 'end.newRecord' : 'end.record', { n: record }) : '');
    $('endShare').textContent = t('end.share');
    $('endShare').dataset.brag = t(won ? 'end.bragWin' : 'end.brag', { hits, combo: best });
    $('endPanel').hidden = false;
    $('endGo').focus({ preventScroll: true });
  }

  function judge(note, good, when) {
    note.done = true;
    if (note.act === 2) { g.act2.all++; if (good) g.act2.hit++; }
    if (!good) {
      g.combo = 0;
      g.streak = 0;
      mine.say(note, t('hit.miss'), '#ff8a75');
      return;
    }
    const perfect = Math.abs(note.t - when) < 0.13;
    g.hits++;
    g.combo++;
    g.streak++;
    g.best = Math.max(g.best, g.combo);
    A.sfx.hit(g.combo);
    mine.burst(note, note.act === 1 ? FX.colors.FIRE : note.act === 2 ? FX.colors.ICE : FX.colors.VOLT, 14);
    mine.say(note, t(perfect ? 'hit.perfect' : 'hit.good'), perfect ? '#ffe066' : '#ffffff');
    if (note.act === 1) buildSome();
    if (note.act === 3 && g.built < g.due + 4) {
      const r = robots(true);
      if (r) FX.zap(mine.left + mine.x(note), mine.top, r.left + r.width / 2, r.bottom, '#8af1ff', 0.22);
    }
  }

  /* Acts 1 and 3 forgive almost anything: close enough is close enough.
     Act 2 checks your papers. */
  function tap(px, py, stamped) {
    if (!g) return;
    // The click happened somewhere between two frames. Judging the real moment is only fair.
    const now = g.t + clamp((stamped - g.now) / 1000, -0.1, 0.1);
    const aimed = px !== null; // false: keyboard only, so there is no aim to check
    const far = n => Math.hypot(px - mine.left - mine.x(n), py - mine.top - mine.y(n));
    const near = g.notes.filter(n => {
      if (n.done || n.t - now > n.open || now - n.t > n.late) return false;
      if (n.act !== 2) return !aimed || far(n) <= n.r * mine.s * 2.6;
      return aimed ? far(n) <= n.r * mine.s * 1.3 : Math.abs(n.t - now) < 0.035; // no aim? then show me some rhythm
    });
    if (near.length) {
      const closest = (a, b) => (far(b) < far(a) ? b : a);
      judge(aimed && near[0].act !== 2 ? near.reduce(closest) : near[0], true, now);
      return;
    }
    const next = g.notes.find(n => !n.done && n.t - now < n.early);
    if (next && next.act === 2) judge(next, false, now); // mashing every key is also an answer, just a wrong one
  }

  /* VELA's cursor. It never misses. It is also, if you look closely, a bit smug. */
  function playHers(dt) {
    const notes = g.notes;
    while (g.herNext < notes.length && (notes[g.herNext].act < 2 || notes[g.herNext].t <= g.t)) {
      const n = notes[g.herNext++];
      if (n.act > 1) hers.burst(n, FX.colors.ICE, 5);
    }
    const visible = [];
    for (let i = g.herNext; i < notes.length && notes[i].t - g.t < notes[i].early; i++) visible.push(notes[i]);

    const next = notes[Math.min(g.herNext, notes.length - 1)];
    const prev = notes[Math.max(0, g.herNext - 1)];
    const gap = Math.max(0.05, Math.min(0.45, next.t - prev.t));
    const k = clamp(1 - (next.t - g.t) / gap, 0, 1);
    const e = k * k * (3 - 2 * k);
    const from = prev.act > 1 ? prev : { x: FIELD.w / 2, y: FIELD.h / 2 };
    const x = hers.x(from) + (hers.x(next) - hers.x(from)) * e;
    const y = hers.y(from) + (hers.y(next) - hers.y(from)) * e;
    hers.cursor = { x, y };
    g.her = { x: hers.left + x, y: hers.top + y };
    hers.draw(dt, visible);
  }

  /* Called by fx.js once per animation frame. Hidden tabs get no frames, and the
     clamp below swallows the gap, so switching tabs simply pauses the game. */
  function frame(now, seconds) {
    g.now = now;
    g.t += Math.min(seconds, 0.12);

    const audio = A.context();
    while (g.step * STEP < g.t + 0.18) {
      const wait = g.step * STEP - g.t;
      if (audio && wait > -0.05) Music.play(g.step, audio.currentTime + Math.max(0, wait));
      g.step++;
    }
    while (g && g.cue < g.script.length && g.script[g.cue][0] <= g.t) g.script[g.cue++][1]();
    if (!g) return; // the last cue ends the show

    steer(seconds);
    const visible = [];
    for (const n of g.notes) {
      if (n.done) continue;
      const due = n.t - g.t;
      if (due < -n.late) judge(n, false, g.t);
      else if (due < n.early) visible.push(n);
    }
    const dt = Math.min(0.05, seconds);
    mine.draw(dt, visible);
    if (stage.classList.contains('duel') && (g.herWait += seconds) > 0.013) { // 75 fps is plenty for a cursor nobody controls
      playHers(Math.min(0.05, g.herWait));
      g.herWait = 0;
    }

    const left = Math.max(0, Math.ceil(END - g.t));
    const act = clamp(Math.floor(g.t / (ACT * BEAT)) + 1, 1, 3);
    const hud = `${left}|${g.combo}|${act}`;
    if (hud !== g.shown) { // touch the DOM only when a number really changes
      g.shown = hud;
      $('hudClock').textContent = left;
      $('youCombo').textContent = g.combo + 'x';
      if (stage.dataset.act !== String(act)) stage.dataset.act = act;
    }
  }

  /* ==================== the gate ==================== */

  /* The shy button: it runs while you chase it, gets tired after about a second
     and a bit, and then accepts its fate. Keyboard users are never teased. */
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
    if (was) { // the stage was already dressed. Awkward. Put everything back.
      const { look, mode } = was;
      undress();
      Site.setLook(look, mode, { save: false });
    }
    clearTimeout(openGate.timer);
    setTimeout(() => {
      Site.unlock();
      const pieces = Site.piecesInView();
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
      arrow.style.setProperty('--wait', i % 2 ? '0s' : `${-BEAT}s`);
      ring.appendChild(arrow);
    }
    makeShy($('gateSkip'));
    const sky = stage.querySelector('.snow');
    for (let i = 0; i < (FX.small ? 7 : 14); i++) { // unpaid extras for Act 2
      const flake = document.createElement('i');
      flake.style.cssText = `--x: ${(i * 37) % 100}%; --d: ${2.6 + (i % 5) * 0.5}s; --w: ${-i * 0.7}s`;
      sky.appendChild(flake);
    }
    // Dress the stage behind the curtain, after the gate itself is on screen.
    window.addEventListener('load', () => { openGate.timer = setTimeout(() => { if (!g && root.classList.contains('gated')) dress(); }, 350); });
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
  $('endShare').addEventListener('click', async e => {
    const { brag } = e.currentTarget.dataset;
    try {
      await navigator.clipboard.writeText(brag);
      $('endShare').textContent = t('end.copied');
    } catch (_) { window.prompt(t('end.share'), brag); } // no clipboard here? Old school it is: Ctrl+C
  });
  $('endGo').addEventListener('click', () => { $('endPanel').hidden = true; });

  you.addEventListener('pointermove', e => { if (g) g.mouse = [e.clientX, e.clientY]; });
  you.addEventListener('pointerleave', () => { if (g) g.mouse = null; });
  you.addEventListener('pointerdown', e => { e.preventDefault(); tap(e.clientX, e.clientY, e.timeStamp); });
  her.addEventListener('pointerdown', () => { A.sfx.bonk(); speak('vela.mine'); });
  window.addEventListener('keydown', e => {
    if (!g || e.repeat) return;
    if (e.key === 'Escape') { finish(true); return; }
    if (e.key === ' ' && e.target.closest('button')) return;
    if (e.key === ' ' || /^[zx]$/i.test(e.key)) {
      e.preventDefault();
      tap(...(g.mouse || [null, null]), e.timeStamp); // no mouse around? the keyboard hits the oldest circle
    }
  });
  document.addEventListener('sauda:lang', refresh);
  window.addEventListener('resize', () => { if (was) fit(); });
  if (document.fonts) document.fonts.addEventListener('loadingdone', () => { if (was) survey(); }); // new letters, new walls

  refresh();
  if (root.classList.contains('gated')) openGate();

  /* state().notes is all a bot needs to play this perfectly. VELA found out years ago. */
  window.SaudaIntro = {
    start,
    skip: () => finish(true),
    state: () => g && { t: g.t, hits: g.hits, combo: g.combo, won: g.won, act2: { ...g.act2 }, notes: g.notes }
  };

  /* You read the whole game engine. The site unlocked for you about five hundred
     lines ago. Type SaudaIntro.start() in the console and go show VELA who is boss. */
})();
