/*!
 * SaudaLabs — the intro: "play game to unlock website"
 *
 * A 30-second rhythm game in three acts. The website is the prize, the scenery
 * and, for about ten seconds, the victim.
 *
 *   Act 1  0–10 s   you click, medieval masons raise the website. No clicks, no website
 *   Act 2  10–20 s  VELA falls from the sky and freezes everything you built
 *   Act 3  20–30 s  robots put it back together, four centuries later
 *
 * Nobody clicked? Then VELA finds an empty lot, there is nothing to freeze, and some
 * sheep take over the job (see "the other ending").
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
  const DUEL_END = 48.5;              // the beat where a rematch ends
  const FIELD = { w: 480, h: 330 };   // circles are placed on this grid and scaled to the real box
  const NEED = [0.9, 0.82, 0.74, 0.66]; // VELA's own accuracy, and so the one to match, after 0, 1, 2 and 3+ defeats.
                                      // She calls it mercy. We call it playtesting.
  const HINT = 0.55;                  // seconds a circle shows where it will appear before it appears
  const LAZY = 3;                     // this many hits or fewer in Act 1, and the sheep get the contract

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
  function writeChart(ease = 0) {
    const kind = 0.92 + ease * 0.11; // every defeat makes her windows a little wider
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
        const at = beat * BEAT;
        notes.push({ t: at, act, x, y, r, n: i + 1, hue, early: Math.min(early, at - curtain), late, open, done: false });
      });
    };
    const run = (from, count, gap) => Array.from({ length: count }, (_, i) => from + i * gap);

    // Every circle sits on a drum. If it is not in the song, it is not in the chart.
    // Act 1: a warm hug, with time to look at the castle growing behind it.
    for (const [from, count, gap] of [[2, 3, 2], [8, 1, 1], [10, 3, 1], [14, 1, 1], [16, 3, 1], [20, 2, 1]]) combo(run(from, count, gap), 1, 40, 104, 1.15, 0.7, 1.15);
    // Act 2: first a slow hello, then quarter notes, then eighths. There used to be sixteenth
    // streams here. They had a 0% survival rate, and the survivors were bots.
    combo([29, 30.5, 32, 33], 2, 37, 100, 1.4, 0.26 * kind, 0.36 * kind);
    combo(run(34, 5, 1), 2, 33, 104, 1.1, 0.22 * kind, 0.3 * kind);
    combo([38.5, 39, 39.5, 40, 41, 41.5], 2, 31, 74, 0.95, 0.18 * kind, 0.24 * kind);
    combo(run(42.5, 5, 0.5), 2, 30, 70, 0.9, 0.17 * kind, 0.22 * kind);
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

    // ---- Act 1: the grand tour, under construction, top to bottom. You are the only worker.
    at(0, () => { announce('act1'); g.queue = [...portfolio, ...about, ...support, footer]; g.lot = g.queue.length; progress(); });
    at(9, () => { if (!g.hits) announce('nudge', 1.6); });
    at(22.8, () => { if (!g.duelOnly && g.act1.hit <= LAZY) nobodyCame(); });
    at(6, () => ['400', '600', '700'].forEach(w => document.fonts && document.fonts.load(w + ' 16px "Chakra Petch"').catch(() => {}))); // Act 3 wants its letters ready

    // ---- Act 2: VELA, bottom to top
    at(23, cutscene);
    at(24, () => { A.sfx.land(); root.classList.add('frozen'); g.streak = 0; });
    at(25, () => { stage.classList.add('duel'); speak(g.ease ? 'vela.easy' : 'vela.hi'); updateDefenseUI(); });
    [3, 2, 1].forEach((n, i) => at(26 + i, () => count(n))); // enough time to find your mouse, your thumb or your courage
    at(37.4, () => { if (!g.heldOnce) speak('vela.fast'); });
    const doomed = [footer, ...backwards(support), ...backwards(about), ...backwards(portfolio)];
    at(24, () => { g.doomed = doomed.filter(el => !el.classList.contains('unbuilt')); g.atRisk = g.doomed.length; }); // she cannot freeze what you never built
    at(45.1, lastStand);
    at(46, () => {
      if (g.won) return;
      g.duelOver = true;
      updateDefenseUI();
      if (g.duelOnly) { speak('vela.again'); return; } // a rematch is a rematch: nobody demolishes your website for it
      announce('void', 0.8);
      speak('vela.oops');
      emptyLot();
    });
    at(47.2, () => { if (!g.won && !g.duelOnly) speak('vela.fix'); });

    // ---- Act 3: the robots, bottom to top (skipped cleanly when player defends at 75%+ or in rematch mode)
    const order = [footer, ...support, ...about, ...backwards(portfolio)];
    if (g.duelOnly) { // no act 3 in a rematch. The robots have the day off.
      at(DUEL_END, () => { if (!g.won) finish(false); });
      return cues.sort((a, b) => a[0] - b[0]);
    }
    at(48, () => {
      if (g.won) return;
      emptyLot();
      FX.crew.call();
      announce('act3');
      speak('vela.truce');
      g.queue = [...order];
    });
    at(68, () => { if (g.won) return; while (g.queue.length) robots(true); show(document.querySelector('.hero-strip')); FX.crew.parade(spot(document.querySelector('.hero-strip'))); });
    at(Music.BEATS, () => { if (!g.defendOutro) finish(false); });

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

  function mason(el, quiet) { show(el); FX.raise(el, { quiet, dur: 400 }); }

  /* Runs `fn` on the next 8th note, so the explosions can dance too. */
  function onBeat(fn) { later(Math.ceil(g.t / (BEAT / 2) + 0.05) * (BEAT / 2) - g.t, fn); }

  /* Where a piece will be when the camera stops moving. */
  function landing(el) {
    const p = spots.get(el);
    const top = clamp(p.y - cam.to, 0, window.innerHeight - 40);
    return { left: p.x, top, width: p.w, height: Math.max(30, Math.min(p.h, window.innerHeight - top)) };
  }
  const screenOf = note => ({ x: mine.left + mine.x(note), y: mine.top + mine.y(note) });

  /* Every hit pays for its share of the site, right now. A miss pays for nothing. */
  function buildSome(note) {
    const paid = Math.round((g.lot * ++g.act1.hit) / g.act1.all) - (g.lot - g.queue.length);
    const from = screenOf(note);
    FX.slab(from.x, from.y);
    g.queue.splice(0, paid).forEach((el, i) => {
      if (i) later(i * 0.07, () => mason(el, true)); else mason(el);
      FX.toss(from.x, from.y, landing(el), 7);
    });
    progress();
  }

  function progress() {
    const pill = $('youAcc');
    pill.hidden = false;
    delete pill.dataset.pace;
    pill.textContent = `🧱 ${Math.round((1 - g.queue.length / g.lot) * 100)}%`;
  }

  /* ==================== the other ending ====================
     Nobody built anything, so there is nothing to freeze and nobody to beat.
     Fortunately, "sauda" has something to do with sheep. */

  function nobodyCame() {
    const started = g.act1.hit > 0;
    const left = [...g.queue];
    g.sheep = { n: 0, helped: false };
    g.notes = [];
    g.quiet = true;
    $('youAcc').hidden = true;
    stage.dataset.story = 'sheep';
    const cues = [];
    const at = (beat, fn) => cues.push([beat * BEAT, fn]);
    at(23, () => { announce(started ? 'half' : 'empty', 2.6); A.sfx.cricket(); tumbleweed(); });
    at(26.5, () => A.sfx.cricket());
    at(28, () => { stage.classList.add('rival'); speak('lazy.where'); });
    at(31, () => { A.sfx.cricket(); tumbleweed(); });
    at(33.5, () => speak('lazy.wait'));
    at(38, () => { g.quiet = false; announce('sheep', 2.6); A.sfx.baa(0.2); later(0.5, () => A.sfx.baa(0.8)); });
    at(40, () => { speak('lazy.sheep'); g.queue = left; });
    left.forEach((el, i) => at(41 + (i * 27) / left.length, () => { if (g.queue.length >= left.length - i) sheepBuild(); }));
    at(56, () => speak('lazy.fun'));
    at(69.5, () => { g.queue.splice(0).forEach(sheepDrop); speak('lazy.done'); });
    at(Music.BEATS, () => finish(false));
    g.script = cues.sort((a, b) => a[0] - b[0]);
    g.cue = 0;
  }

  function extra(char, className) {
    const el = document.createElement('i');
    el.className = className;
    el.textContent = char;
    el.setAttribute('aria-hidden', 'true');
    stage.appendChild(el);
    return el;
  }

  function tumbleweed() {
    if (FX.calm) return;
    const el = extra('🌾', 'extra');
    const y = window.innerHeight * 0.74;
    const w = window.innerWidth;
    el.animate([0, 0.2, 0.4, 0.6, 0.8, 1].map((k, i) => ({ transform: `translate(${-60 + (w + 120) * k}px, ${y - (i % 2) * 50}px) rotate(${k * 1100}deg)`, easing: i % 2 ? 'ease-in' : 'ease-out' })), { duration: 3000 }).onfinish = () => el.remove();
  }

  /* One sheep runs in, does its best, and leaves before the inspection. */
  function sheepRun(x, y) {
    if (FX.calm) return;
    const el = extra('🐑', 'extra');
    const side = x < window.innerWidth / 2 ? -70 : window.innerWidth + 70;
    const face = side < 0 ? 'scaleX(-1)' : '';
    const hop = [0, 0.25, 0.5, 0.75, 1].map((k, i) => ({ transform: `translate(${side + (x - side) * k}px, ${y - (i % 2) * 26}px) ${face}`, offset: k * 0.5 }));
    el.animate([...hop, { transform: `translate(${x}px, ${y - 44}px) ${face} rotate(-14deg)`, offset: 0.6 }, { transform: `translate(${x}px, ${y}px) ${face}`, offset: 0.7 },
      { transform: `translate(${side < 0 ? window.innerWidth + 70 : -70}px, ${y + 30}px) ${face}`, offset: 1 }], { duration: 1500 }).onfinish = () => el.remove();
  }

  function sheepDrop(el) {
    FX.tidy(el);
    el.classList.remove('unbuilt');
    if (el.matches('.topbar')) return; // one straight line, for reference
    const tilt = (g.sheep.n % 2 ? 1 : -1) * (0.8 + Math.random() * 2.2);
    el.dataset.crooked = '1';
    el.style.rotate = `${tilt}deg`;
    if (!FX.calm && el.animate) el.animate([
      { translate: `0 ${-window.innerHeight}px`, rotate: `${tilt * 9}deg`, easing: 'ease-in' },
      { translate: '0 0', rotate: `${tilt * -1.5}deg`, offset: 0.7, easing: 'ease-out' },
      { translate: '0 -16px', offset: 0.85, easing: 'ease-in' },
      { translate: '0 0' }
    ], { duration: 560 });
  }

  function sheepBuild() {
    const el = g.queue.shift();
    if (!el) return;
    show(el);
    const p = spots.get(el);
    sheepRun(p.x + p.w * (0.25 + Math.random() * 0.5), clamp(p.y - cam.to + 8, 120, window.innerHeight - 70));
    sheepDrop(el);
    const n = ++g.sheep.n;
    later(0.39, () => { A.sfx.bonk(); if (n % 3 === 0) A.sfx.baa(); });
  }

  /* Clicking now? Fine. Every click scares one more sheep into working. */
  function spook(px, py) {
    A.sfx.baa();
    if (px !== null) FX.label(px, py - 20, t('hit.baa'), '#ffffff');
    if (g.quiet) return;
    if (!g.sheep.helped) { g.sheep.helped = true; speak('lazy.now'); }
    sheepBuild();
  }

  /* The building inspector. Runs when you close the end panel. */
  function straighten() {
    document.querySelectorAll('[data-crooked]').forEach(el => {
      delete el.dataset.crooked;
      el.style.transition = 'rotate 0.8s cubic-bezier(0.3, 1.6, 0.4, 1)';
      el.style.rotate = '';
      setTimeout(() => { el.style.transition = ''; }, 850);
    });
  }

  /* Act 2, one circle, one ice beam. Hit it and your wall stands exactly where you clicked. */
  function block(note) {
    const p = screenOf(note);
    FX.slab(p.x, p.y, '#7fe9ff', 0.5);
    if (!g.her) return;
    const from = { ...g.her };
    FX.zap(from.x, from.y, p.x, p.y, '#7fe9ff', 0.16);
    later(0.08, () => {
      FX.zap(p.x, p.y, from.x, from.y, '#ffcf56', 0.2);
      FX.burst(p.x, p.y, FX.colors.ICE, 12);
      recoilVela();
    });
  }

  /* Miss it and the beam goes through, taking its share of the site on the next 8th note. */
  function letThrough() {
    const lost = Math.round((g.atRisk * ++g.act2.miss) / g.act2Total) - (g.atRisk - g.doomed.length);
    const list = g.doomed.splice(0, lost);
    if (list.length) onBeat(() => list.forEach((el, i) => (i ? later((i * BEAT) / 4, () => doom(el)) : doom(el))));
  }

  /* Act 3: every circle orders its share of the site. A hit pays in bricks, a miss lets the robots do it alone. */
  function orderRobots(note, good) {
    const share = Math.ceil(g.queue.length / Math.max(1, g.notes.filter(n => !n.done).length + 1));
    const from = screenOf(note);
    if (good) FX.slab(from.x, from.y, '#8af1ff');
    for (let i = 0; i < share; i++) later((i * BEAT) / 4, () => {
      const el = g.queue[0];
      if (!el) return;
      robots(i > 0);
      if (!good) return;
      const r = landing(el);
      FX.toss(from.x, from.y, r, 5);
      if (!i) FX.zap(from.x, from.y, r.left + r.width / 2, r.top + 10, '#8af1ff', 0.22);
    });
  }

  function robots(quiet) {
    const el = g.queue.shift();
    if (!el) return null;
    g.built++;
    show(el);
    FX.assemble(el, { quiet, dur: 620 });
    return spot(el);
  }

  const act2Acc = () => (g && g.act2.all > 0 ? g.act2.hit / g.act2.all : 1);
  const act2MaxAcc = () => (g && g.act2Total > 0 ? (g.act2.hit + Math.max(0, g.act2Total - g.act2.all)) / g.act2Total : 1);
  const isHoldingPace = () => Boolean(g && g.act2.all >= 2 && act2Acc() >= g.need);

  function updateDefenseUI() {
    const pill = $('youAcc');
    if (!g || g.duelOver || !stage.classList.contains('duel')) { // Act 3 is a truce: no shield to show
      pill.hidden = true;
      stage.classList.remove('defending');
      root.classList.remove('resisting');
      return;
    }
    const pct = Math.round(act2Acc() * 100);
    const holding = isHoldingPace();
    const canWin = act2MaxAcc() >= g.need;
    pill.hidden = false;
    pill.textContent = `🛡️ ${pct}%`;
    pill.dataset.pace = holding ? 'hold' : canWin ? 'close' : 'lost';
    stage.classList.toggle('defending', holding);
    root.classList.toggle('resisting', holding);
  }

  function recoilVela() {
    her.classList.remove('recoil');
    void her.offsetWidth;
    her.classList.add('recoil');
  }

  function doom(el) {
    show(el);
    const me = g;
    if (g.her) { const r = spot(el); FX.zap(g.her.x, g.her.y, r.left + r.width / 2, r.top + r.height / 2, '#7fe9ff', 0.22); }
    FX.freeze(el).then(() => { if (g === me) { g.frozenEls.add(el); hide(el); } });
  }

  function lastStand() {
    const finalAcc = g.act2Total > 0 ? g.act2.hit / g.act2Total : 0;
    g.won = finalAcc >= g.need;
    if (g.won) {
      // Cancel VELA's freeze & rebuild — old-school castle survives!
      g.defendOutro = true;
      root.classList.remove('frozen', 'resisting');
      stage.classList.remove('defending');
      const restored = [...g.frozenEls];
      g.frozenEls.clear();
      restored.forEach((el, i) => {
        el.classList.remove('unbuilt');
        FX.tidy(el);
        if (i < 6) {
          const r = spot(el);
          FX.burst(r.left + r.width / 2, r.top + r.height / 2, FX.colors.FIRE, 12);
        }
      });
      const hero = document.querySelector('.hero-strip');
      if (hero) {
        show(hero);
        FX.burst(window.innerWidth / 2, window.innerHeight * 0.42, FX.colors.FIRE, 34);
      }
      A.sfx.unlock();
      announce('defend', 2.4, { n: Math.round(g.need * 100) });
      speak('vela.yield');
      later(2.8, () => finish(false));
      return;
    }
    if (g.duelOnly) return; // she takes the round, not the house
    const me = g;
    const middle = window.innerHeight / 2;
    const far = r => Math.abs(r.top + r.height / 2 - middle);
    const left = allPieces().filter(el => !el.classList.contains('unbuilt')).map(el => ({ el, r: spot(el) })).sort((a, b) => far(a.r) - far(b.r));
    onBeat(() => left.forEach(({ el, r }, i) => { // the front row shatters with the drums, the back row quietly leaves
      if (i < 5 && r.bottom > 0 && r.top < window.innerHeight) later((i * BEAT) / 4, () => FX.freeze(el).then(() => { if (g === me) hide(el); }));
      else hide(el);
    }));
  }

  /* Nothing is standing, so nobody sees us move the scenery four centuries ahead. */
  function emptyLot() {
    if (root.dataset.look === 'scifi') return;
    root.classList.remove('frozen');
    allPieces().forEach(hide);
    Site.setLook('scifi', 'dark', { save: false });
    survey();
  }

  function announce(key, seconds = 1.6, vars) {
    const big = $('bigText');
    big.querySelector('strong').textContent = t(key + '.title');
    big.querySelector('span').textContent = t(key + '.text', vars);
    big.style.setProperty('--stay', seconds + 's');
    big.classList.remove('show');
    void big.offsetWidth; // restarts the CSS animation; the oldest trick in the spellbook
    big.classList.add('show');
  }

  /* 3, 2, 1. Big, in the middle of your own field, where you are already looking. */
  function count(n) {
    let el = $('count');
    if (!el) {
      el = document.createElement('b');
      el.id = 'count';
      el.setAttribute('aria-hidden', 'true');
      you.appendChild(el);
    }
    el.textContent = n;
    el.classList.remove('show');
    void el.offsetWidth;
    el.classList.add('show');
    A.sfx.tick();
  }

  const FACE = {
    'vela.fast': 'smug',
    'vela.oops': 'laugh',
    'vela.wow': 'wow',
    'vela.hold': 'wow',
    'vela.bounce': 'wow',
    'vela.sweat': 'wow',
    'vela.gotcha': 'smug',
    'vela.yield': 'laugh',
    'vela.again': 'smug',
    'vela.easy': 'smug',
    'vela.mine': 'wow',
    'vela.miss': 'wow',
    'lazy.where': 'wow',
    'lazy.wait': 'calm',
    'lazy.fun': 'laugh',
    'lazy.now': 'smug',
    'lazy.done': 'laugh'
  };
  const sprite = $('velaSprite');

  function speak(key) {
    const bubble = $('velaSays');
    bubble.textContent = t(key);
    bubble.classList.add('show');
    sprite.dataset.face = FACE[key] || 'smile';
    clearTimeout(speak.timer);
    speak.timer = setTimeout(() => {
      bubble.classList.remove('show');
      sprite.dataset.face = g && g.won ? 'smile' : (g && isHoldingPace() ? 'wow' : 'calm'); // you are good. She noticed.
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
        if (due > n.early) { // not yet, but here. A dashed ring marks the spot, so your hand can travel first.
          const k = 1 - (due - n.early) / HINT;
          ctx.globalAlpha = k * 0.75;
          ctx.beginPath();
          ctx.arc(x, y, r * (0.5 + k * 0.5), 0, TAU);
          ctx.setLineDash([7, 6]);
          ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(8, 10, 24, 0.5)'; ctx.stroke();
          ctx.lineWidth = 2.5; ctx.strokeStyle = '#ffffff'; ctx.stroke();
          ctx.setLineDash([]);
          continue;
        }
        const img = disc(n);
        const size = img.width / k;
        ctx.globalAlpha = clamp((n.early - due) / 0.15, 0, 1) * (hers ? 0.92 : 1);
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
    window.SaudaToys.clean(); // you cannot build with bricks that somebody burned
    straighten();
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
    stage.classList.remove('defending', 'duel', 'rival', 'live', 'rematch');
    delete stage.dataset.story;
    stage.querySelectorAll('.extra').forEach(el => el.remove());
    root.classList.remove('playing', 'frozen', 'resisting');
    $('youAcc').hidden = true;
    her.classList.remove('recoil');
    FX.fence(null);
    FX.locate(null);
    was = null;
  }

  function start({ mode = 'full' } = {}) {
    if (g) return;
    const isDuel = mode === 'duel';
    A.wake();
    preview(false);
    dress();
    window.SaudaToys.clean(); // the stage may have been dressed a while ago
    const ease = Math.min(NEED.length - 1, +Site.store.get('defeats') || 0);
    const chart = writeChart(ease);
    const act2Notes = chart.filter(n => n.act === 2);
    const goal = Math.ceil(act2Notes.length * NEED[ease]);
    // VELA plays the very same circles, and misses exactly as many as you are allowed to.
    [12, 17, 8, 15, 5, 10, 18, 2].slice(0, act2Notes.length - goal).forEach(i => { act2Notes[i].hersMiss = true; });
    g = {
      t: isDuel ? 22.8 * BEAT : 0,
      now: performance.now(),
      step: isDuel ? Math.floor(22.8 * 4) : 0,
      cue: 0,
      duelOnly: isDuel,
      ease,
      notes: isDuel ? chart.filter(n => n.act === 2) : chart,
      queue: [],
      lot: 1,
      act1: { hit: 0, all: chart.filter(n => n.act === 1).length },
      herAct: { hit: 0, all: 0 },
      sheep: null,    // the other ending
      quiet: false,   // true: the band stops playing and looks at you
      built: 0,
      combo: 0,
      best: 0,
      hits: 0,
      streak: 0,
      act2: { hit: 0, all: 0, miss: 0 },
      doomed: [],     // what VELA is aiming at, bottom to top
      atRisk: 0,
      act2Total: act2Notes.length,
      need: NEED[ease],
      goal,
      won: false,
      defendOutro: false,
      bounced: false,
      heldOnce: false,
      sweatOnce: false,
      droppedOnce: false,
      frozenEls: new Set(),
      mouse: null,
      her: null,
      herNext: 0,
      herWait: 0,
      hand: 0,
      shown: '',
      before: was
    };
    $('velaHp').style.transform = '';
    $('velaAcc').textContent = '100%';
    $('youAcc').hidden = true;
    stage.classList.add('live');
    stage.classList.toggle('rematch', isDuel);
    $('hudWhat').textContent = t(isDuel ? 'game.duelEnds' : 'game.unlocks');
    $('cutIn').classList.remove('show');
    gate.classList.remove('bugged', 'freed');
    $('bugBox').hidden = true;
    $('endPanel').hidden = true;
    if (isDuel) {
      // Direct rematch: keep the old-school medieval site standing behind VELA!
      allPieces().forEach(el => { FX.tidy(el); el.classList.remove('unbuilt', 'dismissed'); });
    } else {
      allPieces().forEach(hide); // full intro: build it from scratch!
    }
    root.classList.remove('gated');
    world.inert = true;
    FX.locate(spot);
    you.focus({ preventScroll: true });
    g.script = writeScript();
    if (isDuel) {
      while (g.cue < g.script.length && g.script[g.cue][0] < 22.9 * BEAT) g.cue++;
    }
    g.stop = FX.join({ move: frame });
  }

  function finish(skipped) {
    if (!g) return;
    const { hits, best, won, before, stop, act2, act2Total, duelOnly, need, sheep } = g;
    const accPct = act2Total > 0 ? Math.round((act2.hit / act2Total) * 100) : 0;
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
    window.SaudaEggs.find(sheep ? 'sheep' : won ? 'win' : 'lose');

    // Beat her and she stops going easy on you. Lose and the next round is a bit kinder.
    if (!sheep) Site.store.set('defeats', String(won ? 0 : (+Site.store.get('defeats') || 0) + 1));
    if (won) {
      Site.store.set('crown', '1');
      root.dataset.crown = '1';
    }
    if (duelOnly) Site.setLook(before.look, before.mode); // your house, your curtains
    else if (won || sheep) Site.setLook('medieval', 'light');
    else Site.setLook('scifi', 'dark');

    const needPct = Math.round(need * 100);
    const lost = duelOnly && !won;
    $('endTitle').textContent = t(duelOnly ? (won ? 'duel.win' : 'duel.lose') : won ? 'end.win' : 'end.title');
    const record = +Site.store.get('best') || 0;
    if (!duelOnly && hits > record) Site.store.set('best', String(hits));
    $('endStats').textContent = duelOnly
      ? t(won ? 'duel.statsWin' : 'duel.statsLose', { acc: accPct, need: needPct, combo: best })
      : t('end.stats', { hits, combo: best }) + (act2.all > 0 ? t('end.acc', { acc: accPct }) : '')
        + (record ? t(hits > record ? 'end.newRecord' : 'end.record', { n: record }) : '') + (won ? '. ' + t('end.defend', { acc: accPct }) : '');
    if (sheep) {
      $('endTitle').textContent = t('sheep.end');
      $('endStats').textContent = t(hits ? 'sheep.some' : 'sheep.none', { n: hits });
    }
    $('endPanel').classList.toggle('duel', duelOnly);
    $('endPanel').classList.toggle('lost', !won);
    $('endGo').textContent = t(duelOnly ? 'duel.go' : 'end.goNow');
    $('endShare').textContent = t('end.share');
    $('endShare').dataset.brag = t(sheep ? 'sheep.brag' : won ? 'end.bragWin' : 'end.brag', { hits, combo: best, acc: accPct });
    $('endPanel').hidden = false;
    (lost ? $('endAgain') : $('endGo')).focus({ preventScroll: true });
  }

  function judge(note, good, when) {
    note.done = true;
    if (note.act === 2) {
      g.act2.all++;
      if (good) g.act2.hit++;
    }
    if (!good) {
      g.combo = 0;
      g.streak = 0;
      mine.say(note, t('hit.miss'), '#ff8a75');
      if (note.act === 3) orderRobots(note, false);
      if (note.act === 2) {
        letThrough();
        updateDefenseUI();
        if (g.heldOnce && !g.droppedOnce && act2Acc() < g.need) {
          g.droppedOnce = true;
          speak('vela.gotcha');
        }
      }
      return;
    }
    const perfect = Math.abs(note.t - when) < 0.13;
    g.hits++;
    g.combo++;
    g.streak++;
    g.best = Math.max(g.best, g.combo);
    A.sfx.hit(g.combo);
    if (note.act === 2) {
      $('velaHp').style.transform = `scaleX(${Math.max(0, 1 - g.act2.hit / g.goal)})`;
      updateDefenseUI();
      if (isHoldingPace()) {
        if (!g.heldOnce && g.act2.all >= 5) {
          g.heldOnce = true;
          speak('vela.hold');
        } else if (!g.sweatOnce && g.act2.all >= 20) {
          g.sweatOnce = true;
          speak('vela.sweat');
        }
      }
    }
    mine.burst(note, note.act === 1 ? FX.colors.FIRE : note.act === 2 ? FX.colors.ICE : FX.colors.VOLT, 14);
    mine.say(note, t(perfect ? 'hit.perfect' : 'hit.good'), perfect ? '#ffe066' : '#ffffff');
    if (note.act === 1) buildSome(note);
    if (note.act === 2) block(note);
    if (note.act === 3) orderRobots(note, true);
  }

  /* Acts 1 and 3 forgive almost anything: close enough is close enough.
     Act 2 checks your papers. */
  function tap(px, py, stamped) {
    if (!g) return;
    if (g.sheep) { spook(px, py); return; }
    // The click happened somewhere between two frames. Judging the real moment is only fair.
    const now = g.t + clamp((stamped - g.now) / 1000, -0.1, 0.1);
    const aimed = px !== null; // false: keyboard only, so there is no aim to check
    const far = n => Math.hypot(px - mine.left - mine.x(n), py - mine.top - mine.y(n));
    const near = g.notes.filter(n => {
      if (n.done || n.t - now > n.open || now - n.t > n.late) return false;
      if (n.act !== 2) return !aimed || far(n) <= n.r * mine.s * 2.6;
      return aimed ? far(n) <= n.r * mine.s * 1.55 : Math.abs(n.t - now) < 0.045; // no aim? then show me some rhythm
    });
    if (near.length) {
      const closest = (a, b) => (far(b) < far(a) ? b : a);
      judge(aimed && near[0].act !== 2 ? near.reduce(closest) : near[0], true, now);
      return;
    }
    const next = g.notes.find(n => !n.done && n.t - now < n.early);
    if (!next || next.act !== 2) return;
    if (next.t - now < 0.6) judge(next, false, now); // mashing every key is also an answer, just a wrong one
    else mine.say(next, t('hit.early'), '#cfe8ff');  // way too early is not a crime, it is enthusiasm
  }

  /* VELA plays the same circles at the same time, and she misses too. Beat her score and
     you win, so her percentage is the one to watch. */
  function playHers(dt) {
    const notes = g.notes;
    while (g.herNext < notes.length && (notes[g.herNext].act < 2 || notes[g.herNext].t <= g.t)) {
      const n = notes[g.herNext++];
      if (n.act < 2) continue;
      g.herAct.all++;
      if (n.hersMiss) {
        hers.say(n, t('hit.miss'), '#ff8a75');
        if (!g.herSlip) { g.herSlip = true; speak('vela.miss'); }
      } else {
        g.herAct.hit++;
        hers.burst(n, FX.colors.ICE, 12);
        hers.say(n, t('hit.good'), '#cfe8ff');
      }
      $('velaAcc').textContent = `${Math.round((g.herAct.hit / g.herAct.all) * 100)}%`;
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
      if (audio && wait > -0.05 && !g.quiet) Music.play(g.sheep ? g.step % 64 : g.step, audio.currentTime + Math.max(0, wait));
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
      else if (due < n.early + HINT) visible.push(n);
    }
    const dt = Math.min(0.05, seconds);
    mine.draw(dt, visible);
    if (stage.classList.contains('duel') && (g.herWait += seconds) > 0.013) { // 75 fps is plenty for a cursor nobody controls
      playHers(Math.min(0.05, g.herWait));
      g.herWait = 0;
    }

    const targetEnd = g.duelOnly ? DUEL_END * BEAT : END;
    const left = Math.max(0, Math.ceil(targetEnd - g.t));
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

  /* The shy button: two tiny playful side-steps and then it cheerfully accepts
     its fate. Never leaps across the room, and keyboard users are never teased. */
  function makeShy(btn) {
    const MAX_DODGES = 2;
    let x = 0;
    let y = 0;
    let lastJump = 0;
    let dodges = 0;
    let gaveUp = false;

    const tired = () => gaveUp;
    function giveUp() {
      gaveUp = true;
      btn.classList.add('tired');
      btn.textContent = t('gate.tired');
    }
    function jump(px, py) {
      if (dodges >= MAX_DODGES) { giveUp(); return; }
      const r = btn.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      const away = Math.atan2(cy - py, cx - px) + (Math.random() - 0.5) * 0.7;
      // Short playful nudge (~78px sideways, ~42px up/down) so it's cheeky, never annoying.
      const goX = clamp(cx + Math.cos(away) * 78, r.width / 2 + 16, window.innerWidth - r.width / 2 - 16);
      const goY = clamp(cy + Math.sin(away) * 42, r.height / 2 + 16, window.innerHeight - r.height / 2 - 16);
      x += goX - cx;
      y += goY - cy;
      btn.style.transform = `translate(${x.toFixed(0)}px, ${y.toFixed(0)}px)`;
      A.context() && A.sfx.dodge();
      dodges++;
      if (dodges >= MAX_DODGES) setTimeout(giveUp, 450);
    }

    btn.resetShy = () => {
      x = 0; y = 0; dodges = 0; gaveUp = false; lastJump = 0;
      btn.style.transform = '';
      btn.classList.remove('tired');
      btn.innerHTML = t('gate.skip') === 'gate.skip' ? (window.SaudaI18n.lang === 'pt' ? 'Não gosto de jogos, ir direto pro site' : "I don't like games, go straight to website") : t('gate.skip');
    };

    window.addEventListener('pointermove', e => {
      if (tired() || e.pointerType !== 'mouse' || !root.classList.contains('gated') || FX.calm) return;
      const r = btn.getBoundingClientRect();
      const d = Math.hypot(e.clientX - clamp(e.clientX, r.left, r.right), e.clientY - clamp(e.clientY, r.top, r.bottom));
      const now = performance.now();
      if (d < 44 && now - lastJump > 420) { lastJump = now; jump(e.clientX, e.clientY); }
    });
    btn.addEventListener('pointerdown', e => {
      if (tired() || e.pointerType === 'mouse' || FX.calm) return;
      if (dodges < MAX_DODGES) { e.preventDefault(); btn.dataset.dodged = '1'; jump(e.clientX, e.clientY); } else giveUp();
    });
    btn.addEventListener('click', e => {
      if (btn.dataset.dodged && e.detail) { delete btn.dataset.dodged; return; }
      lame();
    });
  }

  function lame() {
    if (gate.classList.contains('lame')) return;
    preview(false);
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
    listenToShakes(); // iPhones only answer this question during a tap, so it goes first
    A.wake();
    A.sfx.pop();
    if (!preview.refused) preview(true); // same instruments and the same volume as the game, while there is still time to do something about it
    gate.classList.add('bugged');
    popUp('av', 'pop.bug');
    $('bugBox').hidden = false;
    $('bugSays').textContent = t($('bugSays').dataset.key = 'bug.say0');
    $('gateBug').focus({ preventScroll: true });
  }

  /* On a phone you do not shake the virus, you shake the phone. */
  const canShake = 'DeviceMotionEvent' in window && window.matchMedia('(pointer: coarse)').matches;
  let shaken = null; // set by makeBug: what to do with a shake of this strength
  let listening = false;

  function bugHelp() {
    if (!listening) return;
    $('bugHow').textContent = t('bug.howPhone');
    $('bugWhy').textContent = t('bug.whyPhone');
  }

  function listenToShakes() {
    if (!canShake || listenToShakes.on) return;
    listenToShakes.on = true;
    let last = null;
    const feel = e => {
      const a = e.accelerationIncludingGravity || e.acceleration;
      if (!a || a.x === null) return; // a phone without the sensor, or a laptop in disguise
      if (!listening) { listening = true; bugHelp(); }
      if (last && shaken && !$('bugBox').hidden && root.classList.contains('gated')) {
        const jolt = Math.hypot(a.x - last.x, a.y - last.y, a.z - last.z);
        if (jolt > 3) shaken(jolt, a.x - last.x, a.y - last.y); // below 3 m/s² you are just walking
      }
      last = { x: a.x, y: a.y, z: a.z };
    };
    window.addEventListener('devicemotion', feel); // stays silent until the phone says yes
    const ask = window.DeviceMotionEvent.requestPermission;
    if (typeof ask === 'function') ask.call(window.DeviceMotionEvent).catch(() => { /* fine. Fingers still work. */ });
  }

  function makeBug(bug) {
    const meter = gate.querySelector('.bug-meter i');
    const pupils = bug.querySelector('.bug-pupils');
    const enough = FX.small ? 520 : 820; // friendly to small wrist shakes AND big swings!
    let hand = null;   // where the hand is, while it is holding him
    let grab = null;   // where it grabbed him
    let way = [0, 0];  // the direction of the last movement
    let turned = 0;    // when that direction last flipped
    let dizzy = 0;     // 0 = smug, 1 = free website
    let mood = 0;
    let hug = 0;

    const say = key => { $('bugSays').textContent = t($('bugSays').dataset.key = key); };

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

    let rest = 0;
    let rattled = 0;
    shaken = (jolt, dx, dy) => {
      if (dizzy >= 1) return;
      const now = performance.now();
      if (now - rattled > 90) {
        rattled = now;
        A.sfx.rattle(dizzy);
        if (navigator.vibrate) navigator.vibrate(12);
      }
      bug.classList.add('held');
      bug.style.transform = `translate(${clamp(-dx * 3, -70, 70)}px, ${clamp(dy * 3, -70, 70)}px) rotate(${clamp(dx, -24, 24)}deg)`;
      clearTimeout(rest);
      rest = setTimeout(() => { if (!hand) letGo(); }, 180);
      shake(Math.min(40, jolt) / 900);
    };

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
      const mag = Math.hypot(dx, dy);
      if (mag < 1) return; // catch compact micro-shakes too!
      const reversed = dx * way[0] + dy * way[1] < 0;
      if (reversed) {
        if (e.timeStamp - turned > 55) {
          A.sfx.rattle(dizzy);
          // Reversal bonus: small rapid back-and-forth wrist wiggles fill the meter reliably.
          shake(0.055);
        }
        turned = e.timeStamp;
      }
      way = [dx, dy];
      hand = [e.clientX, e.clientY];
      const wide = window.innerWidth * 0.4;
      const high = window.innerHeight * 0.3;
      bug.style.transform = `translate(${clamp(hand[0] - grab[0], -wide, wide)}px, ${clamp(hand[1] - grab[1], -high, high)}px) rotate(${clamp(dx, -24, 24)}deg)`;
      pupils.style.transform = `translate(${clamp(-dx / 3, -6, 6)}px, ${clamp(-dy / 3, -8, 8)}px)`;
      // Extended reversal window + cumulative micro-shake energy so both tiny & wide shakes feel snappy.
      shake((turned && e.timeStamp - turned < 650 ? Math.min(120, mag) : Math.min(20, mag * 0.35)) / enough);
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
      shake(0.12);
    });
  }

  let gateReady = false;
  /* Three windows from 2004. Each one gives up after a few clicks. */
  const POPS = { av: ['pop.0', 'pop.1', 'pop.2'], ram: ['ram.0', 'ram.1', 'ram.2'], prize: ['prize.0', 'prize.1'] };
  const pops = {};
  const popText = box => {
    box.querySelector('b span').textContent = t(box.dataset.pop + '.name');
    box.querySelector('p').textContent = t(box.dataset.says);
  };
  function popUp(name, key = POPS[name][0]) {
    let box = pops[name];
    if (!box) {
      box = pops[name] = document.createElement('div');
      box.className = `gate-pop pop-${name}`;
      box.dataset.pop = name;
      box.innerHTML = '<b><span></span><button type="button" class="pop-x" aria-label="OK">✕</button></b><p></p><button type="button">OK</button>';
      box.addEventListener('click', e => {
        if (!e.target.closest('button')) return;
        const next = e.target.closest('.pop-x') ? null : POPS[name][POPS[name].indexOf(box.dataset.says) + 1];
        if (next && POPS[name].includes(box.dataset.says)) popUp(name, next); else box.classList.add('bye');
      });
      $('gatePops').appendChild(box);
    }
    box.dataset.says = key;
    box.classList.remove('bye');
    popText(box);
  }

  function openGate() {
    world.inert = true;
    if (!gateReady) {
      gateReady = true;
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
      Object.keys(POPS).forEach(name => popUp(name));
      makeShy($('gateSkip'));
      const sky = stage.querySelector('.snow');
      for (let i = 0; i < (FX.small ? 7 : 14); i++) { // unpaid extras for Act 2
        const flake = document.createElement('i');
        flake.style.cssText = `--x: ${(i * 37) % 100}%; --d: ${2.6 + (i % 5) * 0.5}s; --w: ${-i * 0.7}s`;
        sky.appendChild(flake);
      }
    }
    // Dress the stage behind the curtain, after the gate itself is on screen.
    if (document.readyState === 'complete') {
      openGate.timer = setTimeout(() => { if (!g && root.classList.contains('gated')) dress(); }, 350);
    } else {
      window.addEventListener('load', () => { openGate.timer = setTimeout(() => { if (!g && root.classList.contains('gated')) dress(); }, 350); }, { once: true });
    }
  }

  function replayIntro() {
    closeBossMenu();
    if (g) finish(true);
    $('endPanel').hidden = true;
    gate.classList.remove('bugged', 'freed', 'lame');
    $('bugBox').hidden = true;
    const skipBtn = $('gateSkip');
    if (skipBtn && skipBtn.resetShy) skipBtn.resetShy();
    root.classList.add('gated');
    world.inert = true;
    window.scrollTo({ top: 0, behavior: 'instant' });
    openGate();
    syncAudioUI();
  }

  /* ==================== wiring ==================== */

  const sliders = [...document.querySelectorAll('[data-volume]')];
  const muters = [$('hudMute'), ...document.querySelectorAll('[data-mute]')];
  function syncAudioUI() {
    const level = A.isMuted() ? 0 : Math.round(A.volume('master') * 100);
    sliders.forEach(s => { s.value = level; s.style.setProperty('--level', level + '%'); });
    $('gateLevel').textContent = level + '%';
    $('gateListen').textContent = t(preview.timer ? 'audio.stop' : 'audio.test');
    muters.forEach(b => {
      b.textContent = A.isMuted() ? '🔇' : level < 35 ? '🔉' : '🔊';
      b.title = t(A.isMuted() ? 'sound.on' : 'sound.off');
      b.setAttribute('aria-label', b.title);
    });
    drawRings();
  }

  /* The waiting room music: "is this too loud?" gets an answer before the game. It keeps
     playing from the button to the virus without starting over. */
  function preview(on) {
    if (on && preview.timer) return; // already playing. Starting over is how you hear the same bar three times.
    clearInterval(preview.timer);
    preview.timer = 0;
    const audio = on && !A.isMuted() && A.wake();
    if (audio) {
      let step = 0;
      let when = 0;
      preview.timer = setInterval(() => {
        if (document.hidden || !root.classList.contains('gated')) { preview(false); return; }
        if (when < audio.currentTime) when = audio.currentTime + 0.05;
        while (when < audio.currentTime + 0.22) { Music.lobby(step++, when); when += STEP; }
      }, 60);
    }
    syncAudioUI();
  }

  sliders.forEach(s => s.addEventListener('input', () => {
    const level = s.value / 100;
    if (level < 0.01) { A.setMuted(true); preview(false); return; }
    if (A.isMuted()) A.setMuted(false);
    A.setVolume('master', level);
    if (root.classList.contains('gated')) { if (!preview.timer) preview(true); } else A.sfx.tick();
  }));
  $('gateListen').addEventListener('click', () => {
    const on = !preview.timer;
    if (on && A.isMuted()) A.setMuted(false);
    preview.refused = !on;
    preview(on);
  });

  function restart() {
    if (!g) return;
    const mode = g.duelOnly ? 'duel' : 'full';
    finish(true);
    start({ mode });
  }

  function refresh() {
    $('hudSkip').textContent = t('game.skip');
    $('hudWhat').textContent = t(g && g.duelOnly ? 'game.duelEnds' : 'game.unlocks');
    bugHelp();
    const restartBtn = $('hudRestart');
    if (restartBtn) {
      restartBtn.title = t('game.restart');
      restartBtn.setAttribute('aria-label', t('game.restart'));
    }
    you.setAttribute('aria-label', t('game.area'));
    syncAudioUI();
  }

  // Header split popover (Rematch VELA / Replay full intro)
  const bossMoreBtn = $('bossMoreBtn');
  const bossMenu = $('bossMenu');
  function closeBossMenu() {
    if (!bossMenu || !bossMoreBtn) return;
    bossMenu.hidden = true;
    bossMoreBtn.setAttribute('aria-expanded', 'false');
  }
  if (bossMoreBtn && bossMenu) {
    bossMoreBtn.addEventListener('click', e => {
      e.stopPropagation();
      const open = bossMenu.hidden;
      bossMenu.hidden = !open;
      bossMoreBtn.setAttribute('aria-expanded', String(open));
    });
    document.addEventListener('click', e => {
      if (!bossMenu.hidden && !e.target.closest('.boss-split')) closeBossMenu();
    });
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && !bossMenu.hidden) closeBossMenu();
    });
  }

  /* Volume, the osu! way: three rings. They are circles, so you turn them: click anywhere on
     the rim, or drag around it, and the pink line follows your finger. The wheel turns the
     one under the mouse, or the big one when there is none. Arrow keys also work. */
  const rings = [...document.querySelectorAll('[data-vol]')];
  function drawRings() {
    for (const ring of rings) {
      const level = A.isMuted() && ring.dataset.vol === 'master' ? 0 : Math.round(A.volume(ring.dataset.vol) * 100);
      ring.querySelector('b').textContent = level;
      ring.querySelector('circle + circle').style.strokeDashoffset = 100 - level;
      ring.style.setProperty('--turn', `${level * 3.6}deg`); // where the handle sits
      ring.setAttribute('aria-valuenow', level);
      ring.setAttribute('aria-label', ring.querySelector('span').textContent);
    }
  }
  const turn = (name, by) => setRing(name, A.volume(name) + by);
  function setRing(name, value) {
    if (A.isMuted()) A.setMuted(false);
    const was = Math.round(A.volume(name) * 20);
    A.setVolume(name, Math.max(0, Math.min(1, value)));
    if (Math.round(A.volume(name) * 20) !== was) A.sfx.tick(); // one click every 5%, like a good amplifier
    refresh();
    $('volume').classList.add('on');
    clearTimeout(turn.timer);
    turn.timer = setTimeout(() => $('volume').classList.remove('on'), 1400);
  }
  const mute = () => { A.setMuted(!A.isMuted()); refresh(); };
  const ringOf = el => { const ring = el.closest && el.closest('[data-vol]'); return ring ? ring.dataset.vol : 'master'; };

  for (const ring of rings) {
    const name = ring.dataset.vol;
    let held = null;
    /* Where is the finger? `at` goes from 0 to 1, clockwise from the top. `far` is 1 on the rim. */
    const spot = e => {
      const r = ring.querySelector('svg').getBoundingClientRect();
      const dx = e.clientX - r.left - r.width / 2;
      const dy = e.clientY - r.top - r.height / 2;
      return { at: (Math.atan2(dx, -dy) / (Math.PI * 2) + 1) % 1, far: Math.hypot(dx, dy) / (r.width * 0.425) };
    };
    ring.addEventListener('pointerdown', e => {
      e.preventDefault();
      ring.setPointerCapture(e.pointerId);
      ring.classList.add('held');
      const p = spot(e);
      const rim = p.far > 0.62;
      // `value` keeps counting past 0 and 100, so going over the top never jumps from loud to silent.
      held = { at: p.at, value: rim ? p.at : A.volume(name), moved: rim };
      if (rim) setRing(name, p.at);
    });
    ring.addEventListener('pointermove', e => {
      if (!held) return;
      const p = spot(e);
      if (p.far < 0.3) return; // too close to the middle, where every direction is a rumour
      const by = ((p.at - held.at + 1.5) % 1) - 0.5;
      held.at = p.at;
      held.value += by;
      if (Math.abs(by) > 0.004) held.moved = true;
      if (held.moved) setRing(name, held.value);
    });
    for (const type of ['pointerup', 'pointercancel']) ring.addEventListener(type, () => {
      if (held && !held.moved && type === 'pointerup') mute(); // a click on the number is the panic button
      held = null;
      ring.classList.remove('held');
    });
  }
  window.addEventListener('wheel', e => {
    if (g && e.deltaY && !e.ctrlKey) turn(ringOf(e.target), e.deltaY < 0 ? 0.05 : -0.05);
  }, { passive: true });

  $('gatePlay').addEventListener('click', meetBug);
  document.querySelectorAll('[data-start-game]').forEach(b => b.addEventListener('click', () => { closeBossMenu(); start({ mode: 'full' }); }));
  document.querySelectorAll('[data-rematch-vela]').forEach(b => b.addEventListener('click', () => { closeBossMenu(); start({ mode: 'duel' }); }));
  document.querySelectorAll('[data-replay-intro]').forEach(b => b.addEventListener('click', replayIntro));
  $('hudSkip').addEventListener('click', () => finish(true));
  $('hudRestart').addEventListener('click', restart);
  muters.forEach(b => b.addEventListener('click', () => { mute(); if (A.isMuted()) preview(false); }));
  $('endShare').addEventListener('click', async e => {
    const { brag } = e.currentTarget.dataset;
    try {
      await navigator.clipboard.writeText(brag);
      $('endShare').textContent = t('end.copied');
    } catch (_) { window.prompt(t('end.share'), brag); } // no clipboard here? Old school it is: Ctrl+C
  });
  const closeEnd = () => { $('endPanel').hidden = true; straighten(); };
  $('endGo').addEventListener('click', closeEnd);
  $('endClose').addEventListener('click', closeEnd);
  $('endPanel').addEventListener('keydown', e => { if (e.key === 'Escape') closeEnd(); });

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
  document.addEventListener('sauda:lang', () => {
    refresh();
    Object.values(pops).forEach(popText);
    if ($('bugSays').dataset.key) $('bugSays').textContent = t($('bugSays').dataset.key);
  });
  window.addEventListener('resize', () => { if (was) fit(); });
  if (document.fonts) document.fonts.addEventListener('loadingdone', () => { if (was) survey(); }); // new letters, new walls

  A.onChange(syncAudioUI);
  refresh();
  if (root.classList.contains('gated')) openGate();

  /* state().notes is all a bot needs to play this perfectly. VELA found out years ago. */
  window.SaudaIntro = {
    start,
    rematch: () => start({ mode: 'duel' }),
    restart,
    replayIntro,
    skip: () => finish(true),
    state: () => g && { t: g.t, hits: g.hits, combo: g.combo, won: g.won, sheep: Boolean(g.sheep), act1: { ...g.act1 }, her: { ...g.herAct }, act2: { ...g.act2 }, act2Total: g.act2Total, notes: g.notes }
  };

  /* You read the whole game engine. The site unlocked for you about five hundred
     lines ago. Type SaudaIntro.start() in the console and go show VELA who is boss. */
})();
