/*!
 * SaudaLabs — the intro: "play game to unlock website"
 *
 * A 30-second rhythm game in three acts. The website is the prize, the scenery
 * and, for about ten seconds, the victim.
 *
 *   Act 1  0–10 s   you click, medieval masons raise the website
 *   Act 2  10–20 s  VELA falls from the sky and freezes everything you built
 *   Act 3  20–30 s  robots put it back together, four centuries later
 *
 * The site opens at 30 s no matter how you played. You are welcome.
 * In a hurry? There is a button for that. It is a little shy. Everybody else has to
 * shake a virus first. (A drawing of one. We are a website, not a hospital.)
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
  const WIN_AT = 0.7;                 // share of Act 2 you must hit to empty VELA's HP
  const SHIELD_AT = 6;                // hits in a row that protect a piece from the ice

  const FILL = { 1: '#4a1e0c', 2: '#0e304a', 3: '#161a48' }; // inside of a circle, per act
  const HUES = ['#ffb020', '#4fd67c', '#5fb0ff', '#ff7387'];  // one colour per combo, the osu! way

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
     open: how long before the beat a click already counts.

     A combo always reads 1, 2, 3… in one colour, and the next one waits behind the
     curtain until the last circle of this one is due. So nothing starts at 8. */
  function writeChart() {
    const rand = seeded(10);
    const notes = [];
    let x = FIELD.w / 2;
    let y = FIELD.h / 2;
    let dir = 0;
    let combos = 0;

    const combo = (beats, act, r, jump, early, late, open) => {
      const m = r + 12;
      const hue = HUES[combos++ % HUES.length];
      const curtain = notes.length ? notes[notes.length - 1].t : -early;
      const crowded = (px, py) => act !== 2 && notes.slice(-3, -1).some(o => Math.hypot(o.x - px, o.y - py) < r * 2 + 6);
      beats.forEach((beat, i) => {
        const leap = act === 2 && jump < 60 && !i ? 140 : jump; // a stream starts with a jump. Tradition.
        let nx;
        let ny;
        let a;
        let tries = 0;
        do { // walk from the last circle, so the next one is always close to the mouse
          a = dir + (rand() - 0.5) * (tries ? 6.2 : 2);
          nx = x + Math.cos(a) * leap;
          ny = y + Math.sin(a) * leap;
        } while (++tries < 40 && (nx < m || nx > FIELD.w - m || ny < m || ny > FIELD.h - m || crowded(nx, ny)));
        x = clamp(nx, m, FIELD.w - m);
        y = clamp(ny, m, FIELD.h - m);
        dir = a;
        const at = beat * BEAT;
        notes.push({ t: at, act, x, y, r, n: i + 1, hue, early: Math.min(early, at - curtain), late, open, done: false });
      });
    };
    const run = (from, count, gap) => Array.from({ length: count }, (_, i) => from + i * gap);

    // Act 1: a warm hug, with time to look at the castle growing behind it.
    for (const [from, count] of [[2, 3], [8, 3], [14, 3], [20, 2]]) combo(run(from, count, 2), 1, 40, 104, 1.15, 0.8, 1.15);
    // Act 2: quarter notes, then eighths, then sixteenth streams. Possible. Technically.
    combo(run(27, 3, 1), 2, 33, 116, 0.75, 0.24, 0.3);
    for (const [from, count] of [[30, 7], [34, 3]]) combo(run(from, count, 0.5), 2, 29, 92, 0.58, 0.16, 0.2);
    for (const from of [36, 40]) combo(run(from, 13, 0.25), 2, 25, 32, 0.5, 0.12, 0.14);
    // Act 3: the hug returns, with robots.
    for (const [from, count] of [[50, 3], [56, 3], [62, 4]]) combo(run(from, count, 2), 3, 38, 104, 1.05, 0.7, 1.05);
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
    at(23, cutscene);
    at(24, () => { A.sfx.land(); root.classList.add('frozen'); g.streak = 0; });
    at(26, () => { stage.classList.add('duel'); speak('vela.hi'); });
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

  /* The camera is the page's own scroll position. `band` is the part of the screen right
     behind the circles: whatever is being built goes there, so you see it while you play. */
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
    g.won = g.act2.hit >= g.goal;
    if (g.won) { speak('vela.wow'); return; }
    const me = g;
    const middle = window.innerHeight / 2;
    const far = r => Math.abs(r.top + r.height / 2 - middle);
    const left = allPieces().filter(el => !el.classList.contains('unbuilt')).map(el => ({ el, r: spot(el) })).sort((a, b) => far(a.r) - far(b.r));
    left.forEach(({ el, r }, i) => { // the front row shatters, the back row quietly leaves
      if (i < 5 && r.bottom > 0 && r.top < window.innerHeight) FX.freeze(el).then(() => { if (g === me) hide(el); });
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

  const FACE = { 'vela.fast': 'smug', 'vela.oops': 'laugh', 'vela.wow': 'wow', 'vela.mine': 'wow' };
  const sprite = $('velaSprite');

  function speak(key) {
    const bubble = $('velaSays');
    bubble.textContent = t(key);
    bubble.classList.add('show');
    sprite.dataset.face = FACE[key] || 'smile';
    clearTimeout(speak.timer);
    speak.timer = setTimeout(() => {
      bubble.classList.remove('show');
      sprite.dataset.face = g && g.act2.hit > g.goal * 0.6 ? 'wow' : 'calm'; // you are good. She noticed.
    }, 2300);
  }

  /* One second, one landing, zero explanations. She starts falling on beat 23 and hits
     the floor exactly on beat 24. Ten years of piano lessons were not wasted. */
  function cutscene() {
    const cut = $('cutIn');
    cut.querySelector('strong').textContent = t('cut.title');
    cut.querySelector('span').textContent = t('cut.text');
    stage.classList.add('rival');
    cut.classList.add('show');
    A.sfx.fall();
    if (FX.calm || !sprite.animate) return;
    const r = sprite.getBoundingClientRect();
    const x = Math.round(window.innerWidth * (FX.small ? 0.5 : 0.7) - (r.left + r.width / 2));
    const floor = cut.offsetTop + cut.offsetHeight - Math.round(r.bottom) - 14;
    const stand = `translate(${x}px, ${floor}px) scale(2)`;
    sprite.animate([
      { transform: `translate(${x}px, ${-Math.round(r.bottom) - 20}px) scale(2)`, easing: 'cubic-bezier(0.5, 0, 1, 0.8)' },
      { transform: `translate(${x}px, ${floor}px) scale(2.3, 1.65)`, offset: 0.32, easing: 'ease-out' },
      { transform: stand, offset: 0.43 },
      { transform: stand, offset: 0.8, easing: 'cubic-bezier(0.6, 0, 0.2, 1)' },
      { transform: 'none' }
    ], BEAT * 3000 + 50);
  }

  /* ==================== the two boards ==================== */

  /* Each player gets a canvas exactly the size of their field: yours is transparent,
     because the website is the show and the circles are the excuse. The first version
     drew these circles on a canvas as big as the screen, which is a very elegant
     way to turn a gaming PC into a toaster. */
  function makeBoard(field, hers) {
    const holder = field.querySelector('.field-play');
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { alpha: !hers });
    const paper = hers && document.createElement('canvas'); // her background, painted once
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
      canvas.width = Math.max(1, Math.round(r.width * k));
      canvas.height = Math.max(1, Math.round(r.height * k));
      discs.clear();
      clean = false;
      if (!hers) return;

      paper.width = canvas.width;
      paper.height = canvas.height;
      const c = paper.getContext('2d');
      c.fillStyle = '#0e1a27';
      c.fillRect(0, 0, paper.width, paper.height);
      c.lineWidth = 8 * k;
      c.strokeStyle = 'rgba(127, 233, 255, 0.07)';
      c.beginPath();
      for (let x = -paper.height; x < paper.width; x += 26 * k) { c.moveTo(x, paper.height); c.lineTo(x + paper.height, 0); }
      c.stroke();
    };

    /* A circle with its number, drawn once and stamped forever after. */
    function disc(n) {
      const key = `${n.hue}${n.r}|${n.n}`;
      let img = discs.get(key);
      if (!img) {
        const r = n.r * b.s * k;
        img = document.createElement('canvas');
        img.width = img.height = Math.ceil((r + 5 * k) * 2);
        const c = img.getContext('2d');
        const m = img.width / 2;
        c.beginPath(); c.arc(m, m, r, 0, TAU);
        c.globalAlpha = hers ? 1 : 0.74; // tinted glass: there is a castle going up back there
        c.fillStyle = FILL[n.act]; c.fill();
        c.globalAlpha = 1;
        c.lineWidth = 8 * k; c.strokeStyle = 'rgba(8, 10, 24, 0.5)'; c.stroke();
        c.lineWidth = 3.5 * k; c.strokeStyle = '#ffffff'; c.stroke();
        c.beginPath(); c.arc(m, m, r * 0.82, 0, TAU);
        c.lineWidth = 3 * k; c.strokeStyle = n.hue; c.stroke();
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
      if (paper) ctx.drawImage(paper, 0, 0);
      else ctx.clearRect(0, 0, canvas.width, canvas.height);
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
        if (!hers) { ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(8, 10, 24, 0.4)'; ctx.stroke(); } // readable on parchment, ice and neon
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = n.hue;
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
    const f = you.getBoundingClientRect();
    const sky = stage.querySelector('.hud').getBoundingClientRect().bottom;
    band.top = Math.max(sky, f.top - 46);
    band.bottom = Math.min(window.innerHeight, f.bottom + 46);
    survey();
    const snap = v => Math.floor(v / 4) * 4; // a canvas that starts between two pixels is a blurry canvas
    FX.fence({ left: snap(Math.max(0, w.left - 70)), right: snap(Math.min(window.innerWidth, w.right + 70)), top: snap(sky + 4), bottom: window.innerHeight });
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
      combo: 0, best: 0, hits: 0, streak: 0, act2: { hit: 0, all: 0 }, goal: 0, won: false,
      mouse: null, her: null, herNext: 0, herWait: 0, hand: 0, shown: '', before: was
    };
    g.goal = Math.ceil(g.notes.filter(n => n.act === 2).length * WIN_AT);
    $('velaHp').style.transform = '';
    stage.classList.add('live');
    $('cutIn').classList.remove('show');
    gate.classList.remove('bugged', 'freed');
    $('bugBox').hidden = true;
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
    const record = +Site.store.get('best') || 0;
    if (hits > record) Site.store.set('best', String(hits));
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
    if (note.act === 2) $('velaHp').style.transform = `scaleX(${Math.max(0, 1 - g.act2.hit / g.goal)})`;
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
      if (n.act < 2) continue;
      hers.burst(n, FX.colors.ICE, 5);
      sprite.dataset.hand = g.hand ^= 1; // left, right, left, right. Classical training.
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

  /* You clicked the shiny button, so now there is a virus. A small, round, completely
     fictional one, sitting on the padlock of the website. Grab him and shake. */
  function meetBug() {
    A.wake();
    A.sfx.pop();
    gate.classList.add('bugged');
    $('bugBox').hidden = false;
    $('bugSays').textContent = t('bug.say0');
    $('gateBug').focus({ preventScroll: true });
  }

  function makeBug(bug) {
    const meter = gate.querySelector('.bug-meter i');
    const pupils = bug.querySelector('.bug-pupils');
    const enough = FX.small ? 1500 : 2600; // pixels of shaking. Phones are small, wrists are not.
    let hand = null;   // where the hand is, while it is holding him
    let grab = null;   // where it grabbed him
    let way = [0, 0];  // the direction of the last movement
    let turned = 0;    // when that direction last flipped: a straight line is a walk, not a shake
    let dizzy = 0;     // 0 = smug, 1 = free website
    let mood = 0;
    let hug = 0;

    const say = key => { $('bugSays').textContent = t(key); };

    function letGo() {
      clearInterval(hug);
      hand = null;
      bug.classList.remove('held');
      bug.style.transform = pupils.style.transform = '';
    }

    function shake(amount) {
      if (dizzy >= 1) return;
      dizzy = Math.min(1, dizzy + amount);
      meter.style.transform = `scaleX(${dizzy})`;
      const now = Math.min(3, Math.floor(dizzy * 4));
      if (now !== mood) { mood = now; bug.dataset.mood = mood; say('bug.say' + mood); }
      if (dizzy < 1) return;
      say('bug.free');
      A.sfx.unlock();
      gate.classList.add('freed');
      letGo();
      setTimeout(() => {
        dizzy = mood = 0; // ready for the next visitor
        delete bug.dataset.mood;
        meter.style.transform = '';
        if (root.classList.contains('gated') && !gate.classList.contains('lame')) start();
      }, FX.calm ? 300 : 800);
    }

    bug.addEventListener('pointerdown', e => {
      e.preventDefault();
      if (dizzy >= 1) return;
      bug.setPointerCapture(e.pointerId);
      grab = hand = [e.clientX, e.clientY];
      turned = 0;
      bug.classList.add('held');
      A.wake();
      if (FX.calm) hug = setInterval(() => shake(0.08), 80); // no shaking required: a firm hug works too
    });
    bug.addEventListener('pointermove', e => {
      if (!hand) return;
      const dx = e.clientX - hand[0];
      const dy = e.clientY - hand[1];
      if (Math.hypot(dx, dy) < 2) return;
      if (dx * way[0] + dy * way[1] < 0) {
        if (e.timeStamp - turned > 70) A.sfx.rattle(dizzy);
        turned = e.timeStamp;
      }
      way = [dx, dy];
      hand = [e.clientX, e.clientY];
      const wide = window.innerWidth * 0.4;
      const high = window.innerHeight * 0.3;
      bug.style.transform = `translate(${clamp(hand[0] - grab[0], -wide, wide)}px, ${clamp(hand[1] - grab[1], -high, high)}px) rotate(${clamp(dx, -24, 24)}deg)`;
      pupils.style.transform = `translate(${clamp(-dx / 3, -6, 6)}px, ${clamp(-dy / 3, -8, 8)}px)`;
      if (turned && e.timeStamp - turned < 400) shake(Math.min(120, Math.hypot(dx, dy)) / enough);
    });
    for (const type of ['pointerup', 'pointercancel']) bug.addEventListener(type, () => {
      if (!hand) return;
      letGo();
      say('bug.more');
    });
    bug.addEventListener('keydown', e => {
      if (!/^(Arrow|Enter| )/.test(e.key)) return;
      e.preventDefault();
      if (e.repeat) return;
      A.sfx.rattle(dizzy);
      way = [way[0] > 0 ? -30 : 30, 0];
      bug.style.transform = `translateX(${way[0]}px)`;
      shake(0.08);
    });
  }

  function openGate() {
    world.inert = true;
    const ring = gate.querySelector('.gate-arrows');
    for (let i = 0; i < 4; i++) { // there used to be twelve. We have matured.
      const a = (i < 2 ? 0 : Math.PI) + (i % 2 ? 0.34 : -0.34);
      const arrow = document.createElement('i');
      arrow.style.setProperty('--x', Math.cos(a).toFixed(3));
      arrow.style.setProperty('--y', Math.sin(a).toFixed(3));
      arrow.style.setProperty('--turn', Math.atan2(-Math.sin(a) * 0.55, -Math.cos(a)).toFixed(3) + 'rad');
      ring.appendChild(arrow);
    }
    makeBug($('gateBug'));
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
    drawRings();
  }

  /* Volume, the osu! way: three rings. The wheel turns the one under the mouse, or the
     big one when there is none. Dragging up and down, or the arrow keys, also work. */
  const rings = [...document.querySelectorAll('[data-vol]')];
  function drawRings() {
    for (const ring of rings) {
      const level = A.isMuted() && ring.dataset.vol === 'master' ? 0 : Math.round(A.volume(ring.dataset.vol) * 100);
      ring.querySelector('b').textContent = level;
      ring.querySelector('circle + circle').style.strokeDashoffset = 100 - level;
      ring.setAttribute('aria-valuenow', level);
      ring.setAttribute('aria-label', ring.querySelector('span').textContent);
    }
  }
  function turn(name, by) {
    if (A.isMuted()) A.setMuted(false);
    A.setVolume(name, A.volume(name) + by);
    A.sfx.tick();
    refresh();
    $('volume').classList.add('on');
    clearTimeout(turn.timer);
    turn.timer = setTimeout(() => $('volume').classList.remove('on'), 1400);
  }
  const mute = () => { A.setMuted(!A.isMuted()); refresh(); };
  const ringOf = el => { const ring = el.closest && el.closest('[data-vol]'); return ring ? ring.dataset.vol : 'master'; };

  for (const ring of rings) {
    let from = null;
    ring.addEventListener('pointerdown', e => { e.preventDefault(); ring.setPointerCapture(e.pointerId); from = { y: e.clientY, moved: false }; });
    ring.addEventListener('pointermove', e => {
      const steps = from ? Math.trunc((from.y - e.clientY) / 8) : 0;
      if (steps) { from.y -= steps * 8; from.moved = true; turn(ring.dataset.vol, steps * 0.05); }
    });
    ring.addEventListener('pointerup', () => { if (from && !from.moved) mute(); from = null; }); // a plain click is the panic button
  }
  window.addEventListener('wheel', e => {
    if (g && e.deltaY && !e.ctrlKey) turn(ringOf(e.target), e.deltaY < 0 ? 0.05 : -0.05);
  }, { passive: true });

  $('gatePlay').addEventListener('click', meetBug);
  document.querySelectorAll('[data-start-game]').forEach(b => b.addEventListener('click', start));
  $('hudSkip').addEventListener('click', () => finish(true));
  $('hudMute').addEventListener('click', mute);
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
    if (!g) return;
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      turn(ringOf(e.target), e.key === 'ArrowUp' ? 0.05 : -0.05);
      return;
    }
    if (e.repeat) return;
    if (e.key === 'Escape') { finish(true); return; }
    if (e.key === 'm' || e.key === 'M') { mute(); return; }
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
